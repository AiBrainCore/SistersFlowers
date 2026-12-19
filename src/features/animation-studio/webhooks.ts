import { createHash, createHmac, timingSafeEqual } from "crypto";
import { prisma } from "@/lib/db";
import { AnimationStudioError } from "./errors";
import { isAnimationStudioEnabled } from "./settings";
import { isJobStatus } from "./state-machine";

const MAX_SKEW_SEC = 300;
const PROVIDERS = new Set(["mock", "openai_video", "external_tts"]);
const ATTACH_STATES = new Set([
  "submitting",
  "submitted",
  "running",
  "downloading",
  "composing",
  "ambiguous",
]);
const EVENT_STATUSES = new Set([
  "submitted",
  "running",
  "succeeded",
  "failed",
  "ambiguous",
]);
const PROVIDER_JOB_ID = /^[A-Za-z0-9._:-]{1,80}$/;

export function signWebhook(secret: string, timestamp: number, rawBody: string): string {
  const digest = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  return `t=${timestamp},v1=${digest}`;
}

export function verifyWebhookSignature(
  secret: string,
  header: string,
  rawBody: string,
  nowSec = Math.floor(Date.now() / 1000),
): boolean {
  if (!secret || !header) return false;
  const parts = Object.fromEntries(
    header.split(",").map((part) => {
      const [key, ...rest] = part.trim().split("=");
      return [key, rest.join("=")];
    }),
  );
  const timestamp = Number(parts.t);
  const signature = parts.v1 || "";
  if (!Number.isFinite(timestamp) || Math.abs(nowSec - timestamp) > MAX_SKEW_SEC) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  const a = Buffer.from(signature, "hex");
  const b = Buffer.from(expected, "hex");
  if (a.length !== b.length || a.length === 0) return false;
  return timingSafeEqual(a, b);
}

type WebhookPayload = {
  eventId: string;
  idempotencyKey?: string;
  status?: string;
  providerJobId?: string;
  provider?: string;
};

function parsePayload(rawBody: string): WebhookPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    throw new AnimationStudioError("invalid_payload");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new AnimationStudioError("invalid_payload");
  }
  const row = parsed as Record<string, unknown>;
  const allowed = new Set(["eventId", "idempotencyKey", "status", "providerJobId", "provider"]);
  for (const key of Object.keys(row)) {
    if (!allowed.has(key)) throw new AnimationStudioError("invalid_payload");
  }
  if (typeof row.eventId !== "string") throw new AnimationStudioError("invalid_payload");
  const eventId = row.eventId.trim();
  if (!eventId || eventId.length > 120) throw new AnimationStudioError("invalid_payload");
  const payload: WebhookPayload = { eventId };
  if (row.idempotencyKey !== undefined) {
    if (typeof row.idempotencyKey !== "string" || row.idempotencyKey.length > 120) {
      throw new AnimationStudioError("invalid_payload");
    }
    payload.idempotencyKey = row.idempotencyKey;
  }
  if (row.status !== undefined) {
    if (typeof row.status !== "string" || !EVENT_STATUSES.has(row.status)) {
      throw new AnimationStudioError("invalid_payload");
    }
    payload.status = row.status;
  }
  if (row.providerJobId !== undefined) {
    if (typeof row.providerJobId !== "string" || !PROVIDER_JOB_ID.test(row.providerJobId)) {
      throw new AnimationStudioError("invalid_payload");
    }
    payload.providerJobId = row.providerJobId;
  }
  if (row.provider !== undefined) {
    if (typeof row.provider !== "string" || row.provider.length > 40) {
      throw new AnimationStudioError("invalid_payload");
    }
    payload.provider = row.provider;
  }
  return payload;
}

export async function handleProviderWebhook(input: {
  provider: string;
  rawBody: string;
  signature: string;
  secret: string;
}) {
  if (!(await isAnimationStudioEnabled())) {
    throw new AnimationStudioError("module_disabled");
  }
  if (!verifyWebhookSignature(input.secret, input.signature, input.rawBody)) {
    throw new AnimationStudioError("invalid_signature");
  }
  const provider = input.provider.trim().slice(0, 40);
  if (!PROVIDERS.has(provider)) throw new AnimationStudioError("unknown_provider");
  const payload = parsePayload(input.rawBody);
  if (payload.provider && payload.provider !== provider) {
    throw new AnimationStudioError("webhook_provider_mismatch");
  }
  const payloadHash = createHash("sha256").update(input.rawBody).digest("hex");

  try {
    await prisma.animWebhookEvent.create({
      data: { provider, eventId: payload.eventId, payloadHash },
    });
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && (error as { code?: string }).code === "P2002") {
      const existing = await prisma.animWebhookEvent.findUnique({
        where: { provider_eventId: { provider, eventId: payload.eventId } },
      });
      if (!existing || existing.payloadHash !== payloadHash) {
        throw new AnimationStudioError("webhook_event_conflict");
      }
      return { duplicate: true };
    }
    throw error;
  }

  const key = String(payload.idempotencyKey || "").trim();
  if (!key) return { duplicate: false, ignored: true };
  const job = await prisma.animJob.findUnique({ where: { idempotencyKey: key } });
  if (!job || !isJobStatus(job.status)) return { duplicate: false, ignored: true };
  if (job.provider !== provider) throw new AnimationStudioError("webhook_job_mismatch");

  // Webhooks never trigger a new provider submission or change job status.
  if (payload.providerJobId && !job.providerJobId) {
    if (!ATTACH_STATES.has(job.status)) {
      throw new AnimationStudioError("webhook_job_state");
    }
    await prisma.animJob.updateMany({
      where: { id: job.id, provider, providerJobId: null },
      data: { providerJobId: payload.providerJobId },
    });
  } else if (payload.providerJobId && job.providerJobId && job.providerJobId !== payload.providerJobId) {
    throw new AnimationStudioError("webhook_job_mismatch");
  }
  return { duplicate: false, jobId: job.id, status: job.status };
}

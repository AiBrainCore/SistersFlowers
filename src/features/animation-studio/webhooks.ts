import { createHash, createHmac, timingSafeEqual } from "crypto";
import { prisma } from "@/lib/db";
import { AnimationStudioError } from "./errors";
import { isAnimationStudioEnabled } from "./settings";
import { isJobStatus } from "./state-machine";

const MAX_SKEW_SEC = 300;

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
  let payload: { eventId?: string; idempotencyKey?: string; status?: string; providerJobId?: string };
  try {
    payload = JSON.parse(input.rawBody) as typeof payload;
  } catch {
    throw new AnimationStudioError("invalid_payload");
  }
  const eventId = String(payload.eventId || "").trim();
  if (!eventId || eventId.length > 120) throw new AnimationStudioError("invalid_payload");
  const payloadHash = createHash("sha256").update(input.rawBody).digest("hex");

  try {
    await prisma.animWebhookEvent.create({
      data: { provider: input.provider.slice(0, 40), eventId, payloadHash },
    });
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && (error as { code?: string }).code === "P2002") {
      return { duplicate: true };
    }
    throw error;
  }

  const key = String(payload.idempotencyKey || "");
  if (!key) return { duplicate: false, ignored: true };
  const job = await prisma.animJob.findUnique({ where: { idempotencyKey: key } });
  if (!job || !isJobStatus(job.status)) return { duplicate: false, ignored: true };

  // Webhooks never trigger a new provider submission.
  if (payload.providerJobId && !job.providerJobId) {
    await prisma.animJob.update({
      where: { id: job.id },
      data: { providerJobId: String(payload.providerJobId).slice(0, 80) },
    });
  }
  return { duplicate: false, jobId: job.id, status: job.status };
}

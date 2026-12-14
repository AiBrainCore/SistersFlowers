import { NextResponse } from "next/server";
import { AnimationStudioError } from "@/features/animation-studio/errors";
import { verifyFalWebhookSignature } from "@/features/animation-studio/fal-webhook";
import { recordMediaWebhook, verifyMediaWebhook } from "@/features/animation-studio/media-generation";
import { verifyWebhookSignature } from "@/features/animation-studio/webhooks";

const MAX_WEBHOOK_BYTES = 256000;
const TRUSTED_STATUS = new Set(["", "OK", "ERROR", "IN_PROGRESS", "IN_QUEUE", "COMPLETED"]);

async function readCappedBody(request: Request) {
  if (!request.body) return Buffer.alloc(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_WEBHOOK_BYTES) {
      await reader.cancel();
      throw new AnimationStudioError("too_large");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)));
}

export async function POST(request: Request) {
  try {
    const body = await readCappedBody(request);
    const raw = body.toString("utf8");
    const falSignature = request.headers.get("x-fal-webhook-signature") || "";
    if (falSignature) {
      const valid = await verifyFalWebhookSignature({
        requestId: request.headers.get("x-fal-webhook-request-id") || "",
        userId: request.headers.get("x-fal-webhook-user-id") || "",
        timestamp: request.headers.get("x-fal-webhook-timestamp") || "",
        signatureHex: falSignature,
        body,
      });
      if (!valid) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    } else {
      const secret = process.env.ANIMATION_FAL_WEBHOOK_SECRET?.trim() || "";
      const provided = request.headers.get("x-animation-webhook-secret") || "";
      if (!verifyMediaWebhook(secret, provided)) {
        return NextResponse.json({ error: "unauthorized" }, { status: 401 });
      }
      const signature = request.headers.get("x-animation-webhook-signature") || "";
      if (!verifyWebhookSignature(secret, signature, raw)) {
        return NextResponse.json({ error: "unauthorized" }, { status: 401 });
      }
    }
    const payload = JSON.parse(raw) as { status?: string };
    if (!TRUSTED_STATUS.has(String(payload.status || ""))) {
      return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
    }
    const recorded = await recordMediaWebhook(raw);
    return NextResponse.json({ accepted: true, ...recorded, paid: false });
  } catch (error) {
    const code = error instanceof AnimationStudioError ? error.code : "invalid_payload";
    return NextResponse.json({ error: code }, { status: code === "too_large" ? 413 : 400 });
  }
}

import { NextResponse } from "next/server";
import { handleProviderWebhook } from "@/features/animation-studio/webhooks";
import { AnimationStudioError } from "@/features/animation-studio/errors";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ provider: string }> },
) {
  const secret = process.env.ANIMATION_STUDIO_WEBHOOK_SECRET || "";
  if (!secret) {
    return NextResponse.json({ error: "webhook_unconfigured" }, { status: 503 });
  }
  const { provider } = await context.params;
  const rawBody = await request.text();
  const signature = request.headers.get("x-animation-signature") || "";
  try {
    const result = await handleProviderWebhook({
      provider,
      rawBody,
      signature,
      secret,
    });
    return NextResponse.json({ ok: true, duplicate: Boolean(result.duplicate) });
  } catch (error) {
    const code = error instanceof AnimationStudioError ? error.code : "webhook_failed";
    const status = code === "invalid_signature" ? 401 : code === "module_disabled" ? 404 : 400;
    return NextResponse.json({ error: code }, { status });
  }
}

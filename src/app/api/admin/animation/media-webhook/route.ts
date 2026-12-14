import { NextResponse } from "next/server";
import { verifyMediaWebhook } from "@/features/animation-studio/media-generation";

export async function POST(request: Request) {
  const secret = process.env.ANIMATION_FAL_WEBHOOK_SECRET?.trim() || "";
  const provided = request.headers.get("x-animation-webhook-secret") || "";
  if (!verifyMediaWebhook(secret, provided)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const raw = await request.text();
  if (raw.length > 20000) return NextResponse.json({ error: "too_large" }, { status: 413 });
  return NextResponse.json({ accepted: true, paid: false });
}

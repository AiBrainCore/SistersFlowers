import { NextResponse } from "next/server";
import {
  metaAppSecret, metaMessengerEnabled,
  metaVerifyToken,
  verifyMetaChallenge,
  verifyMetaSignature,
} from "@/features/ivory/channels";
import { receiveIvoryCustomerMessage, ivoryReplyStillAllowed } from "@/features/ivory/converse";
import { sendIvoryChannelText } from "@/features/ivory/outbound";
import { danangMessengerEvents } from "@/features/ivory/meta";
import { guideQuickReplies } from "@/features/ivory/guidance";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const challenge = verifyMetaChallenge({
    mode: url.searchParams.get("hub.mode"),
    token: url.searchParams.get("hub.verify_token"),
    challenge: url.searchParams.get("hub.challenge"),
    expectedToken: metaVerifyToken(),
  });
  if (challenge == null) return new NextResponse("forbidden", { status: 403 });
  return new NextResponse(challenge, { status: 200 });
}

export async function POST(request: Request) {
  const secret = metaAppSecret();
  if (!secret || !metaVerifyToken()) {
    return NextResponse.json({ ok: false, error: "not_configured" }, { status: 503 });
  }
  const rawBody = await request.text();
  if (!verifyMetaSignature(rawBody, request.headers.get("x-hub-signature-256"), secret)) {
    return NextResponse.json({ ok: false, error: "bad_signature" }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ ok: false, error: "bad_json" }, { status: 400 });
  }
  if (!metaMessengerEnabled()) return NextResponse.json({ ok: true, ignored: true });

  for (const event of danangMessengerEvents(payload)) {
    const result = await receiveIvoryCustomerMessage({
      channel: "messenger",
      externalUserId: event.sender,
      locale: "vi",
      citySlug: "danang",
      text: event.text,
      externalId: event.mid,
    });
    if (result.ok && result.reply && await ivoryReplyStillAllowed(result.conversationId, result.status)) {
      try {
        const sent = await sendIvoryChannelText({
          channel: "messenger",
          externalUserId: event.sender,
          text: result.reply,
          quickReplies: guideQuickReplies("payload" in result ? result.payload : undefined),
        });
        if (!sent) console.error("[ivory] Messenger delivery rejected");
      } catch {
        // No automatic resend after an ambiguous network failure: avoid duplicate customer replies.
        console.error("[ivory] Messenger delivery failed");
      }
    }
  }

  return NextResponse.json({ ok: true });
}

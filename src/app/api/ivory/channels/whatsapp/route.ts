import { NextResponse } from "next/server";
import {
  verifyMetaChallenge,
  verifyMetaSignature,
  whatsappAppSecret,
  whatsappVerifyToken,
} from "@/features/ivory/channels";
import { receiveIvoryCustomerMessage } from "@/features/ivory/converse";
import { sendIvoryChannelText } from "@/features/ivory/outbound";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const challenge = verifyMetaChallenge({
    mode: url.searchParams.get("hub.mode"),
    token: url.searchParams.get("hub.verify_token"),
    challenge: url.searchParams.get("hub.challenge"),
    expectedToken: whatsappVerifyToken(),
  });
  if (challenge == null) return new NextResponse("forbidden", { status: 403 });
  return new NextResponse(challenge, { status: 200 });
}

export async function POST(request: Request) {
  const secret = whatsappAppSecret();
  if (!secret || !whatsappVerifyToken()) {
    return NextResponse.json({ ok: false, error: "not_configured" }, { status: 503 });
  }
  const rawBody = await request.text();
  if (!verifyMetaSignature(rawBody, request.headers.get("x-hub-signature-256"), secret)) {
    return NextResponse.json({ ok: false, error: "bad_signature" }, { status: 401 });
  }

  let payload: {
    entry?: Array<{
      changes?: Array<{
        value?: {
          messages?: Array<{
            from?: string;
            id?: string;
            type?: string;
            text?: { body?: string };
          }>;
        };
      }>;
    }>;
  };
  try {
    payload = JSON.parse(rawBody) as typeof payload;
  } catch {
    return NextResponse.json({ ok: false, error: "bad_json" }, { status: 400 });
  }
  for (const entry of payload.entry || []) {
    for (const change of entry.changes || []) {
      for (const message of change.value?.messages || []) {
        const from = message.from?.trim();
        const text = message.text?.body?.trim();
        if (!from || !text || message.type !== "text") continue;
        const result = await receiveIvoryCustomerMessage({
          channel: "whatsapp",
          externalUserId: from,
          locale: "vi",
          text,
          externalId: message.id,
        });
        if (result.ok && result.reply) {
          await sendIvoryChannelText({
            channel: "whatsapp",
            externalUserId: from,
            text: result.reply,
          });
        }
      }
    }
  }

  return NextResponse.json({ ok: true });
}

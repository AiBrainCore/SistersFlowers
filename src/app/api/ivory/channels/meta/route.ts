import { NextResponse } from "next/server";
import {
  metaAppSecret,
  metaVerifyToken,
  verifyMetaChallenge,
  verifyMetaSignature,
} from "@/features/ivory/channels";
import { receiveIvoryCustomerMessage } from "@/features/ivory/converse";
import { sendIvoryChannelText } from "@/features/ivory/outbound";
import type { IvoryChannel } from "@/features/ivory/types";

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

type MetaMessaging = {
  sender?: { id?: string };
  message?: { mid?: string; text?: string; is_echo?: boolean };
};

export async function POST(request: Request) {
  const secret = metaAppSecret();
  if (!secret || !metaVerifyToken()) {
    return NextResponse.json({ ok: false, error: "not_configured" }, { status: 503 });
  }
  const rawBody = await request.text();
  if (!verifyMetaSignature(rawBody, request.headers.get("x-hub-signature-256"), secret)) {
    return NextResponse.json({ ok: false, error: "bad_signature" }, { status: 401 });
  }

  let payload: {
    object?: string;
    entry?: Array<{ messaging?: MetaMessaging[] }>;
  };
  try {
    payload = JSON.parse(rawBody) as typeof payload;
  } catch {
    return NextResponse.json({ ok: false, error: "bad_json" }, { status: 400 });
  }
  const channel: IvoryChannel = payload.object === "instagram" ? "instagram" : "messenger";

  for (const entry of payload.entry || []) {
    for (const event of entry.messaging || []) {
      const sender = event.sender?.id?.trim();
      const text = event.message?.text?.trim();
      if (!sender || !text || event.message?.is_echo) continue;
      const result = await receiveIvoryCustomerMessage({
        channel,
        externalUserId: sender,
        locale: "vi",
        text,
        externalId: event.message?.mid,
      });
      if (result.ok && result.reply) {
        await sendIvoryChannelText({
          channel,
          externalUserId: sender,
          text: result.reply,
        });
      }
    }
  }

  return NextResponse.json({ ok: true });
}

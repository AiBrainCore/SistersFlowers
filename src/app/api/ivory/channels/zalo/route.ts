import { NextResponse } from "next/server";
import {
  verifyZaloSignature,
  zaloAppId,
  zaloOaSecret,
} from "@/features/ivory/channels";
import { receiveIvoryCustomerMessage } from "@/features/ivory/converse";
import { sendIvoryChannelText } from "@/features/ivory/outbound";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const appId = zaloAppId();
  const secret = zaloOaSecret();
  if (!appId || !secret) {
    return NextResponse.json({ ok: false, error: "not_configured" }, { status: 503 });
  }

  const rawBody = await request.text();
  let payload: {
    app_id?: string;
    timestamp?: string | number;
    event_name?: string;
    sender?: { id?: string };
    message?: { msg_id?: string; text?: string };
  };
  try {
    payload = JSON.parse(rawBody) as typeof payload;
  } catch {
    return NextResponse.json({ ok: false, error: "bad_json" }, { status: 400 });
  }

  const timestamp = String(payload.timestamp ?? "");
  if (
    payload.app_id !== appId ||
    !verifyZaloSignature({
      rawBody,
      signature: request.headers.get("x-zevent-signature"),
      appId,
      secret,
      timestamp,
    })
  ) {
    return NextResponse.json({ ok: false, error: "bad_signature" }, { status: 401 });
  }

  if (payload.event_name === "user_send_text") {
    const sender = payload.sender?.id?.trim();
    const text = payload.message?.text?.trim();
    if (sender && text) {
      const result = await receiveIvoryCustomerMessage({
        channel: "zalo",
        externalUserId: sender,
        locale: "vi",
        text,
        externalId: payload.message?.msg_id,
      });
      if (result.ok && result.reply) {
        await sendIvoryChannelText({
          channel: "zalo",
          externalUserId: sender,
          text: result.reply,
        });
      }
    }
  }

  return NextResponse.json({ ok: true });
}

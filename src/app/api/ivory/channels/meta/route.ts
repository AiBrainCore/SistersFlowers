import { after, NextResponse } from "next/server";
import {
  metaVerifyToken,
  verifyMetaChallenge,
} from "@/features/ivory/channels";
import { receiveIvoryCustomerMessage, ivoryReplyStillAllowed } from "@/features/ivory/converse";
import { sendIvoryChannelText, sendIvoryMessengerCatalog, sendIvoryMessengerGuide, sendIvoryMessengerRush } from "@/features/ivory/outbound";
import { danangMessengerEvents } from "@/features/ivory/meta";
import { handleMetaWebhookPost } from "@/features/ivory/meta-webhook";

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

async function processMessengerEvents(events: ReturnType<typeof danangMessengerEvents>) {
  // Maintain order within this delivery. One event failure must not prevent the others.
  for (const event of events) {
    try {
      const result = await receiveIvoryCustomerMessage({
        channel: "messenger",
        externalUserId: event.sender,
        locale: "vi",
        citySlug: "danang",
        text: event.text,
        photo: event.photo,
        externalId: event.mid,
      });
      if (result.ok && result.reply && await ivoryReplyStillAllowed(result.conversationId, result.status)) {
        try {
          const payload = "payload" in result ? result.payload : undefined;
          const sent = result.status === "waiting_staff"
            ? await sendIvoryMessengerRush(event.sender,result.conversationId,result.reply,result.locale,()=>ivoryReplyStillAllowed(result.conversationId,result.status))
            : payload?.kind === "catalog"
            ? await sendIvoryMessengerCatalog(event.sender, payload, () => ivoryReplyStillAllowed(result.conversationId, result.status))
            : payload?.kind === "guide"
              ? await sendIvoryMessengerGuide(event.sender, payload, result.reply, result.locale, () => ivoryReplyStillAllowed(result.conversationId, result.status))
              : await sendIvoryChannelText({
                channel: "messenger",
                externalUserId: event.sender,
                text: result.reply,
              });
          if (!sent) console.error("[ivory] Messenger delivery rejected");
        } catch {
          // Never resend after an ambiguous network failure.
          console.error("[ivory] Messenger delivery failed");
        }
      }
    } catch {
      console.error("[ivory] Messenger event processing failed");
    }
  }
}

export async function POST(request: Request) {
  return handleMetaWebhookPost(request, (work) => after(work), processMessengerEvents);
}

import type { IvoryChannel, IvoryQuickReply } from "./types";
import { DANANG_META_PAGE_ID, messengerQuickReplies } from "./meta";
import {
  metaPageToken, metaMessengerEnabled,
  whatsappPhoneId,
  whatsappToken,
  zaloOaAccessToken,
} from "./channels";

async function postJson(url: string, token: string, body: unknown, header = "authorization") {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (header === "authorization") headers.authorization = `Bearer ${token}`;
  else headers.access_token = token;
  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  return response.ok;
}

/** Sends a staff or Ivory reply on a social channel. Returns false when that channel is not configured. */
export async function sendIvoryChannelText(input: {
  channel: IvoryChannel;
  externalUserId: string;
  text: string;
  quickReplies?: IvoryQuickReply[];
}) {
  const text = input.text.slice(0, 1000);
  if (!text || input.channel === "web") return false;

  if (input.channel === "instagram") return false;
  if (input.channel === "messenger") {
    const token = metaPageToken();
    if (!metaMessengerEnabled() || !token) return false;
    const quickReplies = messengerQuickReplies(input.quickReplies);
    // Messenger supports a longer response than our other channels. Keep complete lines/links.
    const lines = input.text.split("\n");
    const messageText = lines.reduce((body, line) => {
      const candidate = body ? body + "\n" + line : line;
      return candidate.length <= 1900 ? candidate : body;
    }, "") || text;
    return postJson(
      `https://graph.facebook.com/v21.0/${DANANG_META_PAGE_ID}/messages`,
      token,
      {
        recipient: { id: input.externalUserId },
        messaging_type: "RESPONSE",
        message: { text: messageText, ...(quickReplies.length ? { quick_replies: quickReplies } : {}) },
      },
    );
  }

  if (input.channel === "whatsapp") {
    const token = whatsappToken();
    const phoneId = whatsappPhoneId();
    if (!token || !phoneId) return false;
    return postJson(
      `https://graph.facebook.com/v21.0/${phoneId}/messages`,
      token,
      {
        messaging_product: "whatsapp",
        to: input.externalUserId,
        type: "text",
        text: { body: text },
      },
    );
  }

  if (input.channel === "zalo") {
    const token = zaloOaAccessToken();
    if (!token) return false;
    return postJson(
      "https://openapi.zalo.me/v3.0/oa/message/cs",
      token,
      {
        recipient: { user_id: input.externalUserId },
        message: { text },
      },
      "access_token",
    );
  }

  return false;
}

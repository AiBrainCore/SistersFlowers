import type { IvoryQuickReply } from "./types";
import { ivoryGuidePostbackText } from "./messenger-guide";
import { moreDesignPostbackText, salesStaffPostbackText } from "./messenger-sales";

/** Page-scoped Messenger identity: never accept the Da Lat page or Instagram. */
export const DANANG_META_PAGE_ID = "134018413136950";

type MetaEvent = { sender: string; mid: string; text: string };
function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
}
function stringValue(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

/** Only signed page events addressed to our Da Nang page may reach the bot. */
export function danangMessengerEvents(payload: unknown): MetaEvent[] {
  const root = record(payload);
  if (root?.object !== "page" || !Array.isArray(root.entry)) return [];
  const result: MetaEvent[] = [];
  const seen = new Set<string>();
  for (const rawEntry of root.entry) {
    const entry = record(rawEntry);
    if (entry?.id !== DANANG_META_PAGE_ID || !Array.isArray(entry.messaging)) continue;
    for (const rawEvent of entry.messaging) {
      const event = record(rawEvent);
      const sender = stringValue(record(event?.sender)?.id);
      const recipient = stringValue(record(event?.recipient)?.id);
      const message = record(event?.message);
      const postback = record(event?.postback);
      const isPostback = !message && !!postback;
      const allowedText = isPostback ? (ivoryGuidePostbackText(postback?.payload) || salesStaffPostbackText(postback?.payload) || moreDesignPostbackText(postback?.payload)) : undefined;
      const timestamp = event?.timestamp;
      const postbackMid = stringValue(postback?.mid);
      // The timestamp distinguishes different taps on the same template; retries retain it.
      const mid = isPostback && allowedText && Number.isSafeInteger(timestamp) && Number(timestamp) > 0
        ? "pb:" + (postbackMid || sender) + ":" + timestamp + ":" + allowedText
        : stringValue(message?.mid);
      const text = isPostback ? allowedText || "" : stringValue(message?.text);
      if (recipient !== DANANG_META_PAGE_ID || !/^\d{1,40}$/.test(sender) ||
          sender === DANANG_META_PAGE_ID || !mid || mid.length > 300 ||
          !text || message?.is_echo === true || seen.has(mid)) continue;
      seen.add(mid);
      result.push({ sender, mid, text });
    }
  }
  return result;
}

export function messengerQuickReplies(options?: IvoryQuickReply[]) {
  return (options || []).slice(0, 13).map(({ title }) => ({
    content_type: "text" as const,
    title: Array.from(title).slice(0, 20).join(""),
    payload: "IVORY_GUIDE",
  }));
}

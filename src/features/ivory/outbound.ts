import type { IvoryChannel, IvoryQuickReply, IvoryCatalogPayload, IvoryGuidancePayload } from "./types";
import { DANANG_META_PAGE_ID, messengerQuickReplies } from "./meta";
import { compactMessengerCatalog, messengerCatalogMessage, messengerSalesFooter } from "./messenger-catalog";
import { messengerGuideBlocks } from "./messenger-guide";
import type { Locale } from "@/i18n/config";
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

/** Prefer native cards; only use the short fallback after a definitive client-side rejection. */
export async function sendIvoryMessengerCatalog(externalUserId: string, payload: IvoryCatalogPayload, stillAllowed: () => Promise<boolean> = async () => true) {
  const token = metaPageToken();
  if (!metaMessengerEnabled() || !token) return false;
  const message = messengerCatalogMessage(payload);
  if (!message) return false;
  if (!await stillAllowed()) return true;
  // Show the requested timing disclaimer and selection context before real cards.
  const alternativesOnly = !payload.exact.length && payload.alternatives.length>0;
  const introSent = Boolean((payload.sales?.timing || payload.sales?.selected || alternativesOnly) && message.attachment.payload.template_type === "generic");
  if (introSent) {
    const intro=[payload.intro,alternativesOnly?payload.alternativesIntro:undefined].filter(Boolean).join("\n");
    if (!await sendIvoryChannelText({channel:"messenger",externalUserId,text:intro})) return false;
    if (!await stillAllowed()) return true;
  }
  const response = await fetch(`https://graph.facebook.com/v21.0/${DANANG_META_PAGE_ID}/messages`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({ recipient: { id: externalUserId }, messaging_type: "RESPONSE", message }),
  });
  if (response.ok) {
    const footer = messengerSalesFooter(payload);
    if (!footer || !await stillAllowed()) return true;
    const next = await fetch(`https://graph.facebook.com/v21.0/${DANANG_META_PAGE_ID}/messages`, {
      method:"POST", headers:{"content-type":"application/json",authorization:`Bearer ${token}`},
      body:JSON.stringify({recipient:{id:externalUserId},messaging_type:"RESPONSE",message:footer}),
    });
    return next.ok;
  }
  // A 400 is a definitive refusal of the structured message; no retries on timeouts or server errors.
  if (response.status !== 400) return false;
  if (!await stillAllowed()) return true;
  return sendIvoryChannelText({ channel: "messenger", externalUserId, text: compactMessengerCatalog(introSent ? {...payload,intro:"",...(alternativesOnly?{alternativesIntro:undefined}:{})} : payload) });
}

/** Native vertical menus; the text quick replies are only a compatibility fallback. */
export async function sendIvoryMessengerGuide(externalUserId: string, guide: IvoryGuidancePayload, text: string, locale: Locale, stillAllowed: () => Promise<boolean>) {
  const token = metaPageToken();
  if (!metaMessengerEnabled() || !token) return false;
  const blocks = messengerGuideBlocks(guide, text, locale);
  if (!blocks.length) return sendIvoryChannelText({channel:"messenger", externalUserId, text});
  for (const block of blocks) {
    if (!await stillAllowed()) return true;
    const response = await fetch(`https://graph.facebook.com/v21.0/${DANANG_META_PAGE_ID}/messages`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ recipient: { id: externalUserId }, messaging_type: "RESPONSE", message: block.message }),
    });
    if (response.ok) continue;
    // Only fall back for the rejected group, never duplicate already sent blocks.
    if (response.status !== 400 || !await stillAllowed()) return false;
    if (block.message !== block.plainMessage) {
      const plain = await fetch(`https://graph.facebook.com/v21.0/${DANANG_META_PAGE_ID}/messages`, {method:"POST",headers:{"content-type":"application/json",authorization:`Bearer ${token}`},body:JSON.stringify({recipient:{id:externalUserId},messaging_type:"RESPONSE",message:block.plainMessage})});
      if (plain.ok) continue;
      if (plain.status!==400 || !await stillAllowed()) return false;
    }
    if (!await sendIvoryChannelText({channel:"messenger", externalUserId, text:block.prompt, quickReplies:block.options})) return false;
  }
  return true;
}

/** Staff messages need a confirmed provider result; 5xx or network failure is ambiguous. */
export async function sendIvoryMessengerStaffText(externalUserId:string,text:string) {
  const token=metaPageToken();
  if(!metaMessengerEnabled() || !token || !text.trim()) return false;
  const response=await fetch(`https://graph.facebook.com/v21.0/${DANANG_META_PAGE_ID}/messages`,{
    method:"POST",headers:{"content-type":"application/json",authorization:`Bearer ${token}`},
    body:JSON.stringify({recipient:{id:externalUserId},messaging_type:"RESPONSE",message:{text:text.slice(0,1000)}}),
  });
  if(response.status>=500) throw new Error("Messenger delivery unconfirmed");
  return response.ok;
}

/** One concise handoff/game card. Advertise a discount only for a newly issued live invite. */
export async function sendIvoryMessengerRush(externalUserId:string,conversationId:string,_text:string,locale:Locale,stillAllowed:()=>Promise<boolean>){
  const token=metaPageToken();if(!metaMessengerEnabled()||!token)return false;
  const {createRushInvitation,rushCampaign}=await import("./flower-rush-server");
  const {rushCopy,rushHandoffPrompt}=await import("./flower-rush-copy");
  const c=rushCopy[locale],offer=await createRushInvitation(conversationId).catch(()=>null);
  if(!await stillAllowed())return true;
  const url="https://sistersflowers.vn/"+locale+"/ivory-flower-rush"+(offer?"#play="+offer.token:"");
  const prompt=rushHandoffPrompt(locale,Boolean(offer?.live && rushCampaign().campaign===offer.campaign && rushCampaign().live));
  const message={attachment:{type:"template",payload:{template_type:"button",text:Array.from(prompt).slice(0,640).join(""),buttons:[{type:"web_url",title:Array.from(c.play).slice(0,20).join(""),url,webview_height_ratio:"full"}]}}};
  const response=await fetch("https://graph.facebook.com/v21.0/"+DANANG_META_PAGE_ID+"/messages",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+token},body:JSON.stringify({recipient:{id:externalUserId},messaging_type:"RESPONSE",message})});
  if(response.ok)return true;if(response.status!==400||!await stillAllowed())return false;
  return sendIvoryChannelText({channel:"messenger",externalUserId,text:prompt+"\n"+url});
}

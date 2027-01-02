import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";
import { isLocale, type Locale } from "@/i18n/config";
import { ivoryCopy, ivoryHandoffMessage } from "./copy";
import { detectIvoryLanguage } from "./language";
import { buildIvoryReply } from "./reply";
import { detectIvoryCityMention, type IvorySearchRequest } from "./search";
import { interpretIvoryGuide } from "./guidance";
import { detectIvoryIntent } from "./intent";
import { serviceIsOpen, serviceCopy, nextOpening, formatLocalTime, type ServiceHours } from "./service-hours";
import { getIvoryServiceHours } from "./service-hours-server";
import { ivoryGuide } from "./guidance";
import { ivoryTiming } from "./timing";
import { purchaseCopy, type IvoryPurchase } from "./purchase";
import {
  isIvoryCity,
  type IvoryChannel,
  type IvoryCity,
} from "./types";

export const IVORY_COOKIE = "sf_ivory_vid";
export const IVORY_MAX_BODY = 1000;

export function newIvoryVisitorId() {
  return randomBytes(18).toString("base64url");
}

export function cleanIvoryBody(value: unknown) {
  if (typeof value !== "string") return "";
  return value
    .replace(/\r\n/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, IVORY_MAX_BODY);
}

function localeOf(value: string): Locale {
  return isLocale(value) ? value : "vi";
}

export async function getOrCreateIvoryConversation(input: {
  channel: IvoryChannel;
  externalUserId: string;
  locale: string;
  citySlug?: string | null;
}) {
  const locale = localeOf(input.locale);
  const citySlug = input.channel === "messenger" ? "danang" : isIvoryCity(input.citySlug) ? input.citySlug : null;
  const existing = await prisma.ivoryConversation.findUnique({
    where: {
      channel_externalUserId: {
        channel: input.channel,
        externalUserId: input.externalUserId,
      },
    },
  });
  if (existing) {
    if (input.channel === "messenger" && existing.citySlug && existing.citySlug !== "danang") return existing;
    const cityLocked =
      existing.status === "waiting_staff" || existing.status === "staff";
    if (
      (!cityLocked && citySlug && existing.citySlug !== citySlug) ||
      existing.status === "closed"
    ) {
      return prisma.ivoryConversation.update({
        where: { id: existing.id },
        data: {
          citySlug: cityLocked ? existing.citySlug : (citySlug ?? existing.citySlug),
          // Messenger reopens only after a genuinely new provider ID has been claimed.
          status: existing.status === "closed" && input.channel !== "messenger" ? "bot" : existing.status,
        },
      });
    }
    return existing;
  }
  // Empty-update Prisma upserts can race on a new external identity. Claim
  // the row atomically with Postgres ON CONFLICT DO NOTHING, then read the
  // winning conversation without resetting its status or locale.
  await prisma.ivoryConversation.createMany({
    data: { channel: input.channel, externalUserId: input.externalUserId, locale, citySlug, status: "bot" },
    skipDuplicates: true,
  });
  return prisma.ivoryConversation.findUniqueOrThrow({
    where: { channel_externalUserId: { channel: input.channel, externalUserId: input.externalUserId } },
  });
}

export async function listIvoryMessages(conversationId: string) {
  const recent = await prisma.ivoryMessage.findMany({
    where: { conversationId },
    orderBy: { createdAt: "desc" },
    take: 80,
    select: {
      id: true,
      role: true,
      body: true,
      payload: true,
      createdAt: true,
    },
  });
  return recent.reverse();
}

function webMessage(message: { id: string; role: string; body: string; payload: unknown; createdAt: Date }) {
  return { id: message.id, role: message.role, body: message.body, payload: message.payload, createdAt: message.createdAt.toISOString() };
}

async function appendMessage(input: {
  conversationId: string;
  role: "customer" | "assistant" | "staff" | "system";
  body: string;
  staffId?: string;
  externalId?: string;
  payload?: unknown;
}) {
  const data = {
    conversationId: input.conversationId,
    role: input.role,
    body: input.body,
    staffId: input.staffId,
    externalId: input.externalId,
    payload: input.payload as object | undefined,
  };
  // Postgres's unique constraint and ON CONFLICT DO NOTHING atomically claim a
  // provider ID. A concurrent webhook delivery never generates another reply.
  let message;
  if (input.externalId) {
    const claim = await prisma.ivoryMessage.createMany({ data, skipDuplicates: true });
    if (claim.count !== 1) return null;
    message = await prisma.ivoryMessage.findUnique({
      where: { conversationId_externalId: { conversationId: input.conversationId, externalId: input.externalId } },
    });
  } else {
    message = await prisma.ivoryMessage.create({ data });
  }
  if (!message) return null;
  await prisma.ivoryConversation.update({
    where: { id: input.conversationId },
    data: { lastMessageAt: message.createdAt },
  });
  return message;
}

export async function receiveIvoryCustomerMessage(input: {
  channel: IvoryChannel;
  externalUserId: string;
  locale: string;
  citySlug?: string | null;
  text: string;
  externalId?: string;
  photo?: boolean;
  pageProduct?: string;
  /** Optional server-side clock for deterministic tests. Never read from user input. */
  now?: Date;
  serviceHours?: ServiceHours;
}) {
  const rawText = cleanIvoryBody(input.text);
  if (!rawText && !input.photo) return { ok: false as const, error: "empty" };
  const metrics=ivoryTiming(input.channel);
  let failed=false;
  try {
  let opened = await metrics.measure("conversation",()=>getOrCreateIvoryConversation(input));
  // Never store Da Nang events in an existing other-city staff-owned thread.
  if (input.channel === "messenger" && opened.citySlug !== "danang") {
    return { ok: true as const, conversationId: opened.id, status: opened.status, reply: null, locale: localeOf(opened.locale), switchLocale: null };
  }
  const marker = input.photo ? (input.channel === "messenger" ? purchaseCopy[localeOf(opened.locale)].receivedMarker : purchaseCopy[localeOf(opened.locale)].photoMarker) : "";
  const text = rawText || marker;
  const saved = await metrics.measure("customer_save",()=>appendMessage({ conversationId: opened.id, role: "customer", body: rawText && marker ? rawText+"\n"+marker : text, externalId: input.externalId }));
  if (!saved) return { ok: true as const, conversationId: opened.id, status: opened.status, reply: null, locale: localeOf(opened.locale), switchLocale: null };
  if (input.channel === "messenger" && opened.status === "closed") {
    await prisma.ivoryConversation.updateMany({ where: { id: opened.id, status: "closed" }, data: { status: "bot" } });
    opened = await prisma.ivoryConversation.findUniqueOrThrow({ where: { id: opened.id } });
  }
  const guide = interpretIvoryGuide(text, localeOf(opened.locale || input.locale));
  const detected = guide.locale ? { locale: guide.locale, clear: true } : detectIvoryLanguage(rawText.replace(/https:\/\/[^\s]+/g,""), opened.locale || input.locale);
  let conversation =
    detected.locale !== opened.locale
      ? await metrics.measure("locale",()=>prisma.ivoryConversation.update({
          where: { id: opened.id },
          data: { locale: detected.locale },
        }))
      : opened;

  const siteLocale = localeOf(input.locale);
  const switchLocale =
    input.channel === "web" && detected.clear && detected.locale !== siteLocale
      ? detected.locale
      : null;

  // A staff-owned thread is never taken away. Only an unclaimed handoff may
  // return to Ivory when a new customer message arrives outside working hours.
  const now = input.now ?? new Date();
  const service = input.channel === "messenger" && conversation.status !== "staff"
    ? (input.serviceHours ?? await metrics.measure("service_hours",()=>getIvoryServiceHours().catch(() => null))) : null;
  const afterHours = Boolean(service?.enabled && !serviceIsOpen(service, now));
  if (afterHours && conversation.status === "waiting_staff" && !conversation.assignedStaffId) {
    await prisma.ivoryConversation.updateMany({
      where: {id:conversation.id,status:"waiting_staff",assignedStaffId:null,channel:"messenger",citySlug:"danang"},
      data: {status:"bot",nightStaffRequestedAt:conversation.nightStaffRequestedAt || now},
    });
    conversation = await prisma.ivoryConversation.findUniqueOrThrow({where:{id:conversation.id}});
  }

  if (conversation.status === "staff" || conversation.status === "waiting_staff") {
    const locale = localeOf(conversation.locale);
    if (conversation.status === "waiting_staff") {
      const last = await prisma.ivoryMessage.findFirst({
        where: { conversationId: conversation.id, role: "assistant" },
        orderBy: { createdAt: "desc" },
      });
      if (last?.body !== ivoryCopy[locale].waiting) {
        await appendMessage({
          conversationId: conversation.id,
          role: "assistant",
          body: ivoryCopy[locale].waiting,
        });
      }
    }
    return {
      ok: true as const,
      conversationId: conversation.id,
      status: conversation.status,
      reply: null as string | null,
      locale: localeOf(conversation.locale),
      switchLocale,
    };
  }

  // Check staff ownership again after claiming this event, before creating an automatic reply.
  const [current, lastAssistant] = await metrics.measure("ownership",()=>Promise.all([
    prisma.ivoryConversation.findUnique({ where: { id: conversation.id }, select: { status: true } }),
    prisma.ivoryMessage.findFirst({ where: { conversationId: conversation.id, role: "assistant" }, orderBy: { createdAt: "desc" }, select: { body: true, payload: true, createdAt: true } }),
  ]));
  if (current?.status !== "bot") return { ok: true as const, conversationId: conversation.id, status: current?.status || conversation.status, reply: null, locale: localeOf(conversation.locale), switchLocale };

  const askedCity = input.channel !== "messenger" && lastAssistant?.body === ivoryCopy[localeOf(conversation.locale)].askCity;
  const namedCity = askedCity ? detectIvoryCityMention(text) : null;
  if (namedCity) {
    await requestIvoryHandoff(conversation.id, namedCity);
    return {
      ok: true as const,
      conversationId: conversation.id,
      status: "waiting_staff",
      reply: ivoryHandoffMessage(localeOf(conversation.locale), namedCity),
      locale: localeOf(conversation.locale),
      switchLocale,
    };
  }

  const city: IvoryCity = input.channel === "messenger" ? "danang" : isIvoryCity(conversation.citySlug)
    ? conversation.citySlug
    : isIvoryCity(input.citySlug)
      ? input.citySlug
      : "danang";

  if (input.channel === "messenger" && detectIvoryCityMention(text) !== "dalat" && detectIvoryIntent(guide.canonical || text) === "handoff") {
    if (afterHours && service) {
      const locale = localeOf(conversation.locale);
      const changed = await prisma.ivoryConversation.updateMany({where:{id:conversation.id,status:"bot",assignedStaffId:null},data:{nightStaffRequestedAt:conversation.nightStaffRequestedAt || now}});
      if (!changed.count) return {ok:true as const,conversationId:conversation.id,status:"staff",reply:null,locale,switchLocale};
      const body = serviceCopy[locale].staff.replace("{time}",formatLocalTime(nextOpening(service,now)));
      // Preserve selected product context when the customer asks for the florist from a card.
      const sku = text.match(/\bSF-[A-Z0-9-]+\b/i)?.[0];
      const chosen = sku ? await buildIvoryReply({locale,city:"danang",text:sku,absoluteLinks:true,lockedCity:true,afterHours:true,onTiming:metrics.record}) : null;
      const payload = chosen?.payload?.kind === "catalog"
        ? {...chosen.payload,intro:body+"\n"+chosen.payload.intro,sales:{...chosen.payload.sales!,timing:true}}
        : ivoryGuide(locale);
      // Catalog reads can take time; do not persist a bot reply after staff take over.
      const owner=await metrics.measure("ownership_recheck",()=>prisma.ivoryConversation.findUnique({where:{id:conversation.id},select:{status:true,assignedStaffId:true}}));
      if(owner?.status!=="bot"||owner.assignedStaffId)return {ok:true as const,conversationId:conversation.id,status:owner?.status||"staff",reply:null,locale,switchLocale};
      await metrics.measure("assistant_save",()=>appendMessage({conversationId:conversation.id,role:"assistant",body,payload}));
      return {ok:true as const,conversationId:conversation.id,status:"bot",reply:body,payload,locale,switchLocale};
    }
    await requestIvoryHandoff(conversation.id, "danang");
    return { ok: true as const, conversationId: conversation.id, status: "waiting_staff", reply: ivoryHandoffMessage(localeOf(conversation.locale), "danang"), locale: localeOf(conversation.locale), switchLocale };
  }
  const prior = lastAssistant?.payload as { kind?: string; search?: IvorySearchRequest; exact?: import("./types").IvoryProductCard[]; alternatives?: import("./types").IvoryProductCard[]; purchase?: IvoryPurchase } | null | undefined;
  const previousSearch = prior?.kind === "catalog" && lastAssistant && Date.now() - lastAssistant.createdAt.getTime() < 15 * 60_000 ? prior.search : undefined;
  const planned = await metrics.measure("plan",()=>buildIvoryReply({
    locale: conversation.locale,
    city,
    text: rawText,
    photo: input.photo,
    pageProduct: input.pageProduct,
    absoluteLinks: input.channel !== "web",
    lockedCity: input.channel === "messenger",
    afterHours,
    previousSearch,
    previousPurchase: previousSearch ? prior?.purchase : undefined,
    previousCards: previousSearch ? [...(prior?.exact || []), ...(prior?.alternatives || [])] : undefined,
    onTiming:metrics.record,
  }));
  const beforeReply = await metrics.measure("ownership_recheck",()=>prisma.ivoryConversation.findUnique({ where: { id: conversation.id }, select: { status: true } }));
  if (beforeReply?.status !== "bot") return { ok: true as const, conversationId: conversation.id, status: beforeReply?.status || conversation.status, reply: null, locale: localeOf(conversation.locale), switchLocale };
  const assistantMessage = await metrics.measure("assistant_save",()=>appendMessage({
    conversationId: conversation.id,
    role: "assistant",
    body: planned.body,
    payload: planned.payload,
  }));
  // Send the actual persisted messages with the POST. The web UI can display
  // them immediately without requesting and enriching the entire thread again.
  const webMessages = input.channel === "web" && assistantMessage
    ? [webMessage(saved), webMessage(assistantMessage)] : undefined;
  if (planned.intent === "handoff") {
    return {
      ok: true as const,
      conversationId: conversation.id,
      status: conversation.status,
      reply: planned.body,
      locale: localeOf(conversation.locale),
      switchLocale,
      needsCity: true,
      webMessages,
    };
  }

  return {
    ok: true as const,
    conversationId: conversation.id,
    status: conversation.status,
    reply: planned.body,
    payload: planned.payload,
    webMessages,
    locale: localeOf(conversation.locale),
    switchLocale,
  };
  }catch(error){failed=true;throw error}finally{metrics.finish(failed)}
}

export async function requestIvoryHandoff(
  conversationId: string,
  citySlug: string | null | undefined,
) {
  if (!isIvoryCity(citySlug)) return null;
  const conversation = await prisma.ivoryConversation.findUnique({
    where: { id: conversationId },
  });
  if (!conversation || (conversation.channel === "messenger" && citySlug !== "danang")) return null;
  const locale = localeOf(conversation.locale);
  const alreadyWaiting =
    conversation.status === "waiting_staff" && conversation.citySlug === citySlug;
  await prisma.ivoryConversation.update({
    where: { id: conversationId },
    data: { status: "waiting_staff", citySlug, nightStaffRequestedAt:null },
  });
  if (!alreadyWaiting) {
    await appendMessage({
      conversationId,
      role: "assistant",
      body: ivoryHandoffMessage(locale, citySlug),
    });
    const { notifyStaffIvoryHandoffPush } = await import("@/lib/staff-push");
    await notifyStaffIvoryHandoffPush({
      conversationId,
      citySlug,
      channel: conversation.channel,
    }).catch((error) => {
      console.error("[ivory] handoff push failed", error);
    });
  }
  return conversationId;
}

/** Final staff-ownership check immediately before sending a Messenger reply. */
export async function ivoryReplyStillAllowed(conversationId: string, expectedStatus: string) {
  const latest = await prisma.ivoryConversation.findUnique({ where: { id: conversationId }, select: { status: true, citySlug: true, channel: true } });
  return latest?.channel === "messenger" && latest.citySlug === "danang" &&
    (expectedStatus === "bot" || expectedStatus === "waiting_staff") && latest.status === expectedStatus;
}

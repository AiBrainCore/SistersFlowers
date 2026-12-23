import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";
import { isLocale, type Locale } from "@/i18n/config";
import { ivoryCopy, ivoryHandoffMessage } from "./copy";
import { detectIvoryLanguage } from "./language";
import { buildIvoryReply } from "./reply";
import { detectIvoryCityMention } from "./search";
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
  const citySlug = isIvoryCity(input.citySlug) ? input.citySlug : null;
  const existing = await prisma.ivoryConversation.findUnique({
    where: {
      channel_externalUserId: {
        channel: input.channel,
        externalUserId: input.externalUserId,
      },
    },
  });
  if (existing) {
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
          status: existing.status === "closed" ? "bot" : existing.status,
        },
      });
    }
    return existing;
  }
  return prisma.ivoryConversation.create({
    data: {
      channel: input.channel,
      externalUserId: input.externalUserId,
      locale,
      citySlug,
      status: "bot",
    },
  });
}

export async function listIvoryMessages(conversationId: string) {
  return prisma.ivoryMessage.findMany({
    where: { conversationId },
    orderBy: { createdAt: "asc" },
    take: 80,
    select: {
      id: true,
      role: true,
      body: true,
      payload: true,
      createdAt: true,
    },
  });
}

async function appendMessage(input: {
  conversationId: string;
  role: "customer" | "assistant" | "staff" | "system";
  body: string;
  staffId?: string;
  externalId?: string;
  payload?: unknown;
}) {
  if (input.externalId) {
    const duplicate = await prisma.ivoryMessage.findUnique({
      where: {
        conversationId_externalId: {
          conversationId: input.conversationId,
          externalId: input.externalId,
        },
      },
    });
    if (duplicate) return duplicate;
  }
  const message = await prisma.ivoryMessage.create({
    data: {
      conversationId: input.conversationId,
      role: input.role,
      body: input.body,
      staffId: input.staffId,
      externalId: input.externalId,
      payload: input.payload as object | undefined,
    },
  });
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
}) {
  const text = cleanIvoryBody(input.text);
  if (!text) return { ok: false as const, error: "empty" };

  const opened = await getOrCreateIvoryConversation(input);
  const detected = detectIvoryLanguage(text, opened.locale || input.locale);
  const conversation =
    detected.locale !== opened.locale
      ? await prisma.ivoryConversation.update({
          where: { id: opened.id },
          data: { locale: detected.locale },
        })
      : opened;
  await appendMessage({
    conversationId: conversation.id,
    role: "customer",
    body: text,
    externalId: input.externalId,
  });

  const siteLocale = localeOf(input.locale);
  const switchLocale =
    input.channel === "web" && detected.clear && detected.locale !== siteLocale
      ? detected.locale
      : null;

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

  const askedCity = await lastAssistantAskedCity(
    conversation.id,
    conversation.locale,
  );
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

  const city: IvoryCity = isIvoryCity(conversation.citySlug)
    ? conversation.citySlug
    : isIvoryCity(input.citySlug)
      ? input.citySlug
      : "danang";

  const planned = await buildIvoryReply({
    locale: conversation.locale,
    city,
    text,
    absoluteLinks: input.channel !== "web",
  });
  await appendMessage({
    conversationId: conversation.id,
    role: "assistant",
    body: planned.body,
    payload: planned.payload,
  });
  if (planned.intent === "handoff") {
    return {
      ok: true as const,
      conversationId: conversation.id,
      status: conversation.status,
      reply: planned.body,
      locale: localeOf(conversation.locale),
      switchLocale,
      needsCity: true,
    };
  }

  return {
    ok: true as const,
    conversationId: conversation.id,
    status: conversation.status,
    reply: planned.body,
    locale: localeOf(conversation.locale),
    switchLocale,
  };
}

async function lastAssistantAskedCity(conversationId: string, locale: string) {
  const last = await prisma.ivoryMessage.findFirst({
    where: { conversationId, role: "assistant" },
    orderBy: { createdAt: "desc" },
    select: { body: true },
  });
  return last?.body === ivoryCopy[localeOf(locale)].askCity;
}

export async function requestIvoryHandoff(
  conversationId: string,
  citySlug: string | null | undefined,
) {
  if (!isIvoryCity(citySlug)) return null;
  const conversation = await prisma.ivoryConversation.findUnique({
    where: { id: conversationId },
  });
  if (!conversation) return null;
  const locale = localeOf(conversation.locale);
  const alreadyWaiting =
    conversation.status === "waiting_staff" && conversation.citySlug === citySlug;
  await prisma.ivoryConversation.update({
    where: { id: conversationId },
    data: { status: "waiting_staff", citySlug },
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

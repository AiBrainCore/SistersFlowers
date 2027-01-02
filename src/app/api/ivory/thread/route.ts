import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  IVORY_COOKIE,
  listIvoryMessages,
  newIvoryVisitorId,
} from "@/features/ivory/converse";
import { prisma } from "@/lib/db";
import { isLocale } from "@/i18n/config";
import { legacyCatalogPayload } from "@/features/ivory/legacy";
import { isIvoryCity } from "@/features/ivory/types";
import { ivoryCopy } from "@/features/ivory/copy";

export const dynamic = "force-dynamic";

function cookieOptions() {
  return {
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
  };
}

export async function GET(request: Request) {
  const jar = await cookies();
  const visitorId = jar.get(IVORY_COOKIE)?.value?.trim() || "";
  if (!visitorId || visitorId.length > 80) {
    // A freshly generated visitor cannot have historical DB messages.
    const response = NextResponse.json({ status: "bot", citySlug: null, needsCity: false, messages: [] });
    response.cookies.set(IVORY_COOKIE, newIvoryVisitorId(), cookieOptions());
    return response;
  }

  const url = new URL(request.url);
  const localeParam = url.searchParams.get("locale") || "";
  const cityParam = url.searchParams.get("city");
  const locale = isLocale(localeParam) ? localeParam : "vi";
  const city = isIvoryCity(cityParam) ? cityParam : "danang";

  const conversation = await prisma.ivoryConversation.findUnique({
    where: {
      channel_externalUserId: {
        channel: "web",
        externalUserId: visitorId,
      },
    },
  });
  const messages = conversation ? await listIvoryMessages(conversation.id) : [];
  const enriched = [];
  for (const message of messages) {
    const payload =
      message.payload && typeof message.payload === "object"
        ? message.payload
        : message.role === "assistant" ? await legacyCatalogPayload({
            body: message.body,
            locale,
            city: isIvoryCity(conversation?.citySlug) ? conversation.citySlug : city,
          }) : null;
    enriched.push({
      id: message.id,
      role: message.role,
      body: message.body,
      payload,
      createdAt: message.createdAt.toISOString(),
    });
  }
  const response = NextResponse.json({
    status: conversation?.status || "bot",
    citySlug: conversation?.citySlug || null,
    needsCity:
      conversation?.status !== "waiting_staff" &&
      conversation?.status !== "staff" &&
      messages.at(-1)?.role === "assistant" &&
      messages.at(-1)?.body === ivoryCopy[locale].askCity,
    messages: enriched,
  });
  response.cookies.set(IVORY_COOKIE, visitorId, cookieOptions());
  return response;
}

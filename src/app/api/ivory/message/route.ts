import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  IVORY_COOKIE,
  newIvoryVisitorId,
  receiveIvoryCustomerMessage,
  requestIvoryHandoff,
  getOrCreateIvoryConversation,
} from "@/features/ivory/converse";
import { allowIvoryRequest } from "@/features/ivory/rate-limit";
import { isIvoryCity } from "@/features/ivory/types";
import { clientIp } from "@/lib/delivery-engine/rate-limit";
import { isLocale } from "@/i18n/config";
import { webMessageExternalId } from "@/features/ivory/web-idempotency";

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

export async function POST(request: Request) {
  if (!allowIvoryRequest(`ivory:${clientIp(request)}`, 24, 60_000)) {
    return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });
  }

  const body = (await request.json().catch(() => null)) as {
    text?: string;
    locale?: string;
    city?: string;
    handoff?: boolean;
    messageId?: string;
    photo?: boolean;
    pageProduct?: string;
  } | null;

  const jar = await cookies();
  let visitorId = jar.get(IVORY_COOKIE)?.value?.trim() || "";
  if (!visitorId || visitorId.length > 80) visitorId = newIvoryVisitorId();
  const locale = isLocale(body?.locale || "") ? body!.locale! : "vi";
  const city = isIvoryCity(body?.city) ? body!.city : null;

  if (body?.handoff) {
    if (!city) {
      return NextResponse.json({ ok: false, error: "city_required" }, { status: 400 });
    }
    const conversation = await getOrCreateIvoryConversation({
      channel: "web",
      externalUserId: visitorId,
      locale,
      citySlug: city,
    });
    const handed = await requestIvoryHandoff(conversation.id, city);
    if (!handed) {
      return NextResponse.json({ ok: false, error: "city_required" }, { status: 400 });
    }
    const response = NextResponse.json({ ok: true, status: "waiting_staff" });
    response.cookies.set(IVORY_COOKIE, visitorId, cookieOptions());
    return response;
  }

  const result = await receiveIvoryCustomerMessage({
    channel: "web",
    externalUserId: visitorId,
    locale,
    citySlug: city,
    text: body?.text || "",
    externalId: webMessageExternalId(body?.messageId),
    photo: body?.photo === true,
    pageProduct: typeof body?.pageProduct === "string" && body.pageProduct.length <= 512 ? body.pageProduct : undefined,
  });
  const response = NextResponse.json(result, { status: result.ok ? 200 : 400 });
  response.cookies.set(IVORY_COOKIE, visitorId, cookieOptions());
  return response;
}

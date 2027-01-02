import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import {
  defaultLocale,
  isLocale,
  LOCALE_COOKIE,
  locales,
  type Locale,
} from "@/i18n/config";
import { homeMarkdown } from "@/lib/home-markdown";

import {
  CITY_COOKIE,
  CITY_HEADER,
  isCityQuerySlug,
} from "@/lib/city-slugs";
import { readStoreRequest } from "@/lib/local-stores";
import { IVORY_ORDER_COOKIE, IVORY_ORDER_QUERY } from "@/features/ivory/service-hours";
import { rewriteLegacyShopStyleRose } from "@/lib/catalog-query";

function prefersMarkdown(accept: string | null) {
  if (!accept) return false;
  const parts = accept.split(",").map((part) => part.trim().toLowerCase());
  const md = parts.find((part) => part.startsWith("text/markdown"));
  if (!md) return false;
  const html = parts.find((part) => part.startsWith("text/html"));
  if (!html) return true;
  const mdQ = Number(/q=([0-9.]+)/.exec(md)?.[1] ?? "1");
  const htmlQ = Number(/q=([0-9.]+)/.exec(html)?.[1] ?? "1");
  return mdQ >= htmlQ;
}

function preferredLocale(request: NextRequest): Locale {
  const raw = request.cookies.get(LOCALE_COOKIE)?.value;
  if (raw && isLocale(raw)) return raw;
  return defaultLocale;
}

function withLocaleCookie(response: NextResponse, locale: Locale) {
  response.cookies.set(LOCALE_COOKIE, locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
  return response;
}

/** Auth cookie refresh — only where session actually matters. */
export function needsAuthRefresh(pathname: string) {
  // Public Ivory web messages use a dedicated HttpOnly visitor cookie and
  // server rate limit; neither endpoint consumes Supabase customer auth.
  if (pathname === "/api/ivory/message" || pathname === "/api/ivory/thread") return false;
  return (
    pathname.startsWith("/api") ||
    pathname.startsWith("/auth") ||
    /\/(account|checkout)(\/|$)/.test(pathname)
  );
}

async function withSupabaseSession(request: NextRequest, response: NextResponse) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });
  // Refresh auth cookies on each matched request.
  await supabase.auth.getUser();
  return response;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Never run auth refresh on compiled assets — a Supabase failure must not 500 CSS/JS.
  if (
    pathname.startsWith("/_next/static") ||
    pathname.startsWith("/_next/image") ||
    pathname.startsWith("/favicon")
  ) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/_next")) {
    return NextResponse.next();
  }

  // Public Merchant / Shopping feeds — no locale prefix.
  if (pathname.startsWith("/feeds/")) {
    return NextResponse.next();
  }

  // Partner voucher verification is an existing unprefixed page. The generic
  // locale redirect otherwise sends /voucher to the nonexistent /vi/voucher.
  if (pathname === "/voucher" || pathname === "/voucher/") {
    return NextResponse.next();
  }
  if (locales.some((locale) =>
    pathname === `/${locale}/voucher` || pathname === `/${locale}/voucher/`
  )) {
    const url = request.nextUrl.clone();
    url.pathname = "/voucher";
    return NextResponse.redirect(url, 308);
  }

  if (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/auth")
  ) {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-pathname", pathname);
    if (pathname.startsWith("/admin")) {
      requestHeaders.set("x-admin-start-ms", String(Date.now()));
    }
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    // Staff authentication is the signed sf_admin cookie, checked by requireStaff
    // against StaffUser. Refreshing a separate Supabase customer session here
    // adds a remote auth request to every admin navigation and server action.
    return needsAuthRefresh(pathname)
      ? withSupabaseSession(request, response)
      : response;
  }

  const localeMatch = locales.find(
    (locale) => pathname === `/${locale}` || pathname === `/${locale}/`,
  );
  if (localeMatch && prefersMarkdown(request.headers.get("accept"))) {
    return withLocaleCookie(
      new NextResponse(homeMarkdown(localeMatch), {
        headers: {
          "Content-Type": "text/markdown; charset=utf-8",
          "Cache-Control": "public, max-age=300",
        },
      }),
      localeMatch,
    );
  }

  const pathLocale = locales.find(
    (locale) =>
      pathname === `/${locale}` || pathname.startsWith(`/${locale}/`),
  );
  if (pathLocale) {
    // Legacy tag ?style= (mix/garden/ribbon/wrapped/rose) → strip; rose → flower=rose.
    if (
      pathname === `/${pathLocale}/shop` ||
      pathname === `/${pathLocale}/shop/`
    ) {
      const rewritten = rewriteLegacyShopStyleRose(request.nextUrl.searchParams);
      if (rewritten.changed) {
        const url = request.nextUrl.clone();
        const qs = rewritten.searchParams.toString();
        url.search = qs ? `?${qs}` : "";
        return NextResponse.redirect(url, 308);
      }
    }

    // Keep preference in sync when browsing a locale URL directly.
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-pathname", pathname);
    // Root layout reads this for SSR `<html lang>` (Googlebot ignores client fixes).
    requestHeaders.set("x-locale", pathLocale);
    // Google local listings pass store_code. That studio wins over ?city= and the cookie.
    const storeRequest = readStoreRequest({
      store_code: request.nextUrl.searchParams.get("store_code"),
      store: request.nextUrl.searchParams.get("store"),
    });
    // Footer / SEO city links: /shop?city=danang switches the active studio.
    const cityQuery = request.nextUrl.searchParams
      .get("city")
      ?.trim()
      .toLowerCase();
    const cityFromRequest =
      storeRequest.kind === "valid"
        ? storeRequest.citySlug
        : storeRequest.kind === "none" && isCityQuerySlug(cityQuery)
          ? cityQuery
          : null;
    if (cityFromRequest) {
      requestHeaders.set(CITY_HEADER, cityFromRequest);
      request.cookies.set(CITY_COOKIE, cityFromRequest);
    }
    const response = NextResponse.next({
      request: { headers: requestHeaders },
    });
    const current = request.cookies.get(LOCALE_COOKIE)?.value;
    if (current !== pathLocale) {
      response.cookies.set(LOCALE_COOKIE, pathLocale, {
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
        sameSite: "lax",
      });
    }
    if (cityFromRequest) {
      response.cookies.set(CITY_COOKIE, cityFromRequest, {
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
        sameSite: "lax",
      });
    }
    // Context for the existing checkout, not an authentication credential.
    if (cityFromRequest === "danang" && request.nextUrl.searchParams.get(IVORY_ORDER_QUERY) === "1") {
      response.cookies.set(IVORY_ORDER_COOKIE,"1",{path:"/",maxAge:86400,sameSite:"lax",httpOnly:true,secure:process.env.NODE_ENV==="production"});
    }
    if (request.cookies.get("sf_admin")?.value) {
      response.cookies.set("sf_staff", "1", {
        path: "/",
        maxAge: 60 * 60 * 24 * 14,
        sameSite: "lax",
      });
    } else if (request.cookies.get("sf_staff")?.value) {
      response.cookies.delete("sf_staff");
    }
    // Public catalog/marketing pages skip Supabase getUser (saves TTFB).
    if (needsAuthRefresh(pathname)) {
      return withSupabaseSession(request, response);
    }
    return response;
  }

  const locale = preferredLocale(request);

  if (pathname === "/" && prefersMarkdown(request.headers.get("accept"))) {
    return withLocaleCookie(
      new NextResponse(homeMarkdown(locale), {
        headers: {
          "Content-Type": "text/markdown; charset=utf-8",
          "Cache-Control": "public, max-age=300",
        },
      }),
      locale,
    );
  }

  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
  return withLocaleCookie(NextResponse.redirect(url), locale);
}

export const config = {
  matcher: ["/((?!_next|.*\\..*).*)"],
};

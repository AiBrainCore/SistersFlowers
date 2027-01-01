import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  cartItems,
  isOnlineShopOrder,
  trackEcommerce,
  trackProductContactClick,
  trackPurchaseOnce,
} from "@/lib/analytics";
import { encodeConsent, readConsent, googleConsent, CONSENT_COOKIE, CONSENT_EVENT, CONSENT_MAX_AGE, OPTIONAL_DENIED } from "@/lib/cookie-consent";
import { COOKIE_COPY } from "@/lib/cookie-consent-copy";
import { runInNewContext } from "node:vm";
import { NextRequest } from "next/server";
import { middleware } from "@/middleware";
import {
  excludeAnalyticsInBrowser,
  excludeAnalyticsOnRequest,
  gtmBootstrapScript,
  INTERNAL_ANALYTICS_COOKIE,
} from "@/lib/gtm";

const consentCookie = (analytics: boolean, advertising: boolean, now = Date.now()) =>
  `${CONSENT_COOKIE}=${encodeConsent({analytics, advertising}, now)}`;

describe("cartItems", () => {
  it("uses SKU when present and keeps quantity and price", () => {
    assert.deepEqual(
      cartItems([
        {
          sku: "SF-0018",
          slug: "bouquet-img-0018",
          name: "Hydrangea",
          price: 600000,
          qty: 2,
          size: "md",
        },
      ]),
      [
        {
          item_id: "SF-0018",
          item_name: "Hydrangea",
          price: 600000,
          quantity: 2,
          item_variant: "md",
        },
      ],
    );
  });
});


describe("internal analytics exclusion", () => {
  it("excludes the complete admin area, including login before authentication", () => {
    for (const pathname of ["/admin", "/admin/", "/admin/login", "/admin/orders", "/admin/products"]) {
      assert.equal(excludeAnalyticsOnRequest({ pathname, hasStaffSession: false }), true);
      assert.equal(excludeAnalyticsInBrowser(pathname, ""), true);
    }
  });

  it("forwards the actual admin and storefront paths to the server layout", async () => {
    const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    // Do not contact any account or environment from this middleware test.
    process.env.NEXT_PUBLIC_SUPABASE_URL = "";
    try {
      for (const pathname of ["/admin/login", "/admin/orders", "/vi/shop", "/en/shop"]) {
        const response = await middleware(new NextRequest(`https://sistersflowers.vn${pathname}`, {
          headers: { "x-pathname": "/spurious" },
        }));
        assert.equal(response.status, 200);
        assert.equal(response.headers.get("x-middleware-request-x-pathname"), pathname);
      }
    } finally {
      if (previousUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      else process.env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
    }
  });

  it("keeps public customers and checkout measurable in every language", () => {
    for (const locale of ["vi", "en", "ru", "ko", "zh"]) {
      for (const path of ["shop", "shop/admin-flower", "checkout", "checkout/success", "journal/article"]) {
        const pathname = `/${locale}/${path}`;
        assert.equal(excludeAnalyticsOnRequest({ pathname, hasStaffSession: false }), false);
        assert.equal(excludeAnalyticsInBrowser(pathname, "sf_city=danang; sf_staff=0"), false);
      }
    }
  });

  it("excludes authenticated staff and opt-in work browsers in both stores", () => {
    for (const pathname of ["/vi/shop", "/en/shop", "/vi/order/pay/token", "/vi/checkout/success"]) {
      assert.equal(excludeAnalyticsOnRequest({ pathname, hasStaffSession: true }), true);
      assert.equal(excludeAnalyticsOnRequest({ pathname, hasStaffSession: false, internalDevice: "1" }), true);
      assert.equal(excludeAnalyticsInBrowser(pathname, "sf_city=dalat; sf_staff=1"), true);
      assert.equal(excludeAnalyticsInBrowser(pathname, `${INTERNAL_ANALYTICS_COOKIE}=1`), true);
      assert.equal(excludeAnalyticsInBrowser(pathname, `other_${INTERNAL_ANALYTICS_COOKIE}=1; sf_staff=10`), false);
    }
    assert.equal(excludeAnalyticsOnRequest({ pathname: "/vi/shop", hasStaffSession: false, internalDevice: "0" }), false);
  });

  function runBootstrap(pathname: string, cookie: string) {
    let idle: (() => void) | undefined;
    const inserted: string[] = [];
    const assigned: string[] = [];
    const listeners: Record<string, Array<(event?: { type?: string; stopImmediatePropagation?: () => void }) => void>> = {};
    const location = {
      pathname,
      href: `https://sistersflowers.vn${pathname}`,
      origin: "https://sistersflowers.vn",
      assign: (url: string) => assigned.push(url),
      reload: () => assigned.push("reload"),
    };
    const window = {
      location,
      history: {
        pushState(...args: unknown[]) { void args; },
        replaceState(...args: unknown[]) { void args; },
      },
      addEventListener: (name: string, callback: (event?: { type?: string; stopImmediatePropagation?: () => void }) => void) => {
        (listeners[name] ||= []).push(callback);
      },
      requestIdleCallback(callback: () => void) { idle = callback; },
      dataLayer: undefined as unknown[] | undefined,
    };
    const document = {
      cookie,
      getElementsByTagName: () => [{ parentNode: { insertBefore: (node: { src: string }) => inserted.push(node.src) } }],
      createElement: () => ({}),
    };
    runInNewContext(gtmBootstrapScript("GTM-TEST"), { window, document, URL });
    return { window, document, inserted, assigned, listeners, runIdle: () => idle?.() };
  }

  it("does not initialize or download GTM on admin or staff-device requests", () => {
    for (const [path, cookie] of [["/admin/login", ""], ["/vi/shop", "sf_staff=1"], ["/vi/shop", `${INTERNAL_ANALYTICS_COOKIE}=1`]]) {
      const state = runBootstrap(path, cookie);
      state.runIdle();
      assert.equal(state.window.dataLayer, undefined);
      assert.deepEqual(state.inserted, []);
    }
  });

  it("keeps the usual deferred GTM download for clients and rechecks the opt-out before download", () => {
    const customer = runBootstrap("/vi/shop", "sf_city=danang; " + consentCookie(true,true));
    assert.ok((customer.window.dataLayer?.length ?? 0) >= 6);
    assert.deepEqual(customer.inserted, []);
    customer.runIdle();
    assert.deepEqual(customer.inserted, ["https://www.googletagmanager.com/gtm.js?id=GTM-TEST"]);
    const staff = runBootstrap("/vi/shop", consentCookie(true,true));
    staff.document.cookie = "sf_staff=1; " + consentCookie(true,true);
    staff.runIdle();
    assert.deepEqual(staff.inserted, []);
    const admin = runBootstrap("/vi/shop", consentCookie(true,true));
    admin.window.location.pathname = "/admin";
    admin.runIdle();
    assert.deepEqual(admin.inserted, []);
  });

  it("blocks GTM and optional cookies until analytics is explicitly accepted", () => {
    for (const cookie of ["", "sf_city=danang", consentCookie(false,false), consentCookie(false,true), consentCookie(true,true, Date.now()-CONSENT_MAX_AGE*1000-1000)]) {
      const state = runBootstrap("/vi/shop", cookie);
      state.runIdle();
      assert.deepEqual(state.inserted, []);
    }
    const state = runBootstrap("/vi/shop", "");
    const first = Array.from(state.window.dataLayer?.[0] as ArrayLike<unknown>);
    assert.equal(first[0], "consent");
    assert.equal(first[1], "default");
    assert.equal((first[2] as Record<string, string>).analytics_storage, "denied");
    state.document.cookie = consentCookie(true,false);
    state.listeners[CONSENT_EVENT]?.[0]?.({type:CONSENT_EVENT});
    state.runIdle();
    assert.equal(state.inserted.length, 1);
    const updates = state.window.dataLayer?.map((item) => Array.from(item as ArrayLike<unknown>)).filter((item) => item[0]==="consent" && item[1]==="update") ?? [];
    const flags = updates.at(-1)?.[2] as Record<string,string>;
    assert.equal(flags.analytics_storage, "granted");
    assert.equal(flags.ad_storage, "denied");
    assert.equal(flags.ad_user_data, "denied");
    assert.equal(flags.ad_personalization, "denied");
    state.document.cookie = consentCookie(false,false);
    state.listeners.focus?.[0]?.({type:"focus"});
    assert.deepEqual(state.assigned, ["reload"]);
  });

  it("forces a document navigation before an initialized GTM can cross into admin or an internal browser state", () => {
    const customer = runBootstrap("/vi/shop", "");
    customer.window.history.pushState({}, "", "/admin/login");
    assert.deepEqual(customer.assigned, ["https://sistersflowers.vn/admin/login"]);

    const optedIn = runBootstrap("/vi/shop", "");
    optedIn.document.cookie = `${INTERNAL_ANALYTICS_COOKIE}=1`;
    optedIn.window.history.pushState({}, "", "/vi");
    assert.deepEqual(optedIn.assigned, ["https://sistersflowers.vn/vi"]);

    let stopped = false;
    customer.document.cookie = `${INTERNAL_ANALYTICS_COOKIE}=1`;
    customer.listeners.popstate?.[0]?.({ stopImmediatePropagation: () => { stopped = true; } });
    assert.equal(stopped, true);
    assert.equal(customer.assigned[1], "reload");
  });

  it("counts online storefront orders only, never studio or other-origin orders", () => {
    assert.equal(isOnlineShopOrder("shop"), true);
    for (const source of ["studio", "admin", "phone", "zalo", "", undefined]) {
      assert.equal(isOnlineShopOrder(source), false);
    }
  });

  it("suppresses staff ecommerce/purchases without marking the transaction sent; customers still send once", () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
    };
    const globals = {
      window: { location: { pathname: "/vi/checkout/success", search: "?utm_source=google" }, dataLayer: [] as Record<string, unknown>[] },
      document: { cookie: "sf_staff=1", documentElement: { lang: "vi" } },
      localStorage: storage,
      sessionStorage: storage,
    };
    const previous = Object.fromEntries(Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
    for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
    try {
      const order = { transactionId: "test-order", value: 500000, items: [], city: "danang" };
      for (const cookie of ["", consentCookie(false,false), consentCookie(false,true), "sf_staff=1; "+consentCookie(true,true), `${INTERNAL_ANALYTICS_COOKIE}=1; ${consentCookie(true,true)}`]) {
        globals.document.cookie = cookie;
        trackEcommerce("add_to_cart", { value: 500000 });
        trackPurchaseOnce(order);
        assert.deepEqual(globals.window.dataLayer, []);
        assert.equal(values.has("sf_purchase_test-order"), false);
      }
      globals.document.cookie = "sf_city=danang; " + consentCookie(true,true);
      trackEcommerce("add_to_cart", { value: 500000 });
      trackPurchaseOnce(order);
      trackPurchaseOnce(order);
      const events = globals.window.dataLayer.filter((entry) => entry.event);
      assert.deepEqual(events.map((entry) => entry.event), ["add_to_cart", "purchase"]);
      assert.equal((events[1].ecommerce as Record<string, unknown>).transaction_id, "test-order");
      assert.equal(events[1].campaign_source, "google");
      assert.equal(events[1].city, "danang");
    } finally {
      for (const [key, descriptor] of Object.entries(previous)) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else Reflect.deleteProperty(globalThis, key);
      }
    }
  });
});

describe("product contact analytics", () => {
  it("emits contact intent only after analytics consent and excludes staff devices", () => {
    const globals = {
      window: { location: { pathname: "/vi/shop/bouquet-img-1280" }, dataLayer: [] as Record<string, unknown>[] },
      document: { cookie: "sf_staff=1" },
    };
    const previous = Object.fromEntries(Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
    for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
    try {
      const input = { channel: "zalo" as const, slug: "bouquet-img-1280", city: "danang", locale: "vi" };
      for (const cookie of ["", "sf_city=danang", consentCookie(false,false), consentCookie(false,true), "sf_staff=1; " + consentCookie(true,true), `${INTERNAL_ANALYTICS_COOKIE}=1; ${consentCookie(true,true)}`]) {
        globals.document.cookie = cookie;
        trackProductContactClick(input);
        assert.deepEqual(globals.window.dataLayer, []);
      }
      globals.document.cookie = "sf_city=danang; " + consentCookie(true,false);
      trackProductContactClick(input);
      assert.deepEqual(globals.window.dataLayer, [{
        event: "product_contact_click", contact_channel: "zalo",
        product_slug: "bouquet-img-1280", city: "danang", locale: "vi",
      }]);
      trackProductContactClick({ ...input, channel: "whatsapp" });
      assert.equal(globals.window.dataLayer[1].event, "product_contact_click");
      assert.equal(globals.window.dataLayer[1].contact_channel, "whatsapp");
    } finally {
      for (const [key, descriptor] of Object.entries(previous)) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else Reflect.deleteProperty(globalThis, key);
      }
    }
  });
});

describe("versioned cookie preferences", () => {
  it("never treats missing, expired, malformed or unknown versions as permission", () => {
    const now = Date.now();
    for (const value of ["", "sf_other=1", `${CONSENT_COOKIE}=true`, `${CONSENT_COOKIE}=v2.1.1.123`,
      consentCookie(true,true,now - CONSENT_MAX_AGE*1000-1000)]) {
      assert.equal(readConsent(value,now), null);
    }
    for (const analytics of [false,true]) for (const advertising of [false,true]) {
      const saved = readConsent(consentCookie(analytics,advertising,now),now)!;
      assert.equal(saved.analytics,analytics);
      assert.equal(saved.advertising,advertising);
      assert.equal(googleConsent(saved).analytics_storage,analytics?"granted":"denied");
      assert.equal(googleConsent(saved).ad_user_data,advertising?"granted":"denied");
    }
  });
  it("keeps the consent labels and detailed policies complete in all five languages", () => {
    assert.deepEqual(Object.keys(COOKIE_COPY).sort(), ["en","ko","ru","vi","zh"]);
    const keys = Object.keys(COOKIE_COPY.en).sort();
    for (const copy of Object.values(COOKIE_COPY)) {
      assert.deepEqual(Object.keys(copy).sort(),keys);
      for (const value of Object.values(copy)) assert.ok(value.trim());
    }
    assert.deepEqual(OPTIONAL_DENIED,{analytics:false,advertising:false});
  });
});

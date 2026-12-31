import assert from "node:assert/strict";
import { test } from "node:test";
import { messengerCatalogMessage, compactMessengerCatalog } from "./messenger-catalog";
import { ivoryShopHref } from "./shop-link";
import { parseIvorySearch } from "./search";
import { parseCatalogSearchParams } from "@/lib/catalog-query";
import type { IvoryCatalogPayload, IvoryProductCard } from "./types";

const card: IvoryProductCard = {
  slug: "bouquet-1", sku: "SF-01", name: "Pink Rose Bouquet",
  priceVnd: 950000, priceLabel: "950,000₫ · Large",
  imageUrl: "/bouquets/real.jpg", href: "/en/shop/bouquet-1?store_code=SF-DANANG&size=lg",
};
const payload: IvoryCatalogPayload = {
  kind: "catalog", intro: "Flowers in Da Nang", exact: [card], alternatives: [],
  viewAllHref: "/en/shop?city=danang&max=1000000&sort=price-desc",
  viewAllLabel: "View all flowers", viewProductLabel: "View product",
};
test("Messenger shows up to five native photo cards with clear prices and full-height shop links", () => {
  const message = messengerCatalogMessage({...payload, exact: Array(7).fill(card)})!;
  const template = message.attachment.payload;
  assert.equal(template.template_type, "generic");
  assert.equal(template.elements?.length, 5);
  for (const element of template.elements!) {
    assert.equal(element.title, card.name);
    assert.equal(element.subtitle, card.priceLabel);
    assert.equal(element.image_url, "https://sistersflowers.vn/bouquets/real.jpg");
    assert.equal(element.default_action.url, "https://sistersflowers.vn" + card.href + "&ivory_order=1");
    assert.equal(element.buttons[0]?.webview_height_ratio, "full");
    assert.equal(element.buttons[1]?.url, "https://sistersflowers.vn" + payload.viewAllHref + "&ivory_order=1");
    assert.equal(element.buttons[0]?.title, "View product");
  }
});
test("only safe DN shop and photo destinations can become cards", () => {
  const invalid: IvoryProductCard[] = [
    {...card, href: "/en/shop/bouquet-1?store_code=SF-DALAT"},
    {...card, href: "https://evil.example/en/shop/bouquet-1?store_code=SF-DANANG"},
    {...card, imageUrl: "//evil.example/a.jpg"},
    {...card, imageUrl: ""},
    {...card, unavailable: true},
  ];
  const message = messengerCatalogMessage({...payload, exact: [...invalid, card]})!;
  assert.equal(message.attachment.payload.elements?.length, 1);
  assert.equal(messengerCatalogMessage({...payload, viewAllHref:"/en/shop?city=dalat"}), undefined);
});
test("no exact matches gives a short alternatives label or a native browse button; fallback has one URL", () => {
  const alternatives = messengerCatalogMessage({...payload, exact: [], alternatives: [card]})!;
  assert.match(alternatives.attachment.payload.elements![0]!.subtitle, /Alternative/);
  const empty = messengerCatalogMessage({...payload, exact: []})!;
  assert.equal(empty.attachment.payload.template_type, "button");
  assert.equal(empty.attachment.payload.buttons?.length, 1);
  assert.equal((compactMessengerCatalog(payload).match(/https:\/\//g)||[]).length, 1);
  assert.ok(!compactMessengerCatalog(payload).includes(card.href));
});
test("the mini-shop preserves real catalog query parameters and locale", () => {
  const href = ivoryShopHref("vi", "danang", parseIvorySearch("red rose birthday bouquet around 1000k"));
  const url = new URL(href, "https://sistersflowers.vn");
  assert.equal(url.pathname, "/vi/shop");
  assert.equal(url.searchParams.get("city"), "danang");
  const query = parseCatalogSearchParams(Object.fromEntries(url.searchParams));
  assert.equal(query.maxPrice, 1000000);
  assert.equal(query.sort, "price-desc");
  assert.deepEqual(query.flowers, ["rose"]);
  assert.deepEqual(query.colors, ["red"]);
  assert.deepEqual(query.categories, ["birthday"]);
  assert.equal(query.productType, "bouquet");
});

test("Graph delivery uses native template and falls back only after rejection, never ambiguous failures", async () => {
  const { sendIvoryMessengerCatalog } = await import("./outbound");
  const keys = ["IVORY_META_VERIFY_TOKEN", "IVORY_META_APP_SECRET", "IVORY_META_PAGE_TOKEN", "IVORY_META_MESSENGER_ENABLED"];
  const old = keys.map(key => process.env[key]);
  const originalFetch = globalThis.fetch;
  const sends: Array<{url: string; body: Record<string, unknown>}> = [];
  let statuses = [200];
  try {
    for (const key of keys.slice(0, 3)) process.env[key] = "test-only";
    process.env.IVORY_META_MESSENGER_ENABLED = "true";
    globalThis.fetch = async (url, init) => {
      sends.push({ url: String(url), body: JSON.parse(String(init?.body)) });
      return new Response(null, {status: statuses.shift() ?? 200});
    };
    assert.equal(await sendIvoryMessengerCatalog("test-id", payload), true);
    assert.equal(sends.length, 1);
    assert.match(sends[0]!.url, /134018413136950\/messages$/);
    assert.deepEqual(sends[0]!.body.message, messengerCatalogMessage(payload));
    sends.length = 0;
    statuses = [400, 200];
    assert.equal(await sendIvoryMessengerCatalog("test-id", payload), true);
    assert.equal(sends.length, 2);
    assert.deepEqual(sends[1]!.body.message, { text: compactMessengerCatalog(payload) });
    sends.length = 0;
    statuses = [500];
    assert.equal(await sendIvoryMessengerCatalog("test-id", payload), false);
    assert.equal(sends.length, 1);
    sends.length = 0;
    delete process.env.IVORY_META_MESSENGER_ENABLED;
    assert.equal(await sendIvoryMessengerCatalog("test-id", payload), false);
    assert.equal(sends.length, 0);
  } finally {
    globalThis.fetch = originalFetch;
    keys.forEach((key, i) => old[i] === undefined ? delete process.env[key] : process.env[key] = old[i]);
  }
});

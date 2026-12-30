import test from "node:test";
import assert from "node:assert/strict";
import { contactCopy, productContactLinks, productContactMessage } from "./product-contact";
import { defaultContactSettings, validContactSettings } from "./product-contact-settings";
import { locales } from "../i18n/config";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProductPurchase } from "@/components/product-purchase";
import { CartProvider } from "@/context/cart-context";
import { getDictionary } from "@/i18n/dictionaries";
import { formatVnd, type Product } from "@/data/products";

test("all locales include product context and omit missing optional fields", () => {
  for (const locale of locales) {
    assert.ok(contactCopy[locale].title);
    assert.ok(contactCopy[locale].orderViaZalo.includes("Zalo"));
    const message = productContactMessage({ locale, name: "Lilies", sku: "SF-0018", size: "M", price: 850000, city: "Da Lat", url: "https://sistersflowers.vn/en/shop/lilies?store_code=SF-DALAT" });
    for (const part of ["Lilies", "SF-0018", "M", "Da Lat", "VND", "store_code=SF-DALAT"]) assert.ok(message.includes(part));
    const plain = productContactMessage({ locale, name: "Lilies", price: 1, url: "https://sistersflowers.vn" });
    assert.ok(!plain.includes(contactCopy[locale].sku + ":"));
    assert.ok(!plain.includes(contactCopy[locale].size + ":"));
  }
});
test("links use the selected studio and encode WhatsApp text", () => {
  const studio = defaultContactSettings("dalat");
  const message = "Hoa & lilies\nhttps://sistersflowers.vn/vi/shop/a";
  const links = productContactLinks(studio, message);
  assert.equal(new URL(links.whatsapp).pathname, "/" + studio.whatsappDigits);
  assert.equal(new URL(links.whatsapp).searchParams.get("text"), message);
  assert.equal(links.messenger, studio.messengerUrl);
  assert.equal(links.zalo, studio.zaloUrl);
  assert.equal(links.call, "tel:+" + studio.phoneDigits);
});
test("settings reject untrusted links and invalid numbers", () => {
  const s = defaultContactSettings("danang");
  assert.ok(validContactSettings(s));
  assert.ok(!validContactSettings({ ...s, messengerUrl: "https://evil.example/a" }));
  assert.ok(!validContactSettings({ ...s, phoneDigits: "123" }));
});

test("order message reopens the exact selected variant in the chosen store", () => {
  const message = productContactMessage({
    locale: "vi", name: "Bó hoa ly hồng", sku: "SF-1280", size: "Nhỏ",
    sizeId: "sm", price: 350_000,
    url: "https://sistersflowers.vn/vi/shop/bouquet-img-1280?store_code=SF-DANANG&size=md",
  });
  const link = new URL(message.split("\n").at(-1)!);
  assert.equal(link.searchParams.get("size"), "sm");
  assert.equal(link.searchParams.get("store_code"), "SF-DANANG");
  assert.ok(message.includes("350.000 VND"));
});

test("rendered purchase controls show the advertised size and a direct localized Zalo link", () => {
  const product: Product = {
    slug: "bouquet-img-1280", sku: "SF-1280", productType: "bouquet",
    price: 350_000, sizePrices: { sm: 350_000, md: 650_000, lg: 850_000 },
    image: "/brand/social/zalo.png", accent: "", names: { vi: "Bó hoa ly hồng", en: "Pink lilies" },
    tags: {}, blurb: {}, story: {},
  };
  for (const locale of locales) {
    const settings = defaultContactSettings("danang");
    for (const [requested, price] of [[undefined, 350_000], ["md", 650_000], ["lg", 850_000]] as const) {
      const html = renderToStaticMarkup(createElement(CartProvider, null,
        createElement(ProductPurchase, {
          product, locale, dictionary: getDictionary(locale), addons: [],
          initialSize: requested,
          publicProductUrl: `https://sistersflowers.vn/${locale}/shop/bouquet-img-1280?store_code=SF-DANANG`,
          cityLabel: "Đà Nẵng", contactSettings: settings,
        }),
      ));
      const selected = html.match(/<button[^>]*aria-pressed="true"[^>]*>.*?<\/button>/)?.[0];
      assert.ok(selected?.includes(formatVnd(price, locale)), `${locale}: selected price ${price}`);
      assert.ok(html.includes(contactCopy[locale].orderViaZalo));
      assert.ok(html.includes(`href="${settings.zaloUrl}"`));
    }
  }
});

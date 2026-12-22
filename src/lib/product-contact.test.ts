import test from "node:test";
import assert from "node:assert/strict";
import { contactCopy, productContactLinks, productContactMessage } from "./product-contact";
import { defaultContactSettings, validContactSettings } from "./product-contact-settings";
import { locales } from "../i18n/config";

test("all locales include product context and omit missing optional fields", () => {
  for (const locale of locales) {
    assert.ok(contactCopy[locale].title);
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

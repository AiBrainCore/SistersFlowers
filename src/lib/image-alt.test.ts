import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { dictionaries } from "@/i18n/dictionaries";
import { locales } from "@/i18n/config";
import { ensureImageAlt } from "@/lib/journal-html";

const pages = [
  ["about", "t.about.heroAlt"],
  ["hotels", "t.hotels.heroAlt"],
  ["weddings", "t.weddings.heroAlt"],
] as const;

describe("localized informative image alts", () => {
  it("gives about, hotels and weddings a non-empty alt in every locale", () => {
    for (const locale of locales) {
      const t = dictionaries[locale];
      for (const value of [
        t.about.heroAlt,
        t.hotels.heroAlt,
        t.weddings.heroAlt,
        t.home.studioImageAlt,
        t.home.personalImageAlt,
        t.home.christmasBanner.imageAlt,
      ]) {
        assert.equal(typeof value, "string");
        assert.ok(value.trim().length >= 8, `${locale} alt too short`);
      }
    }
  });

  it("wires the Bing-reported pages to dictionary alts", () => {
    for (const [page, expr] of pages) {
      const source = readFileSync(
        new URL(`../app/[locale]/${page}/page.tsx`, import.meta.url),
        "utf8",
      );
      assert.match(source, new RegExp(`alt=\\{${expr.replace(".", "\\.")}\\}`));
      assert.doesNotMatch(source, /alt=""/);
    }
  });
});

describe("ensureImageAlt", () => {
  it("adds alt only when the attribute is missing", () => {
    const html = `<p>Hi</p><img src="/a.jpg"><img src="/b.jpg" alt=""><img src="/c.jpg" alt="Roses" />`;
    const out = ensureImageAlt(html, 'Studio bouquet');
    assert.match(out, /<img alt="Studio bouquet" src="\/a.jpg">/);
    assert.match(out, /<img src="\/b.jpg" alt="">/);
    assert.match(out, /<img src="\/c.jpg" alt="Roses" \/>/);
  });
});

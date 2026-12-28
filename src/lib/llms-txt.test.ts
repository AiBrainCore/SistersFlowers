import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildLlmsTxt } from "./llms-txt";

describe("llms.txt", () => {
  const body = buildLlmsTxt();
  const links = [...body.matchAll(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g)];

  it("uses one H1, a summary, and Markdown links", () => {
    const lines = body.trim().split("\n");
    assert.equal(lines[0], "# Sisters Flowers");
    assert.equal(lines.filter((line) => line.startsWith("# ")).length, 1);
    assert.match(body, /^> Sisters Flowers is a flower shop/m);
    assert.ok(links.length >= 20, `expected Markdown links, found ${links.length}`);
    assert.ok(links.every((match) => match[2].startsWith("http")));
    assert.equal(/<html|<body/i.test(body), false);
  });

  it("links verified public catalogs and policies", () => {
    const paths = links.map((match) => {
      const url = new URL(match[2]);
      return `${url.pathname}${url.search}`;
    });
    for (const path of [
      "/vi/shop?city=danang",
      "/vi/shop?city=dalat",
      "/vi/delivery",
      "/vi/contact",
      "/vi/journal/how-to-keep-cut-flowers-fresh-longer",
      "/sitemap.xml",
    ]) {
      assert.ok(paths.includes(path), path);
    }
  });

  it("does not list private or administrative resources", () => {
    for (const href of links.map((match) => match[2])) {
      const path = new URL(href).pathname;
      assert.equal(path.startsWith("/admin"), false, href);
      assert.equal(path.startsWith("/api"), false, href);
      assert.equal(path.includes("/checkout"), false, href);
      assert.equal(path.includes("/account"), false, href);
    }
  });
});

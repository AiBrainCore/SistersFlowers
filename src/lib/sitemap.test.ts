import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import type { Prisma } from "@prisma/client";
import sitemap from "@/app/sitemap";
import { prisma } from "@/lib/db";
import { PUBLIC_SITE_ORIGIN } from "@/lib/seo";

function mockFindMany<Args>(
  t: TestContext,
  delegate: { findMany: unknown },
  implementation: (args: Args) => Promise<object[]>,
) {
  // Prisma delegates resolve methods through a proxy, not a value descriptor.
  const original = delegate.findMany;
  const spy = t.mock.fn(implementation);
  delegate.findMany = spy;
  t.after(() => { delegate.findMany = original; });
  return spy;
}

function mockOtherSections(t: TestContext) {
  mockFindMany(t, prisma.journalPost, async () => []);
  mockFindMany(t, prisma.workshop, async () => []);
}

test("sitemap emits each published product in five locales with canonical alternates and artwork", async (t) => {
  mockOtherSections(t);
  const updatedAt = new Date("2026-12-27T00:00:00.000Z");
  const products = mockFindMany<Prisma.ProductFindManyArgs>(t, prisma.product, async () => [
    { slug: "bouquet-fixture", image: "/products/bouquet.webp", updatedAt, productType: "bouquet", cityStock: [], categories: [], attributes: [] },
  ]);
  const pages = await sitemap();
  assert.deepEqual(products.mock.calls[0]?.arguments[0], {
    where: { published: true, slug: { not: "" } },
    select: {
      slug: true, image: true, updatedAt: true, productType: true,
      cityStock: { select: { available: true, city: { select: { slug: true } } } },
      categories: { select: { category: { select: { slug: true, active: true } } } },
      attributes: { select: { attribute: { select: { slug: true, kind: true } } } },
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { slug: "asc" }],
  });
  assert.equal(products.mock.callCount(), 1);
  const langPaths = ["vi", "en", "ru", "ko", "zh"].map(
    (locale) => `${PUBLIC_SITE_ORIGIN}/${locale}/shop/bouquet-fixture`,
  );
  const detail = pages.filter(({ url }) => url.endsWith("/shop/bouquet-fixture"));
  assert.deepEqual(detail.map(({ url }) => url), langPaths);
  for (const page of detail) {
    assert.deepEqual(page.alternates?.languages, {
      vi: langPaths[0], en: langPaths[1], ru: langPaths[2], ko: langPaths[3],
      "zh-CN": langPaths[4], "x-default": langPaths[0],
    });
    assert.deepEqual(page.images, [`${PUBLIC_SITE_ORIGIN}/products/bouquet.webp`]);
    assert.equal(page.lastModified, updatedAt);
  }
  assert(pages.some(({ url }) => url === `${PUBLIC_SITE_ORIGIN}/vi/shop?city=dalat`));
  assert.equal(pages.filter(({ url }) => url.endsWith("/shop?city=danang&type=bouquet")).length, 5);
  assert.ok(!pages.some(({ url }) => url.endsWith("/shop?type=stand-tray")));
});

test("a failed product read rejects sitemap generation rather than returning a partial sitemap", async (t) => {
  mockOtherSections(t);
  const error = new Error("product query failed");
  mockFindMany(t, prisma.product, async () => { throw error; });
  await assert.rejects(sitemap, (cause) => cause === error);
});

test("a successful read of an empty catalog still returns the public sitemap", async (t) => {
  mockOtherSections(t);
  mockFindMany(t, prisma.product, async () => []);
  const pages = await sitemap();
  assert(pages.some(({ url }) => url === `${PUBLIC_SITE_ORIGIN}/en/shop`));
  assert(!pages.some(({ url }) => new URL(url).pathname.includes("/shop/")));
});

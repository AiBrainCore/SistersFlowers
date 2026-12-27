import assert from "node:assert/strict";
import { describe, it } from "node:test";
import sharp from "sharp";
import { locales } from "@/i18n/config";
import {
  homepageProductListJsonLd,
  productJsonLd,
  shopCatalogJsonLd,
} from "@/lib/seo";
import { checkMerchantImage } from "./image-validation";
import { merchantImageUrlIssue } from "./image-url";

const image =
  "https://vztzjqodazcolxfcljsf.supabase.co/storage/v1/object/public/catalog/bouquet/bouquet-img-5621/main.webp?v=upright1";

describe("Merchant image URL validation", () => {
  it("accepts public images and preserves cache version parameters", () => {
    assert.equal(merchantImageUrlIssue(image), null);
    assert.equal(
      merchantImageUrlIssue("https://sistersflowers.vn/catalog/tree.jpg"),
      null,
    );
  });

  it("detects malformed, private and expiring image URLs", () => {
    assert.equal(merchantImageUrlIssue("/catalog/a.jpg"), "invalid_url");
    assert.equal(
      merchantImageUrlIssue("http://sistersflowers.vn/a.jpg"),
      "not_https",
    );
    assert.equal(
      merchantImageUrlIssue(`https://sistersflowers.vn/${image}`),
      "doubled_origin",
    );
    assert.equal(
      merchantImageUrlIssue("https://sistersflowers.vn/a.jpg?token=abc"),
      "signed_or_private_url",
    );
    assert.equal(
      merchantImageUrlIssue(
        "https://vztzjqodazcolxfcljsf.supabase.co/storage/v1/object/sign/catalog/a.jpg",
      ),
      "signed_or_private_url",
    );
    assert.equal(
      merchantImageUrlIssue("https://localhost/a.jpg"),
      "non_public_host",
    );
  });

  it("downloads and decodes a valid image without credentials", async () => {
    const data = await sharp({
      create: {
        width: 120,
        height: 140,
        channels: 3,
        background: "#c24712",
      },
    })
      .webp()
      .toBuffer();
    const result = await checkMerchantImage(image, {
      fetch: async (_url, init) => {
        assert.equal(init?.method, "GET");
        assert.equal(init?.credentials, "omit");
        return new Response(new Uint8Array(data), {
          headers: { "content-type": "image/webp" },
        });
      },
    });
    assert.equal(result.ok, true);
    assert.equal(result.width, 120);
    assert.equal(result.height, 140);
  });

  it("detects missing files, HTML responses, wrong MIME types and corrupt images", async () => {
    const missing = await checkMerchantImage(image, {
      fetch: async () => new Response("missing", { status: 404 }),
    });
    assert.deepEqual(missing.errors, ["http_404"]);

    const html = await checkMerchantImage(image, {
      fetch: async () =>
        new Response("<html>Not found</html>", {
          headers: { "content-type": "text/html" },
        }),
    });
    assert.equal(html.ok, false);
    assert.ok(html.errors.includes("invalid_image_data"));

    const data = await sharp({
      create: {
        width: 120,
        height: 120,
        channels: 3,
        background: "#ffffff",
      },
    })
      .jpeg()
      .toBuffer();
    const mismatch = await checkMerchantImage(image, {
      fetch: async () =>
        new Response(new Uint8Array(data), {
          headers: { "content-type": "image/webp" },
        }),
    });
    assert.ok(mismatch.errors.includes("mime_mismatch"));
  });

  it("follows public redirects and blocks redirects to private hosts", async () => {
    let calls = 0;
    const result = await checkMerchantImage(image, {
      fetch: async () => {
        calls++;
        return new Response(null, {
          status: 302,
          headers: { location: "https://localhost/private.jpg" },
        });
      },
    });
    assert.equal(calls, 1);
    assert.equal(result.ok, false);
    assert.equal(result.redirects.length, 1);
    assert.deepEqual(result.errors, ["non_public_host"]);
  });

  it("retries temporary server errors", async () => {
    let calls = 0;
    const result = await checkMerchantImage(image, {
      retryDelayMs: 0,
      fetch: async () => {
        calls++;
        return new Response("", { status: calls === 1 ? 503 : 404 });
      },
    });
    assert.equal(calls, 2);
    assert.deepEqual(result.errors, ["http_404"]);
  });
});

describe("product structured data consistency", () => {
  for (const locale of locales) {
    it(`uses the same image and SKU on product and listing pages in ${locale}`, () => {
      const url = `https://sistersflowers.vn/${locale}/shop/bouquet-img-5621`;
      const base = {
        name: "Rose bouquet",
        description: "Rose bouquet",
        image,
        price: 500000,
        sku: "SF-5621",
      };
      const detail = productJsonLd({ ...base, locale, url });
      const listing = { ...base, slug: "bouquet-img-5621" };
      const home = homepageProductListJsonLd(locale, [listing])
        .itemListElement[0].item;
      const shop = shopCatalogJsonLd(locale, {
        name: "Shop",
        description: "Shop",
        url,
        products: [listing],
      }).mainEntity.itemListElement[0].item;
      for (const item of [detail, home, shop]) {
        assert.deepEqual(item.image, [image]);
        assert.equal(item.sku, "SF-5621");
      }
    });
  }
});

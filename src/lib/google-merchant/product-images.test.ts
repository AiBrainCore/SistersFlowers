import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { merchantFeedToTsv, merchantFeedToXml, type MerchantFeedResult } from "./feed";
import { merchantAdditionalImages } from "./product-images";

describe("merchantAdditionalImages", () => {
  it("does not treat the JPEG fallback of the same photo as another view", () => {
    assert.deepEqual(
      merchantAdditionalImages({
        slug: "bouquet-img-0019",
        productType: "bouquet",
        image:
          "https://vztzjqodazcolxfcljsf.supabase.co/storage/v1/object/public/catalog/bouquet/bouquet-img-0019/main.webp",
        imageFallback:
          "https://vztzjqodazcolxfcljsf.supabase.co/storage/v1/object/public/catalog/bouquet/bouquet-img-0019/main.jpg",
      }),
      [],
    );
  });

  it("keeps the real Christmas tree frames and drops the matching JPEG copy", () => {
    assert.deepEqual(
      merchantAdditionalImages({
        slug: "decorated-christmas-tree",
        productType: "christmas-tree",
        image: "https://sistersflowers.vn/catalog/christmas-trees/01.webp",
        imageFallback: "https://sistersflowers.vn/catalog/christmas-trees/01.jpg",
      }),
      [
        "https://sistersflowers.vn/catalog/christmas-trees/02.webp",
        "https://sistersflowers.vn/catalog/christmas-trees/03.webp",
        "https://sistersflowers.vn/catalog/christmas-trees/04.webp",
      ],
    );
  });
});

describe("merchant feed additional images", () => {
  it("emits each extra frame and omits the field when there is no extra view", () => {
    const base: MerchantFeedResult = {
      items: [
        {
          id: "SF-XMAS-TREE-sm",
          itemGroupId: "SF-XMAS-TREE",
          title: "Christmas tree",
          description: "Decorated tree",
          link: "https://sistersflowers.vn/vi/shop/decorated-christmas-tree?city=dalat",
          linkTemplate:
            "https://sistersflowers.vn/vi/shop/decorated-christmas-tree?store_code={store_code}",
          imageLink: "https://sistersflowers.vn/catalog/christmas-trees/01.webp",
          additionalImageLinks: [
            "https://sistersflowers.vn/catalog/christmas-trees/02.webp",
            "https://sistersflowers.vn/catalog/christmas-trees/03.webp",
          ],
          priceVnd: 450000,
          availability: "in_stock",
          condition: "new",
          brand: "Sisters Flowers",
          productType: "Christmas tree",
          googleProductCategory: "Fresh Cut Flowers",
          identifierExists: false,
        },
        {
          id: "SF-0019-sm",
          itemGroupId: "SF-0019",
          title: "Bouquet",
          description: "Handmade bouquet",
          link: "https://sistersflowers.vn/vi/shop/bouquet-img-0019?city=dalat",
          linkTemplate:
            "https://sistersflowers.vn/vi/shop/bouquet-img-0019?store_code={store_code}",
          imageLink:
            "https://vztzjqodazcolxfcljsf.supabase.co/storage/v1/object/public/catalog/bouquet/bouquet-img-0019/main.webp",
          priceVnd: 450000,
          availability: "in_stock",
          condition: "new",
          brand: "Sisters Flowers",
          productType: "Bouquet",
          googleProductCategory: "Fresh Cut Flowers",
          identifierExists: false,
        },
      ],
      issues: [],
      meta: {
        locale: "vi",
        citySlug: "dalat",
        brand: "Sisters Flowers",
        googleProductCategory: "Fresh Cut Flowers",
        shippingFlatVnd: null,
        productCount: 2,
        itemCount: 2,
      },
    };
    const xml = merchantFeedToXml(base);
    assert.equal(
      [...xml.matchAll(/<g:additional_image_link>/g)].length,
      2,
    );
    assert.match(xml, /christmas-trees\/02\.webp/);
    assert.doesNotMatch(xml, /main\.jpg/);
    const tsv = merchantFeedToTsv(base);
    assert.match(
      tsv,
      /christmas-trees\/02\.webp,https:\/\/sistersflowers\.vn\/catalog\/christmas-trees\/03\.webp/,
    );
  });
});

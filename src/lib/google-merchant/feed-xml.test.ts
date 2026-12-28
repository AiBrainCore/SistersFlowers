import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  merchantFeedToTsv,
  merchantFeedToXml,
  type MerchantFeedResult,
} from "./feed";

const sample: MerchantFeedResult = {
  items: [
    {
      id: "SF-0018",
      itemGroupId: "SF-0018",
      title: "Rose bouquet",
      description: "Handmade roses",
      link: "https://sistersflowers.vn/vi/shop/hong-tron?city=dalat",
      linkTemplate:
        "https://sistersflowers.vn/vi/shop/hong-tron?store_code={store_code}",
      imageLink: "https://sistersflowers.vn/x.jpg",
      priceVnd: 450000,
      availability: "in_stock",
      condition: "new",
      brand: "Sisters Flowers",
      productType: "Bouquet",
      googleProductCategory: "Fresh Cut Flowers",
      color: "Pink/White",
      productDetails: [{ section: "Product", name: "Flowers", value: "roses, lilies" }],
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
    productCount: 1,
    itemCount: 1,
  },
};

describe("merchant feed store links", () => {
  it("keeps the city link and adds a store-specific link template", () => {
    const xml = merchantFeedToXml(sample);
    assert.match(
      xml,
      /<g:link>https:\/\/sistersflowers\.vn\/vi\/shop\/hong-tron\?city=dalat<\/g:link>/,
    );
    assert.match(
      xml,
      /<g:link_template>https:\/\/sistersflowers\.vn\/vi\/shop\/hong-tron\?store_code=\{store_code\}<\/g:link_template>/,
    );
    const tsv = merchantFeedToTsv(sample);
    assert.match(tsv.split("\n")[0] ?? "", /\tlink_template\t/);
    assert.match(tsv, /store_code=\{store_code\}/);
    assert.match(xml, /<g:color>Pink\/White<\/g:color>/);
    assert.match(xml, /<g:section_name>Product<\/g:section_name>/);
    assert.match(xml, /<g:attribute_name>Flowers<\/g:attribute_name>/);
    assert.match(xml, /<g:attribute_value>roses, lilies<\/g:attribute_value>/);
    assert.match(
      tsv.split("\n")[0] ?? "",
      /product_detail\(section_name:attribute_name:attribute_value\)/,
    );
    assert.match(tsv, /Pink\/White/);
    assert.match(tsv, /Product:Flowers:"roses, lilies"/);
  });
});

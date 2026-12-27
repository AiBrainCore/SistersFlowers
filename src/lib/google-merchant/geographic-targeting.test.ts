import "./test-async-storage";
import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { prisma } from "@/lib/db";
import { locales, localeHtmlLang } from "@/i18n/config";
import { LEGAL_SELLER } from "@/lib/legal-seller";
import {
  buildPageMetadata,
  contactPageJsonLd,
  homepageProductListJsonLd,
  organizationJsonLd,
  productJsonLd,
  shopCatalogJsonLd,
} from "@/lib/seo";
import {
  merchantFeedToTsv,
  merchantFeedToXml,
  type MerchantFeedResult,
} from "./feed";
import {
  localInventoryToTsv,
  localInventoryToXml,
  MERCHANT_LOCAL_STORES,
} from "./local-inventory";
import { citySlugForStoreCode } from "@/lib/local-stores";

function assertVietnamData(value: unknown) {
  if (Array.isArray(value)) {
    value.forEach(assertVietnamData);
    return;
  }
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    if (["addressCountry", "applicableCountry"].includes(key)) {
      assert.equal(child, "VN", key);
    }
    if (["priceCurrency", "currency"].includes(key)) {
      assert.equal(child, "VND", key);
    }
    if (key === "eligibleRegion") {
      const regions = Array.isArray(child) ? child : [child];
      for (const region of regions) {
        if (typeof region === "string") assert.equal(region, "VN");
        else assert.equal((region as { addressCountry?: string }).addressCountry, "VN");
      }
    }
    assertVietnamData(child);
  }
}

describe("Vietnam-only Merchant geographic targeting", () => {
  after(async () => {
    await prisma.$disconnect();
  });

  it("keeps all five languages independent of the sales country", () => {
    assert.deepEqual([...locales], ["vi", "en", "ru", "ko", "zh"]);
    assert.equal(LEGAL_SELLER.legalNameVi, "CÔNG TY TNHH SISTERS FLOWERS");
    assert.deepEqual(
      MERCHANT_LOCAL_STORES.map((s) => [s.storeCode, s.citySlug]),
      [
        ["SF-DALAT", "dalat"],
        ["SF-DANANG", "danang"],
      ],
    );

    for (const locale of locales) {
      const path = "/shop/rose-bouquet";
      const url = `https://sistersflowers.vn/${locale}${path}`;
      const metadata = buildPageMetadata({
        locale,
        title: "Rose bouquet",
        description: "Flowers",
        pathWithoutLocale: path,
      });
      assert.equal(metadata.alternates?.canonical, url);
      assert.deepEqual(metadata.alternates?.languages, {
        vi: `https://sistersflowers.vn/vi${path}`,
        en: `https://sistersflowers.vn/en${path}`,
        ru: `https://sistersflowers.vn/ru${path}`,
        ko: `https://sistersflowers.vn/ko${path}`,
        "zh-CN": `https://sistersflowers.vn/zh${path}`,
        "x-default": `https://sistersflowers.vn/vi${path}`,
      });

      const input = {
        locale,
        name: "Rose bouquet",
        description: "Flowers",
        image: "https://sistersflowers.vn/flower.webp",
        price: 450000,
        url,
        sku: "SF-1",
      };
      const product = productJsonLd(input);
      assert.equal(product.inLanguage, localeHtmlLang[locale]);
      assert.equal(product.sku, "SF-1");
      assert.equal(product.offers.price, 450000);

      const offers = [
        product.offers,
        ...MERCHANT_LOCAL_STORES.map(
          (store) =>
            productJsonLd({
              ...input,
              store: { name: store.nameEn, address: "Studio address" },
            }).offers,
        ),
      ];
      for (const offer of offers) {
        assert.equal(offer.priceCurrency, "VND");
        assert.equal(offer.shippingDetails.shippingDestination.addressCountry, "VN");
        assert.equal(offer.shippingDetails.shippingRate.currency, "VND");
        assert.equal(offer.hasMerchantReturnPolicy.applicableCountry, "VN");
      }

      const listed = { ...input, slug: "rose-bouquet" };
      const home = homepageProductListJsonLd(locale, [listed]);
      const catalog = shopCatalogJsonLd(locale, {
        name: "Shop",
        description: "Flowers",
        url: `https://sistersflowers.vn/${locale}/shop`,
        products: [listed],
      });
      for (const item of [
        home.itemListElement[0]!.item,
        catalog.mainEntity.itemListElement[0]!.item,
      ]) {
        assert.equal(item.offers.priceCurrency, "VND");
        assert.equal(item.offers.shippingDetails.shippingDestination.addressCountry, "VN");
      }
      const organization = organizationJsonLd(locale);
      const org = organization["@graph"].find((n) => n["@type"] === "Organization");
      assert.ok(org && "legalName" in org);
      assert.equal(org.legalName, "CÔNG TY TNHH SISTERS FLOWERS");
      assertVietnamData([
        product,
        offers,
        home,
        catalog,
        organization,
        contactPageJsonLd(locale, { name: "Contact", description: "Contact" }),
      ]);
    }
  });

  it("keeps feed identifiers, VND prices, and store codes consistent across languages", () => {
    for (const store of MERCHANT_LOCAL_STORES) {
      assert.equal(citySlugForStoreCode(store.storeCode), store.citySlug);
      for (const locale of locales) {
        const feed: MerchantFeedResult = {
          items: [
            {
              id: "SF-0018-sm",
              itemGroupId: "SF-0018",
              title: "Rose bouquet",
              description: "Flowers",
              link: `https://sistersflowers.vn/${locale}/shop/rose-bouquet?city=${store.citySlug}`,
              linkTemplate: `https://sistersflowers.vn/${locale}/shop/rose-bouquet?store_code={store_code}`,
              imageLink: "https://sistersflowers.vn/flower.webp",
              priceVnd: 450000,
              salePriceVnd: 400000,
              availability: "in_stock",
              condition: "new",
              brand: "Sisters Flowers",
              productType: "Bouquet",
              googleProductCategory: "Fresh Cut Flowers",
              identifierExists: false,
              customLabel0: store.citySlug,
            },
          ],
          issues: [],
          meta: {
            locale,
            citySlug: store.citySlug,
            brand: "Sisters Flowers",
            googleProductCategory: "Fresh Cut Flowers",
            shippingFlatVnd: 30000,
            productCount: 1,
            itemCount: 1,
          },
        };
        const xml = merchantFeedToXml(feed);
        const tsv = merchantFeedToTsv(feed);
        assert.match(xml, /<g:id>SF-0018-sm<\/g:id>/);
        assert.match(xml, /<g:price>450000 VND<\/g:price>/);
        assert.match(xml, /<g:sale_price>400000 VND<\/g:sale_price>/);
        assert.deepEqual(
          [...xml.matchAll(/<g:country>([^<]*)<\/g:country>/g)].map((m) => m[1]),
          ["VN"],
        );
        const [header, row] = tsv.trim().split("\n").map((line) => line.split("\t"));
        const values = Object.fromEntries(header!.map((key, i) => [key, row![i]]));
        assert.equal(values.id, "SF-0018-sm");
        assert.equal(values.price, "450000 VND");
        assert.equal(values["shipping(country:service:price)"], "VN:Standard:30000 VND");

        const local = {
          rows: [
            {
              storeCode: store.storeCode,
              id: "SF-0018-sm",
              availability: "in_stock" as const,
              priceVnd: 450000,
              pickupMethod: "buy" as const,
              pickupSla: "same day" as const,
            },
          ],
          meta: { storeCount: 1, rowCount: 1, stores: [] },
        };
        for (const output of [localInventoryToXml(local), localInventoryToTsv(local)]) {
          assert.ok(output.includes(store.storeCode));
          assert.ok(output.includes("SF-0018-sm"));
          assert.ok(output.includes("450000 VND"));
          assert.doesNotMatch(output, /quantity/);
        }
        assert.doesNotMatch(xml + tsv, /excluded_destination|\b(?:KRW|RUB|UAH|USD)\b/);
      }
    }
  });
});

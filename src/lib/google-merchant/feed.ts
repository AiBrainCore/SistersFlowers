import { prisma } from "@/lib/db";
import { BRAND } from "@/lib/brand";
import { CHECKOUT_TEST_PRODUCT_SKU } from "@/lib/checkout-test-product";
import { PUBLIC_SITE_ORIGIN, siteUrl } from "@/lib/seo";
import {
  productUsesSizeLadder,
  sizeLabel,
  type ProductSizeId,
} from "@/lib/product-sizes";
import type { Locale } from "@/i18n/config";
import {
  listActivePromotions,
  pickPromotion,
  promoteNetworkPrice,
} from "@/lib/promotions";
import {
  buildMerchantDescription,
  merchantProductDetails,
  merchantProductType,
  type MerchantProductDetail,
} from "@/lib/google-merchant/description";
import {
  merchantColor,
  resolveProductFacts,
} from "@/lib/google-merchant/product-facts";
import { parseMerchantLocale } from "@/lib/google-merchant/locale";
import { merchantImageUrlIssue } from "./image-url";

export type MerchantFeedOptions = {
  locale?: Locale;
  citySlug?: string;
};

export type MerchantFeedItem = {
  id: string;
  itemGroupId: string;
  title: string;
  description: string;
  link: string;
  /** Store-specific landing page. Google replaces `{store_code}`. */
  linkTemplate: string;
  imageLink: string;
  additionalImageLink?: string;
  /** Network / was price. */
  priceVnd: number;
  /** Active Promotion sell price when discounted. */
  salePriceVnd?: number;
  salePriceEffectiveDate?: string;
  availability: "in_stock" | "out_of_stock";
  condition: "new";
  brand: string;
  productType: string;
  googleProductCategory: string;
  size?: string;
  color?: string;
  productDetails?: MerchantProductDetail[];
  customLabel0?: string;
  identifierExists: false;
};

export type MerchantFeedIssue = {
  sku: string;
  slug: string;
  reason: string;
};

export type MerchantFeedResult = {
  items: MerchantFeedItem[];
  issues: MerchantFeedIssue[];
  meta: {
    locale: Locale;
    citySlug: string;
    brand: string;
    googleProductCategory: string;
    shippingFlatVnd: number | null;
    productCount: number;
    itemCount: number;
    cityOpen?: boolean;
  };
};

const DEFAULT_CATEGORY =
  "Arts & Entertainment > Party & Celebration > Gift Giving > Fresh Cut Flowers";

function xmlEscape(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function plainText(value: string, max = 5000) {
  return value
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function tsvDetailPart(value: string) {
  const clean = value.replace(/[\t\r\n]+/g, " ").trim();
  if (/[:,]/.test(clean) || clean.includes('"')) {
    return `"${clean.replace(/"/g, '""')}"`;
  }
  return clean;
}

function absoluteImageUrl(image: string) {
  const raw = image.trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  return siteUrl(raw.startsWith("/") ? raw : `/${raw}`);
}

export async function getGoogleMerchantSettings() {
  return prisma.googleMerchantSetting.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      enabled: true,
      defaultLocale: "vi",
      defaultCitySlug: "danang",
      brand: BRAND.name,
      googleProductCategory: DEFAULT_CATEGORY,
    },
    update: {},
  });
}

export async function buildGoogleMerchantFeed(
  opts: MerchantFeedOptions = {},
): Promise<MerchantFeedResult> {
  const settings = await getGoogleMerchantSettings();
  const locale: Locale =
    opts.locale || parseMerchantLocale(settings.defaultLocale);
  const citySlug = (opts.citySlug || settings.defaultCitySlug || "danang").trim();

  const city = await prisma.city.findUnique({ where: { slug: citySlug } });
  const [products, promos] = await Promise.all([
    prisma.product.findMany({
      where: {
        published: true,
        googleShopping: true,
      },
      include: {
        cityStock: {
          where: city ? { cityId: city.id } : undefined,
          include: { city: { select: { slug: true } } },
        },
        categories: {
          select: {
            categoryId: true,
            category: { select: { slug: true } },
          },
        },
        attributes: {
          select: {
            confidence: true,
            attribute: { select: { kind: true, slug: true } },
          },
        },
        analysis: {
          select: {
            mainFlowers: true,
            secondaryFlowers: true,
            occasions: true,
            colors: true,
            wrapping: true,
            arrangementType: true,
            confidence: true,
            rawJson: true,
          },
        },
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    }),
    listActivePromotions(),
  ]);

  const items: MerchantFeedItem[] = [];
  const seenIds = new Set<string>();
  const issues: MerchantFeedIssue[] = [];
  const brand = settings.brand || BRAND.name;
  const googleProductCategory =
    settings.googleProductCategory || DEFAULT_CATEGORY;

  if (!settings.enabled) {
    return {
      items: [],
      issues: [
        {
          sku: "-",
          slug: "-",
          reason: "feed_disabled_in_admin",
        },
      ],
      meta: {
        locale,
        citySlug,
        brand,
        googleProductCategory,
        shippingFlatVnd: settings.shippingFlatVnd,
        productCount: 0,
        itemCount: 0,
      },
    };
  }

  for (const product of products) {
    if (product.sku === CHECKOUT_TEST_PRODUCT_SKU) {
      issues.push({
        sku: product.sku,
        slug: product.slug,
        reason: "checkout_test_sku_excluded",
      });
      continue;
    }

    const blocked = product.cityStock.some((s) => !s.available);
    if (city && blocked) {
      issues.push({
        sku: product.sku,
        slug: product.slug,
        reason: `unavailable_in_${citySlug}`,
      });
      continue;
    }

    const imageLink = absoluteImageUrl(product.image);
    if (!imageLink || !/^https:\/\//i.test(imageLink)) {
      issues.push({
        sku: product.sku,
        slug: product.slug,
        reason: "missing_https_image",
      });
      continue;
    }

    if (merchantImageUrlIssue(imageLink)) {
      issues.push({
        sku: product.sku,
        slug: product.slug,
        reason: "invalid_image_url",
      });
    }

    const name = (
      locale === "vi"
        ? product.nameVi
        : locale === "en"
          ? product.nameEn
          : locale === "ru"
            ? product.nameRu
            : locale === "ko"
              ? product.nameKo
              : product.nameZh
    )?.trim() || "";
    const facts = resolveProductFacts({
      sku: product.sku,
      slug: product.slug,
      productType: product.productType,
      nameEn: product.nameEn,
      nameVi: product.nameVi,
      contentSource: product.contentSource,
      contentLocked: product.contentLocked,
      categories: product.categories.map((row) => row.category.slug),
      attributes: product.attributes.map((row) => ({
        kind: row.attribute.kind,
        slug: row.attribute.slug,
        confidence: row.confidence,
      })),
      analysis: product.analysis
        ? {
            ...product.analysis,
            dominantColor:
              product.analysis.rawJson &&
              typeof product.analysis.rawJson === "object" &&
              !Array.isArray(product.analysis.rawJson) &&
              typeof (product.analysis.rawJson as { dominantColor?: unknown }).dominantColor === "string"
                ? (product.analysis.rawJson as { dominantColor: string }).dominantColor
                : null,
          }
        : null,
    });
    for (const reason of facts.issues) {
      issues.push({ sku: product.sku, slug: product.slug, reason });
    }
    if (product.aiStatus === "error" || product.aiError) {
      issues.push({
        sku: product.sku,
        slug: product.slug,
        reason: "generation_error",
      });
    }
    if (!name) {
      issues.push({
        sku: product.sku,
        slug: product.slug,
        reason: `missing_translation_${locale}`,
      });
      continue;
    }

    const link = `${PUBLIC_SITE_ORIGIN}/${locale}/shop/${product.slug}?city=${encodeURIComponent(citySlug)}`;
    const linkTemplate = `${PUBLIC_SITE_ORIGIN}/${locale}/shop/${product.slug}?store_code={store_code}`;
    const productTypeLabel = merchantProductType(facts.productType, locale);
    const color = merchantColor(facts.colors, locale);
    const productDetails = merchantProductDetails(facts, locale);
    const googleCategory =
      facts.proposedGoogleProductCategory &&
      (facts.productType === "christmas-tree" || facts.succulent)
        ? facts.proposedGoogleProductCategory
        : googleProductCategory;
    let additionalImageLink = product.imageFallback
      ? absoluteImageUrl(product.imageFallback)
      : undefined;
    if (additionalImageLink && merchantImageUrlIssue(additionalImageLink)) {
      issues.push({
        sku: product.sku,
        slug: product.slug,
        reason: "invalid_additional_image_url",
      });
      additionalImageLink = undefined;
    }

    const promo = pickPromotion(promos, {
      productId: product.id,
      categoryIds: product.categories.map((c) => c.categoryId),
      cityId: city?.id ?? null,
    });

    const pushItem = (input: {
      id: string;
      title: string;
      priceVnd: number;
      size?: ProductSizeId;
    }) => {
      if (!input.priceVnd || input.priceVnd <= 0) {
        issues.push({
          sku: product.sku,
          slug: product.slug,
          reason: `invalid_price_${input.id}`,
        });
        return;
      }
      const idKey = input.id.toLowerCase();
      if (seenIds.has(idKey)) {
        issues.push({
          sku: product.sku,
          slug: product.slug,
          reason: `duplicate_id_${input.id}`,
        });
        return;
      }
      seenIds.add(idKey);
      const network = Math.round(input.priceVnd);
      const promoted = promoteNetworkPrice(network, promo);
      const onSale = promoted.compareAt != null && promoted.price < network;
      const description = plainText(
        buildMerchantDescription({
          locale,
          facts,
          size: input.size,
        }),
        5000,
      );
      if (!description) {
        issues.push({
          sku: product.sku,
          slug: product.slug,
          reason: `empty_description_${input.id}`,
        });
        return;
      }
      items.push({
        id: input.id,
        itemGroupId: product.sku,
        title: plainText(input.title, 150),
        description,
        link,
        linkTemplate,
        imageLink,
        additionalImageLink:
          additionalImageLink && additionalImageLink !== imageLink
            ? additionalImageLink
            : undefined,
        priceVnd: network,
        salePriceVnd: onSale ? promoted.price : undefined,
        ...(onSale && promo
          ? {
              salePriceEffectiveDate: `${promo.startsAt.toISOString().replace(/\.\d{3}Z$/, "Z")} / ${promo.endsAt.toISOString().replace(/\.\d{3}Z$/, "Z")}`,
            }
          : {}),
        availability: "in_stock",
        condition: "new",
        brand,
        productType: productTypeLabel,
        googleProductCategory: googleCategory,
        size: input.size ? sizeLabel(input.size, locale) : undefined,
        color: color || undefined,
        productDetails: productDetails.length ? productDetails : undefined,
        customLabel0: citySlug,
        identifierExists: false,
      });
    };

    // ONE PRICE network + optional Promotion sale_price for feed city.
    if (productUsesSizeLadder(product.productType)) {
      const sizes: { id: ProductSizeId; price: number | null | undefined }[] = [
        { id: "sm", price: product.priceSm },
        { id: "md", price: product.priceMd },
        { id: "lg", price: product.priceLg },
      ];
      const offered = sizes.filter(
        (s) => s.price != null && Number(s.price) > 0,
      );
      if (!offered.length) {
        pushItem({
          id: product.sku,
          title: name,
          priceVnd: product.price,
        });
      } else {
        for (const size of offered) {
          const label = sizeLabel(size.id, locale);
          pushItem({
            id: `${product.sku}-${size.id}`,
            title: `${name} - ${label}`,
            priceVnd: Number(size.price),
            size: size.id,
          });
        }
      }
    } else {
      pushItem({
        id: product.sku,
        title: name,
        priceVnd: product.price,
      });
    }
  }

  return {
    items,
    issues,
    meta: {
      locale,
      citySlug,
      brand,
      googleProductCategory,
      shippingFlatVnd: settings.shippingFlatVnd,
      productCount: products.length,
      itemCount: items.length,
      cityOpen: city?.status === "open",
    },
  };
}

export function merchantFeedToXml(
  result: MerchantFeedResult,
  opts?: { title?: string },
) {
  const { items, meta } = result;
  const channelTitle =
    opts?.title || `${meta.brand} Google Merchant feed (${meta.citySlug})`;
  const lines: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">`,
    `<channel>`,
    `<title>${xmlEscape(channelTitle)}</title>`,
    `<link>${xmlEscape(PUBLIC_SITE_ORIGIN)}</link>`,
    `<description>${xmlEscape(
      `Product feed for Google Merchant Center — ${meta.locale}/${meta.citySlug}`,
    )}</description>`,
  ];

  for (const item of items) {
    lines.push(`<item>`);
    lines.push(`<g:id>${xmlEscape(item.id)}</g:id>`);
    lines.push(`<g:item_group_id>${xmlEscape(item.itemGroupId)}</g:item_group_id>`);
    lines.push(`<g:title>${xmlEscape(item.title)}</g:title>`);
    lines.push(
      `<g:description>${xmlEscape(item.description)}</g:description>`,
    );
    lines.push(`<g:link>${xmlEscape(item.link)}</g:link>`);
    lines.push(
      `<g:link_template>${xmlEscape(item.linkTemplate)}</g:link_template>`,
    );
    lines.push(`<g:image_link>${xmlEscape(item.imageLink)}</g:image_link>`);
    if (item.additionalImageLink) {
      lines.push(
        `<g:additional_image_link>${xmlEscape(item.additionalImageLink)}</g:additional_image_link>`,
      );
    }
    lines.push(
      `<g:availability>${item.availability}</g:availability>`,
    );
    lines.push(`<g:condition>${item.condition}</g:condition>`);
    lines.push(`<g:price>${item.priceVnd} VND</g:price>`);
    if (item.salePriceVnd != null && item.salePriceVnd < item.priceVnd) {
      lines.push(`<g:sale_price>${item.salePriceVnd} VND</g:sale_price>`);
      if (item.salePriceEffectiveDate) {
        lines.push(
          `<g:sale_price_effective_date>${xmlEscape(item.salePriceEffectiveDate)}</g:sale_price_effective_date>`,
        );
      }
    }
    lines.push(`<g:brand>${xmlEscape(item.brand)}</g:brand>`);
    lines.push(
      `<g:identifier_exists>no</g:identifier_exists>`,
    );
    lines.push(
      `<g:google_product_category>${xmlEscape(item.googleProductCategory)}</g:google_product_category>`,
    );
    lines.push(
      `<g:product_type>${xmlEscape(item.productType)}</g:product_type>`,
    );
    if (item.size) {
      lines.push(`<g:size>${xmlEscape(item.size)}</g:size>`);
    }
    if (item.color) {
      lines.push(`<g:color>${xmlEscape(item.color)}</g:color>`);
    }
    for (const detail of item.productDetails || []) {
      lines.push(`<g:product_detail>`);
      lines.push(`<g:section_name>${xmlEscape(detail.section)}</g:section_name>`);
      lines.push(`<g:attribute_name>${xmlEscape(detail.name)}</g:attribute_name>`);
      lines.push(`<g:attribute_value>${xmlEscape(detail.value)}</g:attribute_value>`);
      lines.push(`</g:product_detail>`);
    }
    if (item.customLabel0) {
      lines.push(
        `<g:custom_label_0>${xmlEscape(item.customLabel0)}</g:custom_label_0>`,
      );
    }
    // Do not emit excluded_destination here. Referencing Free_local_listings /
    // Local_inventory_ads while those destinations are off in Merchant Center
    // triggers “Invalid destination [excluded_destination]”. Control
    // destinations in GMC (or via a local inventory feed) instead.
    if (meta.shippingFlatVnd != null && meta.shippingFlatVnd >= 0) {
      lines.push(`<g:shipping>`);
      lines.push(`<g:country>VN</g:country>`);
      lines.push(`<g:service>Standard</g:service>`);
      lines.push(`<g:price>${meta.shippingFlatVnd} VND</g:price>`);
      lines.push(`</g:shipping>`);
    }
    lines.push(`</item>`);
  }

  lines.push(`</channel>`);
  lines.push(`</rss>`);
  return `${lines.join("\n")}\n`;
}

export function merchantFeedToTsv(result: MerchantFeedResult) {
  const header = [
    "id",
    "item_group_id",
    "title",
    "description",
    "link",
    "link_template",
    "image_link",
    "additional_image_link",
    "availability",
    "condition",
    "price",
    "brand",
    "identifier_exists",
    "google_product_category",
    "product_type",
    "size",
    "color",
    "product_detail(section_name:attribute_name:attribute_value)",
    "custom_label_0",
    "sale_price",
    "sale_price_effective_date",
    "shipping(country:service:price)",
  ];
  const rows = [header.join("\t")];
  const shipping =
    result.meta.shippingFlatVnd != null && result.meta.shippingFlatVnd >= 0
      ? `VN:Standard:${result.meta.shippingFlatVnd} VND`
      : "";
  for (const item of result.items) {
    rows.push(
      [
        item.id,
        item.itemGroupId,
        item.title.replace(/\t|\n/g, " "),
        item.description.replace(/\t|\n/g, " "),
        item.link,
        item.linkTemplate,
        item.imageLink,
        item.additionalImageLink || "",
        item.availability,
        item.condition,
        `${item.priceVnd} VND`,
        item.brand,
        "no",
        item.googleProductCategory,
        item.productType,
        item.size || "",
        item.color || "",
        (item.productDetails || [])
          .map((detail) =>
            [detail.section, detail.name, detail.value].map(tsvDetailPart).join(":"),
          )
          .join(","),
        item.customLabel0 || "",
        item.salePriceVnd != null && item.salePriceVnd < item.priceVnd
          ? `${item.salePriceVnd} VND`
          : "",
        item.salePriceVnd != null && item.salePriceVnd < item.priceVnd
          ? item.salePriceEffectiveDate || ""
          : "",
        shipping,
      ]
        .map((value) => value.replace(/[\t\r\n]+/g, " "))
        .join("\t"),
    );
  }
  return `${rows.join("\n")}\n`;
}

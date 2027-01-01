import { prisma } from "@/lib/db";
import { PUBLIC_SITE_ORIGIN } from "@/lib/seo";
import { buildCombinedMerchantFeed } from "./combined-feed";

export type ProductReviewFeedItem = {
  id: string;
  stars: number;
  body: string;
  displayName: string | null;
  locale: string;
  createdAt: Date;
  productName: string;
  productUrl: string;
  reviewUrl: string;
  sku: string;
  offerIds?: string[];
  brand?: string;
};

function xmlEscape(value: string) {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function productName(
  product: {
    nameVi: string;
    nameEn: string;
    nameRu?: string;
    nameKo?: string;
    nameZh?: string;
  },
  locale: string,
) {
  if (locale === "ru")
    return product.nameRu || product.nameEn || product.nameVi;
  if (locale === "ko")
    return product.nameKo || product.nameEn || product.nameVi;
  if (locale === "zh")
    return product.nameZh || product.nameEn || product.nameVi;
  if (locale === "en") return product.nameEn || product.nameVi;
  return product.nameVi || product.nameEn;
}

function validFeedReview(row: { stars: number; body: string }) {
  return Number.isInteger(row.stars) &&
    row.stars >= 1 &&
    row.stars <= 5 &&
    row.body.trim().length > 0;
}

/** Admin badge count: never build two complete Merchant feeds just for a number. */
export async function countApprovedReviewsForFeed(): Promise<number> {
  const rows = await prisma.productReview.findMany({
    where: { status: "approved", product: { published: true } },
    select: { stars: true, body: true },
  });
  return rows.filter(validFeedReview).length;
}

export async function listApprovedReviewsForFeed(): Promise<
  ProductReviewFeedItem[]
> {
  const rows = await prisma.productReview.findMany({
    where: {
      status: "approved",
      product: { published: true },
    },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      stars: true,
      body: true,
      displayName: true,
      locale: true,
      createdAt: true,
      product: {
        select: {
          slug: true,
          sku: true,
          nameVi: true,
          nameEn: true,
          nameRu: true,
          nameKo: true,
          nameZh: true,
        },
      },
    },
  });
  const validRows = rows.filter(validFeedReview);
  if (!validRows.length) return [];
  const [merchant, settings] = await Promise.all([
    buildCombinedMerchantFeed({ locale: "vi" }),
    prisma.googleMerchantSetting.findUnique({
      where: { id: "default" },
      select: { brand: true },
    }),
  ]);
  const offers = new Map<string, string[]>();
  for (const item of merchant.items) {
    const ids = offers.get(item.itemGroupId) ?? [];
    ids.push(item.id);
    offers.set(item.itemGroupId, ids);
  }
  return validRows.map((row) => {
    const locale = ["vi", "en", "ru", "ko", "zh"].includes(row.locale)
      ? row.locale
      : "vi";
    const productUrl = `${PUBLIC_SITE_ORIGIN}/${locale}/shop/${row.product.slug}`;
    return {
      id: row.id,
      stars: row.stars,
      body: row.body,
      displayName: row.displayName,
      locale,
      createdAt: row.createdAt,
      productName: productName(row.product, locale),
      productUrl,
      reviewUrl: `${productUrl}#review-${row.id}`,
      sku: row.product.sku,
      offerIds: offers.get(row.product.sku) ?? [],
      brand: settings?.brand || merchant.meta.brand || "Sisters Flowers",
    };
  });
}

export function productReviewsToXml(reviews: ProductReviewFeedItem[]) {
  const lines = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<feed xmlns:vc="http://www.w3.org/2007/XMLSchema-versioning"`,
    ` xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"`,
    ` xsi:noNamespaceSchemaLocation="http://www.google.com/shopping/reviews/schema/product/2.5/product_reviews.xsd">`,
    `  <version>2.5</version>`,
    `  <publisher>`,
    `    <name>Sisters Flowers</name>`,
    `    <favicon>${PUBLIC_SITE_ORIGIN}/favicon.ico</favicon>`,
    `  </publisher>`,
    `  <reviews>`,
  ];
  for (const review of reviews) {
    const anonymous = !review.displayName;
    lines.push(`    <review>`);
    lines.push(`      <review_id>${xmlEscape(review.id)}</review_id>`);
    lines.push(`      <reviewer>`);
    lines.push(
      anonymous
        ? `        <name is_anonymous="true">Anonymous</name>`
        : `        <name>${xmlEscape(review.displayName || "")}</name>`,
    );
    lines.push(`      </reviewer>`);
    lines.push(
      `      <review_language>${xmlEscape(review.locale)}</review_language>`,
    );
    // The reviewer's country is not collected, so omit the optional field.
    lines.push(
      `      <review_timestamp>${review.createdAt.toISOString()}</review_timestamp>`,
    );
    lines.push(`      <content>${xmlEscape(review.body)}</content>`);
    lines.push(
      `      <review_url type="group">${xmlEscape(review.reviewUrl)}</review_url>`,
    );
    lines.push(`      <ratings>`);
    lines.push(`        <overall min="1" max="5">${review.stars}</overall>`);
    lines.push(`      </ratings>`);
    lines.push(`      <products>`);
    lines.push(`        <product>`);
    lines.push(`          <product_ids>`);
    lines.push(`            <skus><sku>${xmlEscape(review.sku)}</sku></skus>`);
    lines.push(
      `            <brands><brand>${xmlEscape(review.brand || "Sisters Flowers")}</brand></brands>`,
    );
    if (review.offerIds?.length) {
      lines.push(`            <offer_ids>`);
      for (const id of review.offerIds) {
        lines.push(`              <offer_id>${xmlEscape(id)}</offer_id>`);
      }
      lines.push(`            </offer_ids>`);
      lines.push(
        `            <item_group_ids><item_group_id>${xmlEscape(review.sku)}</item_group_id></item_group_ids>`,
      );
    }
    lines.push(`          </product_ids>`);
    lines.push(
      `          <product_name>${xmlEscape(review.productName)}</product_name>`,
    );
    lines.push(
      `          <product_url>${xmlEscape(review.productUrl)}</product_url>`,
    );
    lines.push(`        </product>`);
    lines.push(`      </products>`);
    lines.push(`      <is_spam>false</is_spam>`);
    lines.push(`      <collection_method>unsolicited</collection_method>`);
    lines.push(`    </review>`);
  }
  if (reviews.length) {
    lines.push(`  </reviews>`);
  } else {
    // Google's schema requires at least one review inside a reviews element.
    lines.pop();
  }
  lines.push(`</feed>`);
  return `${lines.join("\n")}\n`;
}

import { prisma } from "@/lib/db";
import { PUBLIC_SITE_ORIGIN } from "@/lib/seo";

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
};

function xmlEscape(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function productName(product: {
  nameVi: string;
  nameEn: string;
  nameRu?: string;
  nameKo?: string;
  nameZh?: string;
}, locale: string) {
  if (locale === "ru") return product.nameRu || product.nameEn || product.nameVi;
  if (locale === "ko") return product.nameKo || product.nameEn || product.nameVi;
  if (locale === "zh") return product.nameZh || product.nameEn || product.nameVi;
  if (locale === "en") return product.nameEn || product.nameVi;
  return product.nameVi || product.nameEn;
}

export async function listApprovedReviewsForFeed(): Promise<ProductReviewFeedItem[]> {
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
  return rows.map((row) => {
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
    lines.push(`      <review_language>${xmlEscape(review.locale)}</review_language>`);
    lines.push(`      <review_country>VN</review_country>`);
    lines.push(
      `      <review_timestamp>${review.createdAt.toISOString()}</review_timestamp>`,
    );
    lines.push(`      <content>${xmlEscape(review.body)}</content>`);
    lines.push(
      `      <review_url type="group">${xmlEscape(review.reviewUrl)}</review_url>`,
    );
    lines.push(`      <ratings>`);
    lines.push(
      `        <overall min="1" max="5">${review.stars}</overall>`,
    );
    lines.push(`      </ratings>`);
    lines.push(`      <products>`);
    lines.push(`        <product>`);
    lines.push(`          <product_ids>`);
    lines.push(`            <skus><sku>${xmlEscape(review.sku)}</sku></skus>`);
    lines.push(`            <brands><brand>Sisters Flowers</brand></brands>`);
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
  lines.push(`  </reviews>`);
  lines.push(`</feed>`);
  return `${lines.join("\n")}\n`;
}

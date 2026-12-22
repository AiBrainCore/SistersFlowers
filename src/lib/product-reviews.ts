import { prisma } from "@/lib/db";
import { rateProduct } from "@/lib/product-votes";

export const REVIEW_STATUSES = ["pending", "approved", "hidden"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const REVIEW_BODY_MIN = 12;
export const REVIEW_BODY_MAX = 800;
export const REVIEW_NAME_MAX = 40;

export type PublicProductReview = {
  id: string;
  stars: number;
  body: string;
  displayName: string | null;
  createdAt: string;
};

export function normalizeReviewBody(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

export function normalizeReviewName(value: string) {
  const name = value.replace(/\s+/g, " ").trim();
  return name ? name.slice(0, REVIEW_NAME_MAX) : null;
}

export function reviewBodyError(body: string) {
  const text = normalizeReviewBody(body);
  if (text.length < REVIEW_BODY_MIN) return "too_short";
  if (text.length > REVIEW_BODY_MAX) return "too_long";
  return null;
}

export async function listApprovedProductReviews(productId: string) {
  const rows = await prisma.productReview.findMany({
    where: { productId, status: "approved" },
    orderBy: { createdAt: "desc" },
    take: 30,
    select: {
      id: true,
      stars: true,
      body: true,
      displayName: true,
      createdAt: true,
    },
  });
  return rows.map((row) => ({
    id: row.id,
    stars: row.stars,
    body: row.body,
    displayName: row.displayName,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function submitProductReview(input: {
  productId: string;
  visitorKey: string;
  stars: number;
  body: string;
  displayName: string;
  locale: string;
}) {
  const stars = Math.round(input.stars);
  if (stars < 1 || stars > 5) throw new Error("bad_stars");
  const body = normalizeReviewBody(input.body);
  const bodyError = reviewBodyError(body);
  if (bodyError) throw new Error(bodyError);
  const displayName = normalizeReviewName(input.displayName);
  const locale = ["vi", "en", "ru", "ko", "zh"].includes(input.locale)
    ? input.locale
    : "vi";

  const existing = await prisma.productReview.findUnique({
    where: {
      productId_visitorKey: {
        productId: input.productId,
        visitorKey: input.visitorKey,
      },
    },
    select: { id: true, status: true },
  });
  if (existing?.status === "approved") throw new Error("already_approved");

  await prisma.productReview.upsert({
    where: {
      productId_visitorKey: {
        productId: input.productId,
        visitorKey: input.visitorKey,
      },
    },
    create: {
      productId: input.productId,
      visitorKey: input.visitorKey,
      stars,
      body,
      displayName,
      locale,
      status: "pending",
    },
    update: {
      stars,
      body,
      displayName,
      locale,
      status: "pending",
      moderatedAt: null,
    },
  });

  await rateProduct({
    productId: input.productId,
    visitorKey: input.visitorKey,
    stars,
  });
}

export async function moderateProductReview(input: {
  id: string;
  status: "approved" | "hidden";
}) {
  return prisma.productReview.update({
    where: { id: input.id },
    data: { status: input.status, moderatedAt: new Date() },
    select: { id: true, status: true, product: { select: { slug: true } } },
  });
}

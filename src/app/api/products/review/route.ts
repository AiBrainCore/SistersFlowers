import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { submitProductReview } from "@/lib/product-reviews";
import {
  newVisitorKey,
  readVisitorKey,
  VOTE_COOKIE,
} from "@/lib/product-votes";
import { SHOP_CATALOG_TAG } from "@/lib/shop-cache";

export const dynamic = "force-dynamic";

function reviewCookieOptions() {
  return {
    path: "/",
    maxAge: 60 * 60 * 24 * 400,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
  };
}

export async function POST(request: Request) {
  let body: {
    productId?: string;
    slug?: string;
    stars?: number;
    body?: string;
    displayName?: string;
    locale?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "bad_json" }, { status: 400 });
  }

  const productIdIn = String(body.productId || "").trim();
  const slug = String(body.slug || "").trim();
  const product = productIdIn
    ? await prisma.product.findFirst({
        where: { id: productIdIn, published: true },
        select: { id: true, slug: true },
      })
    : slug
      ? await prisma.product.findFirst({
          where: { slug, published: true },
          select: { id: true, slug: true },
        })
      : null;
  if (!product) {
    return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
  }

  let visitorKey = await readVisitorKey();
  let setCookie = false;
  if (!visitorKey) {
    visitorKey = newVisitorKey();
    setCookie = true;
  }

  try {
    await submitProductReview({
      productId: product.id,
      visitorKey,
      stars: Number(body.stars),
      body: String(body.body || ""),
      displayName: String(body.displayName || ""),
      locale: String(body.locale || "vi"),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "review_failed";
    const status = message === "already_approved" ? 409 : 400;
    return NextResponse.json({ ok: false, error: message }, { status });
  }

  revalidateTag(SHOP_CATALOG_TAG, { expire: 0 });
  revalidateTag(`product:${product.slug}`, { expire: 0 });

  const res = NextResponse.json({ ok: true, status: "pending" });
  if (setCookie) res.cookies.set(VOTE_COOKIE, visitorKey, reviewCookieOptions());
  return res;
}

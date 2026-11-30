import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  newVisitorKey,
  rateProduct,
  readVisitorKey,
  toggleProductLike,
  VOTE_COOKIE,
} from "@/lib/product-votes";
import { SHOP_CATALOG_TAG } from "@/lib/shop-cache";

export const dynamic = "force-dynamic";

function voteCookieOptions() {
  const maxAge = 60 * 60 * 24 * 400;
  return {
    path: "/",
    maxAge,
    sameSite: "lax" as const,
    // Production is HTTPS (nginx). Local `next dev` stays non-Secure so cookies stick on http://localhost.
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
  };
}

export async function POST(request: Request) {
  let body: {
    slug?: string;
    productId?: string;
    action?: string;
    stars?: number;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "bad_json" }, { status: 400 });
  }

  const action = String(body.action || "").trim();
  if (action !== "like" && action !== "rate") {
    return NextResponse.json({ ok: false, error: "bad_action" }, { status: 400 });
  }

  const slug = String(body.slug || "").trim();
  const productIdIn = String(body.productId || "").trim();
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
    const result =
      action === "like"
        ? await toggleProductLike({
            productId: product.id,
            visitorKey,
          })
        : await rateProduct({
            productId: product.id,
            visitorKey,
            stars: Number(body.stars),
          });

    // Votes must show on the next refresh — do not serve stale catalog/product
    // caches (`max` = stale-while-revalidate for up to a year).
    revalidateTag(SHOP_CATALOG_TAG, { expire: 0 });
    revalidateTag(`product:${product.slug}`, { expire: 0 });
    revalidatePath(`/en/shop/${product.slug}`);
    revalidatePath(`/vi/shop/${product.slug}`);
    revalidatePath(`/en`);
    revalidatePath(`/vi`);
    revalidatePath(`/en/shop`);
    revalidatePath(`/vi/shop`);

    const res = NextResponse.json({
      ok: true,
      productId: product.id,
      slug: product.slug,
      likeCount: result.likeCount,
      ratingCount: result.ratingCount,
      ratingAverage: result.ratingAverage,
      liked: result.liked,
      myStars: result.myStars,
    });
    if (setCookie) {
      res.cookies.set(VOTE_COOKIE, visitorKey, voteCookieOptions());
    }
    return res;
  } catch (error) {
    const message = error instanceof Error ? error.message : "vote_failed";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}

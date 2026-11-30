import { revalidateTag } from "next/cache";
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

function cookieHeader(visitorKey: string) {
  const maxAge = 60 * 60 * 24 * 400;
  return `${VOTE_COOKIE}=${visitorKey}; Path=/; Max-Age=${maxAge}; SameSite=Lax`;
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

    revalidateTag(SHOP_CATALOG_TAG, "max");
    revalidateTag(`product:${product.slug}`, "max");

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
      res.headers.set("Set-Cookie", cookieHeader(visitorKey));
    }
    return res;
  } catch (error) {
    const message = error instanceof Error ? error.message : "vote_failed";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}

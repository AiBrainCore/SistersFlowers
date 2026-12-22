import {
  listApprovedReviewsForFeed,
  productReviewsToXml,
} from "@/lib/google-merchant/product-reviews";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const reviews = await listApprovedReviewsForFeed();
  return new Response(productReviewsToXml(reviews), {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600",
      "X-Product-Review-Count": String(reviews.length),
    },
  });
}

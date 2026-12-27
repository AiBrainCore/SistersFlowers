import { merchantFeedToTsv } from "@/lib/google-merchant/feed";
import { buildPublicMerchantFeed } from "@/lib/google-merchant/combined-feed";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  const result = await buildPublicMerchantFeed(request);
  const body = merchantFeedToTsv(result);

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/tab-separated-values; charset=utf-8",
      "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600",
      "X-Merchant-Items": String(result.meta.itemCount),
      "X-Merchant-Products": String(result.meta.productCount),
      "X-Merchant-Issues": String(result.issues.length),
    },
  });
}

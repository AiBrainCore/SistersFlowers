import {
  buildLocalInventoryFeed,
  localInventoryToTsv,
} from "@/lib/google-merchant/local-inventory";
import type { Locale } from "@/i18n/config";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function parseLocale(value: string | null): Locale {
  return value === "en" ? "en" : "vi";
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const locale = parseLocale(url.searchParams.get("lang"));
  const result = await buildLocalInventoryFeed({ locale });
  const body = localInventoryToTsv(result);

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/tab-separated-values; charset=utf-8",
      "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600",
      "X-Local-Inventory-Rows": String(result.meta.rowCount),
      "X-Local-Inventory-Stores": String(result.meta.storeCount),
    },
  });
}

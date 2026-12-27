import type { Locale } from "@/i18n/config";
import { parseMerchantLocale } from "./locale";
import {
  buildGoogleMerchantFeed,
  type MerchantFeedItem,
  type MerchantFeedResult,
} from "./feed";

/**
 * One online feed per language for both Vietnamese studios.
 * City-specific builders remain the source for local inventory.
 */
export async function buildCombinedMerchantFeed(
  opts: { locale?: Locale } = {},
): Promise<MerchantFeedResult> {
  const [danang, dalat] = await Promise.all([
    buildGoogleMerchantFeed({ locale: opts.locale, citySlug: "danang" }),
    buildGoogleMerchantFeed({ locale: opts.locale, citySlug: "dalat" }),
  ]);
  return combineMerchantFeeds(danang, dalat);
}

export function combineMerchantFeeds(
  danang: MerchantFeedResult,
  dalat: MerchantFeedResult,
): MerchantFeedResult {
  const entries = new Map<
    string,
    { danang?: MerchantFeedItem; dalat?: MerchantFeedItem }
  >();
  for (const [city, feed] of [
    ["danang", danang],
    ["dalat", dalat],
  ] as const) {
    if (feed.meta.cityOpen === false) continue;
    for (const item of feed.items) {
      const key = item.id.toLowerCase();
      const entry = entries.get(key) ?? {};
      entry[city] = item;
      entries.set(key, entry);
    }
  }

  const items: MerchantFeedItem[] = [];
  for (const entry of entries.values()) {
    const primary = entry.danang ?? entry.dalat!;
    const item = { ...primary };
    if (entry.danang && entry.dalat) {
      const samePrice =
        entry.danang.priceVnd === entry.dalat.priceVnd &&
        entry.danang.salePriceVnd === entry.dalat.salePriceVnd &&
        entry.danang.salePriceEffectiveDate ===
          entry.dalat.salePriceEffectiveDate;
      if (samePrice) {
        // Respect the visitor's selected city; local listings use link_template.
        const url = new URL(primary.link);
        url.searchParams.delete("city");
        item.link = url.toString();
      }
      // When promotions differ, retain the city-specific link so the landing
      // page shows the same price as this feed. Local inventory keeps both prices.
    }
    items.push(item);
  }

  const included = new Set(items.map((item) => item.itemGroupId));
  const issues = [
    ...new Map(
      [...danang.issues, ...dalat.issues]
        .filter(
          (issue) =>
            !(
              issue.reason.startsWith("unavailable_in_") &&
              included.has(issue.sku)
            ),
        )
        .map((issue) => [`${issue.sku}\u0000${issue.reason}`, issue]),
    ).values(),
  ];

  return {
    items,
    issues,
    meta: {
      ...danang.meta,
      citySlug: "danang-dalat",
      itemCount: items.length,
      cityOpen: danang.meta.cityOpen !== false || dalat.meta.cityOpen !== false,
    },
  };
}

/**
 * The existing PRODUCTS SOURCE 2 URL contains city=danang.
 * Keep that URL and serve both cities through every public primary feed URL.
 */
export function buildPublicMerchantFeed(request: Request) {
  const url = new URL(request.url);
  return buildCombinedMerchantFeed({
    locale: parseMerchantLocale(url.searchParams.get("lang")),
  });
}

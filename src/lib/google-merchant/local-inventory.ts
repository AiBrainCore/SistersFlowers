import { STUDIO_CONTACTS } from "@/lib/studio-contacts";
import { storeCodeForCitySlug } from "@/lib/local-stores";
import {
  buildGoogleMerchantFeed,
  type MerchantFeedOptions,
  type MerchantFeedResult,
} from "@/lib/google-merchant/feed";
import { PUBLIC_SITE_ORIGIN } from "@/lib/seo";

type LocalStore = {
  citySlug: "danang" | "dalat";
  storeCode: string;
  placeId: string;
  nameEn: string;
  /** Only `active` stores are emitted in the local inventory feed. */
  active: boolean;
};

/**
 * Store codes for Free local listings / local inventory.
 * Must match codes on linked Google Business Profile locations in Merchant Center.
 *
 * Only **active** rows are exported. A store stays off the feed until its
 * Google Business Profile is verified and Merchant Center uses the same store code.
 */
export const MERCHANT_LOCAL_STORES: LocalStore[] = [
  {
    citySlug: "dalat",
    storeCode: "SF-DALAT",
    placeId: STUDIO_CONTACTS.find((s) => s.slug === "dalat")!.placeId,
    nameEn: "Da Lat",
    active: true,
  },
  {
    citySlug: "danang",
    storeCode: "SF-DANANG",
    placeId: STUDIO_CONTACTS.find((s) => s.slug === "danang")!.placeId,
    nameEn: "Da Nang",
    active: true,
  },
];

export function activeMerchantLocalStores() {
  return MERCHANT_LOCAL_STORES.filter((s) => s.active);
}

export type LocalInventoryRow = {
  storeCode: string;
  id: string;
  availability: "in_stock" | "out_of_stock";
  priceVnd: number;
  salePriceVnd?: number;
  salePriceEffectiveDate?: string;
  pickupMethod: "buy" | "reserve" | "ship to store" | "not supported";
  pickupSla:
    | "same day"
    | "next day"
    | "2-day"
    | "3-day"
    | "4-day"
    | "5-day"
    | "6-day"
    | "7-day";
};

export type LocalInventoryResult = {
  rows: LocalInventoryRow[];
  meta: {
    storeCount: number;
    rowCount: number;
    stores: {
      storeCode: string;
      citySlug: string;
      active: boolean;
      rowCount?: number;
    }[];
  };
};

function xmlEscape(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Local product inventory for Free local listings and Local inventory ads.
 * Both verified studios are exported. Flowers are made to order, so the feed
 * sends availability only and omits the optional quantity attribute.
 */
export async function buildLocalInventoryFeed(
  opts: Pick<MerchantFeedOptions, "locale"> = {},
): Promise<LocalInventoryResult> {
  const { rows, meta } = await buildLocalInventoryWithFeeds(opts);
  return { rows, meta };
}

export async function buildLocalInventoryWithFeeds(
  opts: Pick<MerchantFeedOptions, "locale"> = {},
): Promise<LocalInventoryResult & { feeds: Record<string, MerchantFeedResult> }> {
  const locale = opts.locale || "vi";
  const rows: LocalInventoryRow[] = [];
  const active = activeMerchantLocalStores();
  const feeds: Record<string, MerchantFeedResult> = {};
  const counts = new Map<string, number>();
  const seen = new Set<string>();

  for (const store of active) {
    const feed = await buildGoogleMerchantFeed({
      locale,
      citySlug: store.citySlug,
    });
    feeds[store.citySlug] = feed;
    let count = 0;
    const mappingValid =
      storeCodeForCitySlug(store.citySlug) === store.storeCode &&
      STUDIO_CONTACTS.some(
        (s) => s.slug === store.citySlug && s.placeId === store.placeId,
      );
    if (!mappingValid) {
      throw new Error(`Invalid Google Merchant store mapping: ${store.storeCode}`);
    }
    if (feed.meta.cityOpen !== false) {
      for (const item of feed.items) {
        const key = `${store.storeCode}\u0000${item.id.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const onSale =
          item.salePriceVnd != null && item.salePriceVnd < item.priceVnd;
        rows.push({
          storeCode: store.storeCode,
          id: item.id,
          availability: item.availability,
          priceVnd: item.priceVnd,
          ...(onSale
            ? {
                salePriceVnd: item.salePriceVnd,
                ...(item.salePriceEffectiveDate
                  ? { salePriceEffectiveDate: item.salePriceEffectiveDate }
                  : {}),
              }
            : {}),
          pickupMethod: item.availability === "in_stock" ? "buy" : "not supported",
          pickupSla: "same day",
        });
        count++;
      }
    }
    counts.set(store.storeCode, count);
  }

  return {
    rows,
    feeds,
    meta: {
      storeCount: active.filter((s) => feeds[s.citySlug]?.meta.cityOpen !== false)
        .length,
      rowCount: rows.length,
      stores: MERCHANT_LOCAL_STORES.map((s) => ({
        storeCode: s.storeCode,
        citySlug: s.citySlug,
        active:
          s.active && feeds[s.citySlug]?.meta.cityOpen !== false,
        rowCount: counts.get(s.storeCode) ?? 0,
      })),
    },
  };
}

/** Local items that a given city's primary feed does not contain. */
export function localItemsMissingFromPrimary(
  local: LocalInventoryResult,
  primary: MerchantFeedResult,
) {
  const ids = new Set(primary.items.map((item) => item.id));
  return local.rows.filter((row) => !ids.has(row.id));
}

export function localInventoryToXml(result: LocalInventoryResult) {
  const lines: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">`,
    `<channel>`,
    `<title>Sisters Flowers local inventory</title>`,
    `<link>${xmlEscape(PUBLIC_SITE_ORIGIN)}</link>`,
    `<description>Local product inventory for Free local listings (verified studios only)</description>`,
  ];

  for (const row of result.rows) {
    lines.push(`<item>`);
    lines.push(`<g:store_code>${xmlEscape(row.storeCode)}</g:store_code>`);
    lines.push(`<g:id>${xmlEscape(row.id)}</g:id>`);
    lines.push(`<g:availability>${row.availability}</g:availability>`);
    lines.push(`<g:price>${row.priceVnd} VND</g:price>`);
    if (row.salePriceVnd != null && row.salePriceVnd < row.priceVnd) {
      lines.push(`<g:sale_price>${row.salePriceVnd} VND</g:sale_price>`);
      if (row.salePriceEffectiveDate) {
        lines.push(
          `<g:sale_price_effective_date>${xmlEscape(row.salePriceEffectiveDate)}</g:sale_price_effective_date>`,
        );
      }
    }
    lines.push(`<g:pickup_method>${row.pickupMethod}</g:pickup_method>`);
    if (row.availability === "in_stock") {
      lines.push(`<g:pickup_sla>${row.pickupSla}</g:pickup_sla>`);
    }
    lines.push(`</item>`);
  }

  lines.push(`</channel>`);
  lines.push(`</rss>`);
  return `${lines.join("\n")}\n`;
}

export function localInventoryToTsv(result: LocalInventoryResult) {
  const header = [
    "store_code",
    "id",
    "availability",
    "price",
    "pickup_method",
    "pickup_sla",
    "sale_price",
    "sale_price_effective_date",
  ];
  const rows = [header.join("\t")];
  for (const row of result.rows) {
    rows.push(
      [
        row.storeCode,
        row.id,
        row.availability,
        `${row.priceVnd} VND`,
        row.pickupMethod,
        row.availability === "in_stock" ? row.pickupSla : "",
        row.salePriceVnd != null && row.salePriceVnd < row.priceVnd
          ? `${row.salePriceVnd} VND`
          : "",
        row.salePriceVnd != null && row.salePriceVnd < row.priceVnd
          ? row.salePriceEffectiveDate || ""
          : "",
      ]
        .map((value) => value.replace(/[\t\r\n]+/g, " "))
        .join("\t"),
    );
  }
  return `${rows.join("\n")}\n`;
}

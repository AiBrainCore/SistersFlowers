import { STUDIO_CONTACTS } from "@/lib/studio-contacts";
import {
  buildGoogleMerchantFeed,
  type MerchantFeedOptions,
} from "@/lib/google-merchant/feed";
import { PUBLIC_SITE_ORIGIN } from "@/lib/seo";

/**
 * Store codes for Free local listings / local inventory.
 * Must match the codes set on linked Google Business Profile locations
 * in Merchant Center (Business information → Store codes).
 */
export const MERCHANT_LOCAL_STORES = [
  {
    citySlug: "danang" as const,
    storeCode: "SF-DANANG",
    placeId: STUDIO_CONTACTS.find((s) => s.slug === "danang")!.placeId,
    nameEn: "Da Nang",
  },
  {
    citySlug: "dalat" as const,
    storeCode: "SF-DALAT",
    placeId: STUDIO_CONTACTS.find((s) => s.slug === "dalat")!.placeId,
    nameEn: "Da Lat",
  },
] as const;

export type LocalInventoryRow = {
  storeCode: string;
  id: string;
  availability: "in_stock" | "out_of_stock";
  /** Studio-made flowers — synthetic in-stock qty (not warehouse units). */
  quantity: number;
  priceVnd: number;
  pickupMethod: "buy" | "reserve" | "ship to store" | "not supported";
  pickupSla: "same day" | "next day" | "2-day" | "3-day" | "4-day" | "5-day" | "6-day" | "7-day";
};

export type LocalInventoryResult = {
  rows: LocalInventoryRow[];
  meta: {
    storeCount: number;
    rowCount: number;
    stores: { storeCode: string; citySlug: string }[];
  };
};

const DEFAULT_IN_STOCK_QTY = 5;

function xmlEscape(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Builds a local product inventory feed for both studios.
 * Item `id` values match the primary Merchant feed (SKU / SKU-sm|md|lg)
 * for that city so Free local listings can attach store availability.
 */
export async function buildLocalInventoryFeed(
  opts: Pick<MerchantFeedOptions, "locale"> = {},
): Promise<LocalInventoryResult> {
  const locale = opts.locale || "vi";
  const rows: LocalInventoryRow[] = [];

  for (const store of MERCHANT_LOCAL_STORES) {
    const feed = await buildGoogleMerchantFeed({
      locale,
      citySlug: store.citySlug,
    });
    for (const item of feed.items) {
      rows.push({
        storeCode: store.storeCode,
        id: item.id,
        availability: item.availability,
        quantity:
          item.availability === "in_stock" ? DEFAULT_IN_STOCK_QTY : 0,
        priceVnd: item.priceVnd,
        pickupMethod: "buy",
        pickupSla: "same day",
      });
    }
  }

  return {
    rows,
    meta: {
      storeCount: MERCHANT_LOCAL_STORES.length,
      rowCount: rows.length,
      stores: MERCHANT_LOCAL_STORES.map((s) => ({
        storeCode: s.storeCode,
        citySlug: s.citySlug,
      })),
    },
  };
}

export function localInventoryToXml(result: LocalInventoryResult) {
  const lines: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">`,
    `<channel>`,
    `<title>Sisters Flowers local inventory</title>`,
    `<link>${xmlEscape(PUBLIC_SITE_ORIGIN)}</link>`,
    `<description>Local product inventory for Free local listings (Vietnam studios)</description>`,
  ];

  for (const row of result.rows) {
    lines.push(`<item>`);
    lines.push(`<g:store_code>${xmlEscape(row.storeCode)}</g:store_code>`);
    lines.push(`<g:id>${xmlEscape(row.id)}</g:id>`);
    lines.push(`<g:availability>${row.availability}</g:availability>`);
    lines.push(`<g:quantity>${row.quantity}</g:quantity>`);
    lines.push(`<g:price>${row.priceVnd} VND</g:price>`);
    lines.push(`<g:pickup_method>${row.pickupMethod}</g:pickup_method>`);
    lines.push(`<g:pickup_sla>${row.pickupSla}</g:pickup_sla>`);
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
    "quantity",
    "price",
    "pickup_method",
    "pickup_sla",
  ];
  const rows = [header.join("\t")];
  for (const row of result.rows) {
    rows.push(
      [
        row.storeCode,
        row.id,
        row.availability,
        String(row.quantity),
        `${row.priceVnd} VND`,
        row.pickupMethod,
        row.pickupSla,
      ].join("\t"),
    );
  }
  return `${rows.join("\n")}\n`;
}

import { STUDIO_CONTACTS } from "@/lib/studio-contacts";
import {
  buildGoogleMerchantFeed,
  type MerchantFeedOptions,
} from "@/lib/google-merchant/feed";
import { PUBLIC_SITE_ORIGIN } from "@/lib/seo";

type LocalStore = {
  citySlug: "danang" | "dalat";
  storeCode: string;
  placeId: string;
  nameEn: string;
  /**
   * Only `active` stores are emitted in the local inventory feed.
   * Da Nang GBP is suspended (missing docs) — keep inactive until verified.
   */
  active: boolean;
};

/**
 * Store codes for Free local listings / local inventory.
 * Must match codes on linked Google Business Profile locations in Merchant Center.
 *
 * Only **active** rows are exported. Suspended / unverified locations must stay
 * off the feed — claiming local stock there triggers Shopping misrepresentation.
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
    // GBP suspended — missing verification docs. Do not emit inventory.
    active: false,
  },
];

export function activeMerchantLocalStores() {
  return MERCHANT_LOCAL_STORES.filter((s) => s.active);
}

export type LocalInventoryRow = {
  storeCode: string;
  id: string;
  availability: "in_stock" | "out_of_stock";
  /** Studio-made flowers — synthetic in-stock qty (not warehouse units). */
  quantity: number;
  priceVnd: number;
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
    stores: { storeCode: string; citySlug: string; active: boolean }[];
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
 * Local product inventory for Free local listings.
 * Only active (verified) studios — currently Da Lat only.
 */
export async function buildLocalInventoryFeed(
  opts: Pick<MerchantFeedOptions, "locale"> = {},
): Promise<LocalInventoryResult> {
  const locale = opts.locale || "vi";
  const rows: LocalInventoryRow[] = [];
  const active = activeMerchantLocalStores();

  for (const store of active) {
    const feed = await buildGoogleMerchantFeed({
      locale,
      citySlug: store.citySlug,
    });
    for (const item of feed.items) {
      rows.push({
        storeCode: store.storeCode,
        id: item.id,
        availability: item.availability,
        quantity: item.availability === "in_stock" ? DEFAULT_IN_STOCK_QTY : 0,
        priceVnd: item.priceVnd,
        pickupMethod: "buy",
        pickupSla: "same day",
      });
    }
  }

  return {
    rows,
    meta: {
      storeCount: active.length,
      rowCount: rows.length,
      stores: MERCHANT_LOCAL_STORES.map((s) => ({
        storeCode: s.storeCode,
        citySlug: s.citySlug,
        active: s.active,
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
    `<description>Local product inventory for Free local listings (verified studios only)</description>`,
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

export const IVORY_CHANNELS = [
  "web",
  "messenger",
  "instagram",
  "whatsapp",
  "zalo",
] as const;

export type IvoryChannel = (typeof IVORY_CHANNELS)[number];

export const IVORY_STATUSES = [
  "bot",
  "waiting_staff",
  "staff",
  "closed",
] as const;

export type IvoryStatus = (typeof IVORY_STATUSES)[number];

export type IvoryCity = "danang" | "dalat";

export type IvoryIntent = "handoff" | "delivery" | "catalog" | "greeting" | "unknown";

export type IvoryProductCard = {
  slug: string;
  sku: string;
  name: string;
  priceVnd: number;
  priceLabel: string;
  sizeLabel?: string;
  imageUrl: string;
  href: string;
  ratingLabel?: string;
  unavailable?: boolean;
  unavailableLabel?: string;
};

export type IvoryQuickReply = { title: string };
export type IvoryGuidancePayload = {
  kind: "guide";
  prompt: string;
  options: IvoryQuickReply[];
};

export type IvoryCatalogPayload = {
  kind: "catalog";
  intro: string;
  exact: IvoryProductCard[];
  alternativesIntro?: string;
  alternatives: IvoryProductCard[];
  viewAllHref: string;
  viewAllLabel: string;
  viewProductLabel: string;
  search?: import("./search").IvorySearchRequest;
  sales?: { filterHref: string; selected?: boolean; timing?: boolean };
  purchase?: import("./purchase").IvoryPurchase;
};

export type IvoryReplyPayload = IvoryCatalogPayload | IvoryGuidancePayload;

export type IvoryProductHit = {
  name: string;
  priceVnd: number;
  url: string;
  slug: string;
};

export function isIvoryChannel(value: string): value is IvoryChannel {
  return (IVORY_CHANNELS as readonly string[]).includes(value);
}

export function isIvoryCity(value: string | null | undefined): value is IvoryCity {
  return value === "danang" || value === "dalat";
}

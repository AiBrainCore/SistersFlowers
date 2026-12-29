export const ORDER_ACQUISITION_SOURCES = [
  "google",
  "instagram",
  "facebook",
  "tiktok",
  "zalo",
  "referral",
  "hotel_partner",
  "storefront",
  "returning_customer",
  "website",
  "other",
  "unknown",
] as const;

export type OrderAcquisitionSource =
  (typeof ORDER_ACQUISITION_SOURCES)[number];

export function isOrderAcquisitionSource(
  value: string,
): value is OrderAcquisitionSource {
  return ORDER_ACQUISITION_SOURCES.some((source) => source === value);
}

import type { Dictionary } from "@/i18n/dictionaries";
import { CATALOG_PRICE_PRESETS } from "./catalog-query";
export const CATALOG_ACCENT_OPTIONS = [
  { id: "blush", swatch: "#f0d5d2" },
  { id: "rose", swatch: "#9b3d45" },
  { id: "ivory", swatch: "#f6f0e6" },
  { id: "sage", swatch: "#8b9a7d" },
] as const;
export function catalogPricePresetLabel(id: (typeof CATALOG_PRICE_PRESETS)[number], t: Dictionary["shop"]) {
  if (id === "under500") return t.priceUnder500;
  if (id === "mid500") return t.price500to800;
  if (id === "mid800") return t.price800to1200;
  return t.priceOver1200;
}

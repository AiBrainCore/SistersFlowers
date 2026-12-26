import { isLocale, type Locale } from "@/i18n/config";

/** Preserve existing behavior: an absent or unsupported lang parameter serves Vietnamese. */
export function parseMerchantLocale(value: string | null): Locale {
  if (value && isLocale(value)) return value;
  if (value === "zh-CN" || value === "zh-cn") return "zh";
  return "vi";
}

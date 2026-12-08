import { formatVnd } from "@/data/products";
import type { Locale } from "@/i18n/config";
import { isOnSale } from "@/lib/product-sizes";

export function SalePrice({
  price,
  compareAt,
  locale,
  from = false,
  fromLabel,
  className = "",
  size = "md",
}: {
  price: number;
  compareAt?: number | null;
  locale: Locale;
  from?: boolean;
  fromLabel?: string;
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  const sale = isOnSale(price, compareAt);
  // Catalog cards use md — keep price louder than SKU / star row.
  const priceClass =
    size === "lg"
      ? "serif text-3xl sm:text-4xl"
      : size === "sm"
        ? "text-sm font-semibold"
        : "text-base font-semibold tracking-tight sm:text-lg";
  const fromClass =
    size === "lg"
      ? "text-xs tracking-[0.08em] text-moss uppercase"
      : "text-[11px] tracking-[0.08em] text-moss uppercase sm:text-xs";
  const wasClass =
    size === "lg"
      ? "text-base text-moss line-through decoration-moss/70"
      : size === "sm"
        ? "text-xs text-moss line-through decoration-moss/70"
        : "text-sm text-moss line-through decoration-moss/70";

  return (
    <span
      className={`inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5 ${className}`.trim()}
    >
      {from && fromLabel ? (
        <span className={fromClass}>{fromLabel}</span>
      ) : null}
      {sale ? (
        <span className={wasClass}>{formatVnd(compareAt!, locale)}</span>
      ) : null}
      <span className={`${priceClass} ${sale ? "text-rose" : "text-citrus"}`}>
        {formatVnd(price, locale)}
      </span>
    </span>
  );
}

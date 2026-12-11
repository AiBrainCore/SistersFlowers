import type { CategoryPublic } from "@/lib/categories";
import type { CityStockPublic } from "@/lib/product-city";
import {
  localeTextFromColumns,
  type LocaleText,
} from "@/lib/locale-text";
import {
  baseCompareAtPrices,
  baseSizePrices,
  citySizePrices,
  type SizePriceMap,
} from "@/lib/product-sizes";

export type ProductAttributePublic = {
  slug: string;
  kind: string;
  nameEn: string;
  nameVi: string;
  nameRu?: string;
  nameKo?: string;
  nameZh?: string;
  confidence?: number;
};

export type Product = {
  id?: string;
  slug: string;
  /** Short staff code (e.g. SF-7878). */
  sku?: string;
  /** Display / list price (min size or legacy). */
  price: number;
  sizePrices?: SizePriceMap;
  /** Compare-at (“was”) per size — show strikethrough when higher than sale. */
  compareAtPrices?: SizePriceMap;
  /** Legacy single compare-at when no size matrix. */
  compareAtPrice?: number | null;
  image: string;
  /** JPEG (or other) fallback when WebP is unsupported. */
  imageFallback?: string;
  productType?: string;
  accent: string;
  names: LocaleText;
  tags: LocaleText;
  blurb: LocaleText;
  story: LocaleText;
  seoTitle?: LocaleText;
  seoDescription?: LocaleText;
  imageAlt?: LocaleText;
  sizeNotes?: {
    sm?: LocaleText;
    md?: LocaleText;
    lg?: LocaleText;
    grand?: LocaleText;
  };
  contentSource?: string;
  contentLocked?: boolean;
  aiStatus?: string;
  attributes?: ProductAttributePublic[];
  published?: boolean;
  /** Include in Google Merchant product feed (default true). */
  googleShopping?: boolean;
  /** Guest loves (hearts). */
  likeCount?: number;
  ratingSum?: number;
  ratingCount?: number;
  sortOrder?: number;
  createdAt?: Date;
  updatedAt?: Date;
  categories?: CategoryPublic[];
  cityStock?: CityStockPublic[];
  /** Active promotion % off (request-time overlay; not stored on Product). */
  promoPercentOff?: number | null;
};

export type ProductRecord = {
  id: string;
  slug: string;
  sku?: string | null;
  price: number;
  priceSm?: number | null;
  priceMd?: number | null;
  priceLg?: number | null;
  priceGrand?: number | null;
  compareAtPrice?: number | null;
  compareAtSm?: number | null;
  compareAtMd?: number | null;
  compareAtLg?: number | null;
  compareAtGrand?: number | null;
  sizeNoteSmEn?: string | null;
  sizeNoteSmVi?: string | null;
  sizeNoteMdEn?: string | null;
  sizeNoteMdVi?: string | null;
  sizeNoteLgEn?: string | null;
  sizeNoteLgVi?: string | null;
  sizeNoteGrandEn?: string | null;
  sizeNoteGrandVi?: string | null;
  image: string;
  imageFallback?: string | null;
  productType?: string | null;
  accent: string;
  nameEn: string;
  nameVi: string;
  nameRu?: string | null;
  nameKo?: string | null;
  nameZh?: string | null;
  tagEn: string;
  tagVi: string;
  tagRu?: string | null;
  tagKo?: string | null;
  tagZh?: string | null;
  blurbEn: string;
  blurbVi: string;
  blurbRu?: string | null;
  blurbKo?: string | null;
  blurbZh?: string | null;
  storyEn: string;
  storyVi: string;
  storyRu?: string | null;
  storyKo?: string | null;
  storyZh?: string | null;
  seoTitleEn?: string | null;
  seoTitleVi?: string | null;
  seoTitleRu?: string | null;
  seoTitleKo?: string | null;
  seoTitleZh?: string | null;
  seoDescriptionEn?: string | null;
  seoDescriptionVi?: string | null;
  seoDescriptionRu?: string | null;
  seoDescriptionKo?: string | null;
  seoDescriptionZh?: string | null;
  imageAltEn?: string | null;
  imageAltVi?: string | null;
  imageAltRu?: string | null;
  imageAltKo?: string | null;
  imageAltZh?: string | null;
  contentSource?: string | null;
  contentLocked?: boolean | null;
  aiStatus?: string | null;
  published: boolean;
  googleShopping?: boolean | null;
  likeCount?: number | null;
  ratingSum?: number | null;
  ratingCount?: number | null;
  sortOrder: number;
  createdAt?: Date;
  updatedAt?: Date;
  categories?: { category: CategoryPublic }[];
  attributes?: {
    confidence?: number;
    attribute: {
      slug: string;
      kind: string;
      nameEn: string;
      nameVi: string;
    };
  }[];
  cityStock?: {
    available: boolean;
    priceOverride: number | null;
    priceSm?: number | null;
    priceMd?: number | null;
    priceLg?: number | null;
    priceGrand?: number | null;
    city: {
      id: string;
      slug: string;
      nameEn: string;
      nameVi: string;
    };
  }[];
};

export function toProduct(record: ProductRecord): Product {
  return {
    id: record.id,
    slug: record.slug,
    sku: record.sku || undefined,
    price: record.price,
    sizePrices: baseSizePrices(record),
    compareAtPrices: baseCompareAtPrices(record),
    compareAtPrice: record.compareAtPrice ?? null,
    image: record.image,
    imageFallback: record.imageFallback || "",
    productType: record.productType || "bouquet",
    accent: record.accent,
    names: localeTextFromColumns({
      en: record.nameEn,
      vi: record.nameVi,
      ru: record.nameRu,
      ko: record.nameKo,
      zh: record.nameZh,
    }),
    tags: localeTextFromColumns({
      en: record.tagEn,
      vi: record.tagVi,
      ru: record.tagRu,
      ko: record.tagKo,
      zh: record.tagZh,
    }),
    blurb: localeTextFromColumns({
      en: record.blurbEn,
      vi: record.blurbVi,
      ru: record.blurbRu,
      ko: record.blurbKo,
      zh: record.blurbZh,
    }),
    story: localeTextFromColumns({
      en: record.storyEn,
      vi: record.storyVi,
      ru: record.storyRu,
      ko: record.storyKo,
      zh: record.storyZh,
    }),
    seoTitle: localeTextFromColumns({
      en: record.seoTitleEn || "",
      vi: record.seoTitleVi || "",
      ru: record.seoTitleRu || "",
      ko: record.seoTitleKo || "",
      zh: record.seoTitleZh || "",
    }),
    seoDescription: localeTextFromColumns({
      en: record.seoDescriptionEn || "",
      vi: record.seoDescriptionVi || "",
      ru: record.seoDescriptionRu || "",
      ko: record.seoDescriptionKo || "",
      zh: record.seoDescriptionZh || "",
    }),
    imageAlt: localeTextFromColumns({
      en: record.imageAltEn || "",
      vi: record.imageAltVi || "",
      ru: record.imageAltRu || "",
      ko: record.imageAltKo || "",
      zh: record.imageAltZh || "",
    }),
    sizeNotes: {
      sm: localeTextFromColumns({
        en: record.sizeNoteSmEn || "",
        vi: record.sizeNoteSmVi || "",
      }),
      md: localeTextFromColumns({
        en: record.sizeNoteMdEn || "",
        vi: record.sizeNoteMdVi || "",
      }),
      lg: localeTextFromColumns({
        en: record.sizeNoteLgEn || "",
        vi: record.sizeNoteLgVi || "",
      }),
      grand: localeTextFromColumns({
        en: record.sizeNoteGrandEn || "",
        vi: record.sizeNoteGrandVi || "",
      }),
    },
    contentSource: record.contentSource || "import",
    contentLocked: Boolean(record.contentLocked),
    aiStatus: record.aiStatus || "pending",
    attributes: record.attributes?.map((row) => ({
      slug: row.attribute.slug,
      kind: row.attribute.kind,
      nameEn: row.attribute.nameEn,
      nameVi: row.attribute.nameVi,
      confidence: row.confidence,
    })),
    published: record.published,
    googleShopping: record.googleShopping !== false,
    likeCount: record.likeCount ?? 0,
    ratingSum: record.ratingSum ?? 0,
    ratingCount: record.ratingCount ?? 0,
    sortOrder: record.sortOrder,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    categories: record.categories?.map((link) => link.category),
    cityStock: record.cityStock?.map((row) => ({
      cityId: row.city.id,
      citySlug: row.city.slug,
      cityNameEn: row.city.nameEn,
      cityNameVi: row.city.nameVi,
      available: row.available,
      priceOverride: row.priceOverride,
      sizePrices: citySizePrices(row),
    })),
  };
}

const VND_LOCALE_TAG: Record<string, string> = {
  vi: "vi-VN",
  en: "en-US",
  ru: "ru-RU",
  ko: "ko-KR",
  zh: "zh-CN",
};

export function formatVnd(amount: number, locale: string) {
  return new Intl.NumberFormat(VND_LOCALE_TAG[locale] || "en-US", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(amount);
}

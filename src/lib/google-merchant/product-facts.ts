import type { Locale } from "@/i18n/config";
import { getProductType } from "@/lib/product-types";

export const FRESH_CUT_FLOWERS =
  "Arts & Entertainment > Party & Celebration > Gift Giving > Fresh Cut Flowers";
export const POTTED_HOUSEPLANTS =
  "Home & Garden > Plants > Indoor & Outdoor Plants > Potted Houseplants";
export const PLANTS_TREES = "Home & Garden > Plants > Trees";

const OCCASION_SLUGS = new Set([
  "birthday",
  "romance",
  "anniversary",
  "congratulations",
  "condolences",
  "wedding",
  "graduation",
  "christmas",
  "everyday",
]);

const FUNERAL_CONFLICTS = new Set([
  "birthday",
  "romance",
  "anniversary",
  "congratulations",
  "wedding",
]);

const FLOWER_SLUGS = new Set([
  "rose",
  "lily",
  "carnation",
  "gerbera",
  "chrysanthemum",
  "hydrangea",
  "sunflower",
  "orchid",
  "tulip",
  "baby-breath",
  "eucalyptus",
  "anthurium",
  "mixed-flowers",
]);

const COLOR_SLUGS = new Set([
  "pink",
  "red",
  "white",
  "yellow",
  "orange",
  "purple",
  "blue",
  "pastel",
  "cream",
  "green",
]);

export type FactSource = "staff" | "analysis";

export type ProductFactInput = {
  sku: string;
  slug: string;
  productType?: string | null;
  nameEn?: string | null;
  nameVi?: string | null;
  contentSource?: string | null;
  contentLocked?: boolean | null;
  categories: string[];
  attributes: Array<{ kind: string; slug: string; confidence: number }>;
  analysis?: {
    mainFlowers: string[];
    secondaryFlowers: string[];
    colors: string[];
    occasions: string[];
    wrapping: string;
    arrangementType: string;
    confidence: number;
    dominantColor?: string | null;
  } | null;
};

export type ProductFacts = {
  sku: string;
  slug: string;
  productType: string;
  flowers: string[];
  colors: string[];
  occasions: string[];
  arrangementType: string;
  packaging: string;
  succulent: boolean;
  googleProductCategory: string;
  proposedGoogleProductCategory: string | null;
  flowerSource: FactSource | "none";
  colorSource: FactSource | "none";
  occasionSource: "category" | "analysis" | "none";
  issues: string[];
};

function unique(values: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const key = value.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}

/** Staff confirmation is an admin save, which stores confidence 1 on a manual or locked product. */
export function isStaffAttribute(
  input: Pick<ProductFactInput, "contentSource" | "contentLocked">,
  confidence: number,
) {
  return confidence >= 1 && (input.contentSource === "manual" || Boolean(input.contentLocked));
}

export function aiAttributeConfidence(value: number) {
  if (!Number.isFinite(value) || value <= 0) return 0.7;
  return Math.min(value, 0.99);
}

function staffSlugs(
  input: ProductFactInput,
  kind: string,
  allowed: Set<string>,
) {
  return unique(
    input.attributes
      .filter(
        (row) =>
          row.kind === kind &&
          isStaffAttribute(input, row.confidence) &&
          allowed.has(row.slug),
      )
      .map((row) => row.slug),
  );
}

function analysisSlugs(values: string[] | undefined, allowed: Set<string>) {
  return unique((values || []).filter((slug) => allowed.has(slug)));
}

function aiAttributeSlugs(
  attributes: ProductFactInput["attributes"],
  kind: string,
  allowed: Set<string>,
) {
  return unique(
    attributes
      .filter((row) => row.kind === kind && row.confidence < 1 && allowed.has(row.slug))
      .map((row) => row.slug),
  );
}

function looksLikeSucculent(input: ProductFactInput) {
  const text = `${input.nameEn || ""} ${input.nameVi || ""}`.toLowerCase();
  return /succulent|sen đá|sen da/.test(text);
}

function looksLikeWreath(input: ProductFactInput) {
  const text = `${input.nameEn || ""} ${input.nameVi || ""}`.toLowerCase();
  return /wreath|vòng hoa/.test(text);
}

function rankColors(colors: string[], dominant?: string | null) {
  const ordered = unique(colors);
  const lead = dominant && ordered.includes(dominant) ? dominant : null;
  if (!lead) return ordered;
  return [lead, ...ordered.filter((color) => color !== lead)];
}

function congratulatoryDespiteFuneralType(input: ProductFactInput, analysisOccasions: string[]) {
  const nameEn = (input.nameEn || "").toLowerCase();
  const nameVi = (input.nameVi || "").toLowerCase();
  const namesAgree =
    /celebrat|congratulat/.test(nameEn) &&
    /chúc mừng/.test(nameVi) &&
    !/condolence|sympathy|funeral|chia buồn/.test(`${nameEn} ${nameVi}`);
  return (
    namesAgree &&
    analysisOccasions.includes("congratulations") &&
    !analysisOccasions.includes("condolences")
  );
}

/** One fact set per product. Feed language must not add or remove facts. */
export function resolveProductFacts(input: ProductFactInput): ProductFacts {
  let productType = input.productType || "bouquet";
  const issues: string[] = [];
  const staffFlowers = staffSlugs(input, "flower", FLOWER_SLUGS);
  const staffColors = staffSlugs(input, "color", COLOR_SLUGS);
  const analysis = input.analysis;
  const analysisFlowers = analysisSlugs(
    [...(analysis?.mainFlowers || []), ...(analysis?.secondaryFlowers || [])],
    FLOWER_SLUGS,
  );
  const analysisColors = analysisSlugs(analysis?.colors, COLOR_SLUGS);

  const aiFlowers = aiAttributeSlugs(input.attributes, "flower", FLOWER_SLUGS);
  const aiColors = aiAttributeSlugs(input.attributes, "color", COLOR_SLUGS);
  const flowers = staffFlowers.length
    ? staffFlowers
    : analysisFlowers.length
      ? analysisFlowers
      : aiFlowers;
  const flowerSource: ProductFacts["flowerSource"] = staffFlowers.length
    ? "staff"
    : flowers.length
      ? "analysis"
      : "none";
  const rawColors = rankColors(
    staffColors.length ? staffColors : analysisColors.length ? analysisColors : aiColors,
    analysis?.dominantColor,
  );
  const colorSource: ProductFacts["colorSource"] = staffColors.length
    ? "staff"
    : rawColors.length
      ? "analysis"
      : "none";
  if (rawColors.length > 3) issues.push("more_than_three_colors");
  const colors = rawColors;
  if (!colors.length) issues.push("missing_color");

  const categoryOccasions = unique(input.categories.filter((slug) => OCCASION_SLUGS.has(slug)));
  const analysisOccasions = unique(
    (analysis?.occasions || []).filter((slug) => OCCASION_SLUGS.has(slug)),
  );
  let occasions = categoryOccasions.length ? categoryOccasions : analysisOccasions;
  const occasionSource: ProductFacts["occasionSource"] = categoryOccasions.length
    ? "category"
    : analysisOccasions.length
      ? "analysis"
      : "none";
  if (!occasions.length) issues.push("missing_occasion");

  if (productType === "stand-funeral") {
    if (congratulatoryDespiteFuneralType(input, analysisOccasions)) {
      occasions = ["congratulations"];
      issues.push("product_type_review");
      productType = "stand-congrats";
    } else {
      const conflict = occasions.some((slug) => FUNERAL_CONFLICTS.has(slug));
      if (conflict) issues.push("funeral_occasion_conflict");
      occasions = ["condolences"];
    }
  }

  const staffArrangement = input.attributes.find(
    (row) => row.kind === "arrangement" && isStaffAttribute(input, row.confidence),
  )?.slug;
  const arrangementType =
    staffArrangement ||
    analysis?.arrangementType ||
    (productType === "bouquet" ? "bouquet" : productType);

  const succulent = looksLikeSucculent(input) && flowers.length === 0;
  let proposed: string | null = null;
  if (productType === "christmas-tree") proposed = PLANTS_TREES;
  else if (succulent) proposed = POTTED_HOUSEPLANTS;
  else if (looksLikeWreath(input)) {
    proposed = "Home & Garden > Decor > Wreaths & Garlands";
    issues.push("category_review");
  }

  if (!flowers.length && !succulent && productType !== "christmas-tree") {
    issues.push("missing_flowers");
  }
  if (productType === "stand-funeral" && /chúc mừng/i.test(input.nameVi || "")) {
    issues.push("funeral_name_conflict");
  }

  return {
    sku: input.sku,
    slug: input.slug,
    productType,
    flowers,
    colors,
    occasions,
    arrangementType,
    packaging: (analysis?.wrapping || "").trim(),
    succulent,
    googleProductCategory: FRESH_CUT_FLOWERS,
    proposedGoogleProductCategory: proposed,
    flowerSource,
    colorSource,
    occasionSource,
    issues,
  };
}

const COLOR_LABELS: Record<string, Record<Locale, string>> = {
  pink: { vi: "Hồng", en: "Pink", ru: "Розовый", ko: "분홍색", zh: "粉色" },
  red: { vi: "Đỏ", en: "Red", ru: "Красный", ko: "빨간색", zh: "红色" },
  white: { vi: "Trắng", en: "White", ru: "Белый", ko: "흰색", zh: "白色" },
  yellow: { vi: "Vàng", en: "Yellow", ru: "Жёлтый", ko: "노란색", zh: "黄色" },
  orange: { vi: "Cam", en: "Orange", ru: "Оранжевый", ko: "주황색", zh: "橙色" },
  purple: { vi: "Tím", en: "Purple", ru: "Фиолетовый", ko: "보라색", zh: "紫色" },
  blue: { vi: "Xanh dương", en: "Blue", ru: "Синий", ko: "파란색", zh: "蓝色" },
  pastel: { vi: "Pastel", en: "Pastel", ru: "Пастельный", ko: "파스텔", zh: "柔和色" },
  cream: { vi: "Kem", en: "Cream", ru: "Кремовый", ko: "크림색", zh: "奶油色" },
  green: { vi: "Xanh lá", en: "Green", ru: "Зелёный", ko: "초록색", zh: "绿色" },
};

export function merchantColor(colors: string[], locale: Locale) {
  return colors
    .slice(0, 3)
    .map((slug) => COLOR_LABELS[slug]?.[locale] || "")
    .filter(Boolean)
    .join("/");
}

export function productTypeLabel(productType: string, locale: Locale) {
  const type = getProductType(productType);
  if (locale === "vi") return type.nameVi;
  return type.nameEn;
}

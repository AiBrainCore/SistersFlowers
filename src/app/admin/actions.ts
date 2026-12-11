"use server";

import { revalidatePath } from "next/cache";
import { bumpShopCatalogCache } from "@/lib/shop-cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import {
  clearAdminSession,
  requireStaff,
} from "@/lib/admin-auth";
import {
  orderMatchesCityScope,
  type StaffRole,
} from "@/lib/staff-roles";
import { writeStaffAudit } from "@/lib/staff-audit";
import { slugify } from "@/lib/products";
import { resolveUniqueSku } from "@/lib/product-sku";
import { makeAddonSlug } from "@/lib/addons";
import {
  listCitiesForPricing,
  parseOptionalVnd,
  scrubAllUnderpricedCityPrices,
  scrubUnderpricedCityWrites,
  upsertProductCityStock,
} from "@/lib/product-city";
import {
  fillCompareAtFromSale,
  fillCompareAtsFromSales,
  productUsesSizeLadder,
  syncListPrice,
  type SizePriceMap,
} from "@/lib/product-sizes";
import { isProductTypeSlug } from "@/lib/product-types";
import {
  bulkApplyDiscountPercent,
  bulkApplyMarkupPercent,
  bulkClearDiscounts,
  bulkSetAbsoluteFixedPrice,
  bulkSetAbsoluteSizePrices,
  parseBulkTypeScope,
  type BulkPriceScope,
  type BulkTypeScope,
} from "@/lib/bulk-pricing";
import { writeFile, mkdir } from "fs/promises";
import path from "path";

function readBaseSizePrices(formData: FormData): SizePriceMap {
  return {
    sm: parseOptionalVnd(formData.get("priceSm")),
    md: parseOptionalVnd(formData.get("priceMd")),
    lg: parseOptionalVnd(formData.get("priceLg")),
    grand: null,
  };
}

function readCompareAtPrices(formData: FormData): SizePriceMap {
  return {
    sm: parseOptionalVnd(formData.get("compareAtSm")),
    md: parseOptionalVnd(formData.get("compareAtMd")),
    lg: parseOptionalVnd(formData.get("compareAtLg")),
    grand: null,
  };
}

function readBulkScope(formData: FormData): BulkPriceScope {
  const raw = String(formData.get("scope") || "all");
  if (raw === "published" || raw === "hidden") return raw;
  return "all";
}

function readBulkTypeScope(formData: FormData): BulkTypeScope {
  return parseBulkTypeScope(String(formData.get("productType") || "all"));
}

function bulkRedirect(formData: FormData, extra: Record<string, string> = {}) {
  const q = String(formData.get("returnQ") || "").trim();
  const status = String(formData.get("returnStatus") || "").trim();
  const type = String(formData.get("returnType") || "").trim();
  const params = new URLSearchParams(extra);
  if (q) params.set("q", q);
  if (status && status !== "all") params.set("status", status);
  if (type && type !== "all") params.set("type", type);
  // Changing nonce so re-saving the same product still remounts scroll restore.
  params.set("_", String(Date.now()));
  redirect(`/admin/products?${params.toString()}`);
}

async function readCityStockFromForm(formData: FormData) {
  const cities = await listCitiesForPricing();
  return cities.map((city) => {
    const available = formData.get(`cityAvailable_${city.slug}`) === "on";
    const priceOverride = parseOptionalVnd(
      formData.get(`cityPrice_${city.slug}`),
    );
    return {
      cityId: city.id,
      available,
      priceOverride,
      priceSm: parseOptionalVnd(formData.get(`cityPriceSm_${city.slug}`)),
      priceMd: parseOptionalVnd(formData.get(`cityPriceMd_${city.slug}`)),
      priceLg: parseOptionalVnd(formData.get(`cityPriceLg_${city.slug}`)),
      priceGrand: null,
    };
  });
}

async function requireAdmin(minRole: StaffRole = "florist") {
  return requireStaff({ minRole });
}

function staffActor(staff: { id: string; name?: string | null; email?: string | null }) {
  const who = staff.name || staff.email || staff.id;
  return `staff:${staff.id}:${who}`;
}

export async function loginAction(formData: FormData) {
  const { authenticateStaff, setStaffSession } = await import("@/lib/admin-auth");
  const email = String(formData.get("email") || "");
  const password = String(formData.get("password") || "");
  const staff = await authenticateStaff(email, password);
  if (!staff) {
    redirect("/admin/login?error=1");
  }
  await setStaffSession(staff.id);
  redirect("/admin");
}

export async function logoutAction() {
  await clearAdminSession();
  redirect("/admin/login");
}

export async function setAdminLocaleAction(formData: FormData) {
  const locale = String(formData.get("locale") || "en");
  const { ADMIN_LOCALE_COOKIE, isAdminLocale } = await import("@/lib/admin-locale");
  const value = isAdminLocale(locale) ? locale : "en";
  const { cookies } = await import("next/headers");
  const jar = await cookies();
  jar.set(ADMIN_LOCALE_COOKIE, value, {
    httpOnly: false,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  const next = String(formData.get("next") || "/admin");
  redirect(next.startsWith("/admin") ? next : "/admin");
}

export async function saveProductAction(formData: FormData) {
  await requireAdmin("manager");

  const id = String(formData.get("id") || "");
  const nameEn = String(formData.get("nameEn") || "").trim();
  const nameVi = String(formData.get("nameVi") || "").trim();
  const nameRu = String(formData.get("nameRu") || "").trim();
  const nameKo = String(formData.get("nameKo") || "").trim();
  const nameZh = String(formData.get("nameZh") || "").trim();
  const productTypeRaw = String(formData.get("productType") || "bouquet").trim();
  const productType = isProductTypeSlug(productTypeRaw)
    ? productTypeRaw
    : "bouquet";
  const usesLadder = productUsesSizeLadder(productType);
  const sizePrices = usesLadder
    ? readBaseSizePrices(formData)
    : { sm: null, md: null, lg: null, grand: null };
  const compareAtsRaw = usesLadder
    ? readCompareAtPrices(formData)
    : { sm: null, md: null, lg: null, grand: null };
  const legacyPrice = Number(formData.get("price") || 0);
  const price = usesLadder
    ? syncListPrice(sizePrices, legacyPrice)
    : Math.round(legacyPrice);
  const compareAts = usesLadder
    ? fillCompareAtsFromSales(sizePrices, compareAtsRaw)
    : compareAtsRaw;
  const compareAtPrice = fillCompareAtFromSale(
    usesLadder ? price : Math.round(legacyPrice),
    parseOptionalVnd(formData.get("compareAtPrice")),
  );
  let slug = String(formData.get("slug") || "").trim() || slugify(nameEn || nameVi);
  const skuRaw = String(formData.get("sku") || "").trim();
  const accent = String(formData.get("accent") || "rose");
  const tagEn = String(formData.get("tagEn") || "Wrapped bouquet");
  const tagVi = String(formData.get("tagVi") || "Bó hoa gói giấy");
  const tagRu = String(formData.get("tagRu") || "");
  const tagKo = String(formData.get("tagKo") || "");
  const tagZh = String(formData.get("tagZh") || "");
  const blurbEn = String(formData.get("blurbEn") || "");
  const blurbVi = String(formData.get("blurbVi") || "");
  const blurbRu = String(formData.get("blurbRu") || "");
  const blurbKo = String(formData.get("blurbKo") || "");
  const blurbZh = String(formData.get("blurbZh") || "");
  const storyEn = String(formData.get("storyEn") || "");
  const storyVi = String(formData.get("storyVi") || "");
  const storyRu = String(formData.get("storyRu") || "");
  const storyKo = String(formData.get("storyKo") || "");
  const storyZh = String(formData.get("storyZh") || "");
  const seoTitleEn = String(formData.get("seoTitleEn") || "");
  const seoTitleVi = String(formData.get("seoTitleVi") || "");
  const seoTitleRu = String(formData.get("seoTitleRu") || "");
  const seoTitleKo = String(formData.get("seoTitleKo") || "");
  const seoTitleZh = String(formData.get("seoTitleZh") || "");
  const seoDescriptionEn = String(formData.get("seoDescriptionEn") || "");
  const seoDescriptionVi = String(formData.get("seoDescriptionVi") || "");
  const seoDescriptionRu = String(formData.get("seoDescriptionRu") || "");
  const seoDescriptionKo = String(formData.get("seoDescriptionKo") || "");
  const seoDescriptionZh = String(formData.get("seoDescriptionZh") || "");
  const imageAltEn = String(formData.get("imageAltEn") || "");
  const imageAltVi = String(formData.get("imageAltVi") || "");
  const imageAltRu = String(formData.get("imageAltRu") || "");
  const imageAltKo = String(formData.get("imageAltKo") || "");
  const imageAltZh = String(formData.get("imageAltZh") || "");
  const contentLocked = formData.get("contentLocked") === "on";
  const sortOrder = Number(formData.get("sortOrder") || 0);
  const published = formData.get("published") === "on";
  const googleShopping = formData.get("googleShopping") === "on";
  const existingImage = String(formData.get("existingImage") || "");

  if (!nameEn || !nameVi || !price || !slug) {
    redirect(id ? `/admin/products/${id}?error=1` : "/admin/products/new?error=1");
  }

  const sizeData = {
    priceSm: sizePrices.sm,
    priceMd: sizePrices.md,
    priceLg: sizePrices.lg,
    priceGrand: null as number | null,
    compareAtPrice,
    compareAtSm: compareAts.sm,
    compareAtMd: compareAts.md,
    compareAtLg: compareAts.lg,
    compareAtGrand: null as number | null,
  };

  let image = existingImage || "/bouquets/shown/w-01.jpg";
  const file = formData.get("image") as File | null;
  if (file && file.size > 0) {
    const bytes = Buffer.from(await file.arrayBuffer());
    const ext = path.extname(file.name || "").toLowerCase() || ".jpg";
    const safeExt = [".jpg", ".jpeg", ".png", ".webp"].includes(ext) ? ext : ".jpg";
    const filename = `${slug}-${Date.now()}${safeExt}`;
    const dir = path.join(process.cwd(), "public", "bouquets", "uploads");
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, filename), bytes);
    image = `/bouquets/uploads/${filename}`;
  }

  const categoryIds = formData
    .getAll("categoryIds")
    .map((value) => String(value).trim())
    .filter(Boolean);
  const attributeIds = formData
    .getAll("attributeIds")
    .map((value) => String(value).trim())
    .filter(Boolean);

  const seoData = {
    seoTitleEn,
    seoTitleVi,
    seoTitleRu,
    seoTitleKo,
    seoTitleZh,
    seoDescriptionEn,
    seoDescriptionVi,
    seoDescriptionRu,
    seoDescriptionKo,
    seoDescriptionZh,
    imageAltEn,
    imageAltVi,
    imageAltRu,
    imageAltKo,
    imageAltZh,
    contentLocked,
    contentSource: "manual" as const,
  };

  const localeCopy = {
    nameEn,
    nameVi,
    nameRu,
    nameKo,
    nameZh,
    tagEn,
    tagVi,
    tagRu,
    tagKo,
    tagZh,
    blurbEn,
    blurbVi,
    blurbRu,
    blurbKo,
    blurbZh,
    storyEn,
    storyVi,
    storyRu,
    storyKo,
    storyZh,
  };

  let productId = id;

  if (id) {
    const current = await prisma.product.findUnique({ where: { id } });
    if (!current) redirect("/admin/products");
    if (slug !== current.slug) {
      const clash = await prisma.product.findUnique({ where: { slug } });
      if (clash) slug = `${slug}-${Date.now().toString(36)}`;
    }
    const sku = await resolveUniqueSku({
      raw: skuRaw || current.sku || "",
      slug,
      id,
      sourceKey: current.sourceKey,
      taken: async (candidate) => {
        const row = await prisma.product.findUnique({
          where: { sku: candidate },
          select: { id: true },
        });
        return Boolean(row && row.id !== id);
      },
    });
    await prisma.product.update({
      where: { id },
      data: {
        slug,
        sku,
        price,
        productType,
        ...sizeData,
        image,
        accent,
        ...localeCopy,
        ...seoData,
        sortOrder,
        published,
        googleShopping,
      },
    });
  } else {
    const clash = await prisma.product.findUnique({ where: { slug } });
    if (clash) slug = `${slug}-${Date.now().toString(36)}`;
    const sku = await resolveUniqueSku({
      raw: skuRaw,
      slug,
      taken: async (candidate) => {
        const row = await prisma.product.findUnique({
          where: { sku: candidate },
          select: { id: true },
        });
        return Boolean(row);
      },
    });
    const created = await prisma.product.create({
      data: {
        slug,
        sku,
        price,
        productType,
        ...sizeData,
        image,
        accent,
        ...localeCopy,
        ...seoData,
        sortOrder,
        published,
        googleShopping,
      },
    });
    productId = created.id;
  }

  if (productId) {
    await prisma.productCategory.deleteMany({ where: { productId } });
    if (categoryIds.length) {
      await prisma.productCategory.createMany({
        data: categoryIds.map((categoryId) => ({ productId, categoryId })),
      });
    }
    await prisma.productAttribute.deleteMany({ where: { productId } });
    if (attributeIds.length) {
      await prisma.productAttribute.createMany({
        data: attributeIds.map((attributeId) => ({
          productId,
          attributeId,
          confidence: 1,
        })),
      });
    }
    const cityStock = scrubUnderpricedCityWrites(
      await readCityStockFromForm(formData),
      {
        price,
        priceSm: sizeData.priceSm,
        priceMd: sizeData.priceMd,
        priceLg: sizeData.priceLg,
      },
      usesLadder,
    );
    if (cityStock.length) {
      await upsertProductCityStock(productId, cityStock);
    }
  }

  revalidatePath("/");
  revalidatePath("/en");
  revalidatePath("/vi");
  revalidatePath("/en/shop");
  revalidatePath("/vi/shop");
  bumpShopCatalogCache(slug);
  // Back to the list on the same product so the admin can continue to the next row.
  const focusId = productId || id;
  if (focusId) {
    bulkRedirect(formData, { saved: "1", focus: focusId });
  }
  redirect("/admin/products?saved=1");
}

/** Quick inline save of size/sale prices + city sell flags from the list. */
export async function quickSaveProductCityPricesAction(formData: FormData) {
  await requireAdmin("manager");
  const id = String(formData.get("id") || "");
  if (!id) redirect("/admin/products");

  const current = await prisma.product.findUnique({ where: { id } });
  if (!current) redirect("/admin/products");

  const usesLadder = productUsesSizeLadder(current.productType);
  const sizePrices = usesLadder
    ? readBaseSizePrices(formData)
    : { sm: null, md: null, lg: null, grand: null };
  const compareAtsRaw = usesLadder
    ? readCompareAtPrices(formData)
    : { sm: null, md: null, lg: null, grand: null };
  const legacyPrice = Number(formData.get("price") || current.price || 0);
  const price = usesLadder
    ? syncListPrice(sizePrices, legacyPrice)
    : Math.round(legacyPrice);
  if (!price || !Number.isFinite(price)) {
    bulkRedirect(formData, { error: "price", focus: id });
  }
  const compareAts = usesLadder
    ? fillCompareAtsFromSales(sizePrices, compareAtsRaw)
    : compareAtsRaw;
  const compareAtPrice = fillCompareAtFromSale(
    Math.round(price),
    parseOptionalVnd(formData.get("compareAtPrice")),
  );

  await prisma.product.update({
    where: { id },
    data: {
      price: Math.round(price),
      priceSm: sizePrices.sm,
      priceMd: sizePrices.md,
      priceLg: sizePrices.lg,
      priceGrand: null,
      compareAtPrice,
      compareAtSm: compareAts.sm,
      compareAtMd: compareAts.md,
      compareAtLg: compareAts.lg,
      compareAtGrand: null,
    },
  });

  // List form only posts sell toggles — keep existing city amounts, then drop
  // any that still undercut the new network Sale (checkout would charge those).
  const cities = await listCitiesForPricing();
  const existing = await prisma.productCityAvailability.findMany({
    where: { productId: id },
    include: { city: { select: { slug: true } } },
  });
  const bySlug = new Map(existing.map((row) => [row.city.slug, row]));
  const cityStock = scrubUnderpricedCityWrites(
    cities.map((city) => {
      const prev = bySlug.get(city.slug);
      return {
        cityId: city.id,
        available: formData.get(`cityAvailable_${city.slug}`) === "on",
        priceOverride: prev?.priceOverride ?? null,
        priceSm: prev?.priceSm ?? null,
        priceMd: prev?.priceMd ?? null,
        priceLg: prev?.priceLg ?? null,
        priceGrand: null,
      };
    }),
    {
      price: Math.round(price),
      priceSm: sizePrices.sm,
      priceMd: sizePrices.md,
      priceLg: sizePrices.lg,
    },
    usesLadder,
  );
  if (cityStock.length) {
    await upsertProductCityStock(id, cityStock);
  }

  revalidatePath("/");
  revalidatePath("/en/shop");
  revalidatePath("/vi/shop");
  bumpShopCatalogCache(current.slug);
  // Keep filters and jump back to this product — do not dump the admin at list top.
  bulkRedirect(formData, { saved: "1", focus: id });
}

/** Clear city Sale cells that still undercut network Sale (post price-raise repair). */
export async function bulkScrubUnderpricedCityPricesAction(formData: FormData) {
  await requireAdmin("manager");
  const count = await scrubAllUnderpricedCityPrices();
  revalidatePath("/");
  revalidatePath("/en/shop");
  revalidatePath("/vi/shop");
  bumpShopCatalogCache();
  bulkRedirect(formData, { bulk: "city-scrub", n: String(count) });
}

export async function bulkSetAbsolutePricesAction(formData: FormData) {
  await requireAdmin("manager");
  const scope = readBulkScope(formData);
  const sm = Number(formData.get("bulkSm") || 0);
  const md = Number(formData.get("bulkMd") || 0);
  const lg = Number(formData.get("bulkLg") || 0);
  if (![sm, md, lg].every((v) => v > 0 && Number.isFinite(v))) {
    bulkRedirect(formData, { error: "bulk" });
  }
  // Always bouquets — S/M/L must never touch baskets/stands.
  const count = await bulkSetAbsoluteSizePrices({
    sm,
    md,
    lg,
    scope,
    productType: "bouquet",
    clearWas: formData.get("clearWas") === "on",
    clearCitySizeOverrides: formData.get("clearCityOverrides") !== "off",
  });
  revalidatePath("/");
  revalidatePath("/en/shop");
  revalidatePath("/vi/shop");
  bumpShopCatalogCache();
  bulkRedirect(formData, { bulk: "absolute", n: String(count) });
}

export async function bulkSetFixedPriceAction(formData: FormData) {
  await requireAdmin("manager");
  const scope = readBulkScope(formData);
  const productType = readBulkTypeScope(formData);
  const price = Number(formData.get("bulkFixedPrice") || 0);
  if (
    productType === "all" ||
    productUsesSizeLadder(productType) ||
    !(price > 0 && Number.isFinite(price))
  ) {
    bulkRedirect(formData, { error: "bulk" });
  }
  // Narrowed: not "all" and not ladder type after the guard above.
  const fixedType = productType as Exclude<BulkTypeScope, "all">;
  const count = await bulkSetAbsoluteFixedPrice({
    price,
    scope,
    productType: fixedType,
    clearWas: formData.get("clearWas") === "on",
    clearCityOverrides: formData.get("clearCityOverrides") !== "off",
  });
  revalidatePath("/");
  revalidatePath("/en/shop");
  revalidatePath("/vi/shop");
  bumpShopCatalogCache();
  bulkRedirect(formData, { bulk: "fixed", n: String(count) });
}

export async function bulkMarkupPricesAction(formData: FormData) {
  await requireAdmin("manager");
  const scope = readBulkScope(formData);
  const productType = readBulkTypeScope(formData);
  const percent = Number(formData.get("markupPercent") || 0);
  if (!Number.isFinite(percent) || percent === 0) {
    bulkRedirect(formData, { error: "bulk" });
  }
  const count = await bulkApplyMarkupPercent({ percent, scope, productType });
  revalidatePath("/");
  revalidatePath("/en/shop");
  revalidatePath("/vi/shop");
  bumpShopCatalogCache();
  bulkRedirect(formData, { bulk: "markup", n: String(count) });
}

export async function bulkDiscountPricesAction(formData: FormData) {
  await requireAdmin("manager");
  const scope = readBulkScope(formData);
  const productType = readBulkTypeScope(formData);
  const percent = Number(formData.get("discountPercent") || 0);
  if (!Number.isFinite(percent) || percent <= 0 || percent >= 100) {
    bulkRedirect(formData, { error: "bulk" });
  }
  const count = await bulkApplyDiscountPercent({ percent, scope, productType });
  revalidatePath("/");
  revalidatePath("/en/shop");
  revalidatePath("/vi/shop");
  bumpShopCatalogCache();
  bulkRedirect(formData, { bulk: "discount", n: String(count) });
}

export async function bulkClearDiscountsAction(formData: FormData) {
  await requireAdmin("manager");
  // Explicit checkbox + browser confirm — Reset ends markup and discount together.
  if (formData.get("confirmReset") !== "1") {
    bulkRedirect(formData, { error: "bulk" });
  }
  const scope = readBulkScope(formData);
  const productType = readBulkTypeScope(formData);
  const count = await bulkClearDiscounts({ scope, productType });
  revalidatePath("/");
  revalidatePath("/en/shop");
  revalidatePath("/vi/shop");
  bumpShopCatalogCache();
  bulkRedirect(formData, { bulk: "clear", n: String(count) });
}

export async function deleteProductAction(formData: FormData) {
  await requireAdmin("manager");
  const id = String(formData.get("id") || "");
  const focusAfter = String(formData.get("focusAfter") || "").trim();
  if (id) {
    await prisma.product.delete({ where: { id } });
  }
  revalidatePath("/en/shop");
  revalidatePath("/vi/shop");
  bumpShopCatalogCache();
  // Keep filters and land near the deleted row (neighbor), not list top.
  bulkRedirect(formData, focusAfter ? { focus: focusAfter } : {});
}

export async function deleteCustomerAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") || "");
  const q = String(formData.get("returnQ") || "").trim();
  if (id) {
    // Orders keep history: customerId becomes null (onDelete: SetNull).
    await prisma.customer.delete({ where: { id } });
  }
  const params = new URLSearchParams({ deleted: "1" });
  if (q) params.set("q", q);
  redirect(`/admin/customers?${params.toString()}`);
}

export async function updateOrderStatusAction(formData: FormData) {
  const staff = await requireAdmin("florist");
  const id = String(formData.get("id") || "");
  const status = String(formData.get("status") || "new");
  if (id) {
    const order = await prisma.order.findUnique({
      where: { id },
      include: { branch: { include: { city: true } } },
    });
    if (!order || !orderMatchesCityScope(staff.cityScope, order)) {
      redirect("/admin/orders?denied=city");
    }
    await prisma.order.update({ where: { id }, data: { status } });
  }
  redirect("/admin/orders");
}

export async function updateInquiryStatusAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") || "");
  const status = String(formData.get("status") || "new");
  if (id) {
    await prisma.inquiry.update({ where: { id }, data: { status } });
  }
  redirect("/admin/inquiries");
}

export async function saveDeliverySettingsAction(formData: FormData) {
  await requireAdmin("manager");

  const citySlug =
    String(formData.get("citySlug") || "").trim() === "dalat"
      ? "dalat"
      : "danang";
  const studioName = String(formData.get("studioName") || citySlug).trim();
  const includedKm = Number(formData.get("includedKm") || 8);
  const baseFee = Number(formData.get("baseFee") || 30000);
  const midKm = Number(formData.get("midKm") || 20);
  const midFee = Number(formData.get("midFee") || 60000);
  const maxKm = Number(formData.get("maxKm") || 45);
  const maxFee = Number(formData.get("maxFee") || 120000);

  await prisma.deliverySettings.upsert({
    where: { id: citySlug },
    update: {
      studioName,
      includedKm,
      baseFee,
      midKm,
      midFee,
      maxKm,
      maxFee,
    },
    create: {
      id: citySlug,
      studioName,
      includedKm,
      baseFee,
      midKm,
      midFee,
      maxKm,
      maxFee,
    },
  });

  revalidatePath("/en/delivery");
  revalidatePath("/vi/delivery");
  revalidatePath("/en/checkout");
  revalidatePath("/vi/checkout");
  redirect(`/admin/delivery?city=${citySlug}&saved=1`);
}

export async function saveDeliveryZoneAction(formData: FormData) {
  await requireAdmin("manager");

  const id = String(formData.get("id") || "");
  const citySlug =
    String(formData.get("citySlug") || "").trim() === "dalat"
      ? "dalat"
      : "danang";
  const nameEn = String(formData.get("nameEn") || "").trim();
  const nameVi = String(formData.get("nameVi") || "").trim();
  const km = Number(formData.get("km") || 0);
  const sortOrder = Number(formData.get("sortOrder") || 0);
  const noteEn = String(formData.get("noteEn") || "").trim();
  const noteVi = String(formData.get("noteVi") || "").trim();
  const quoteOnly = formData.get("quoteOnly") === "on";
  const active = formData.get("active") === "on";

  if (!nameEn || !nameVi) {
    redirect(`/admin/delivery?city=${citySlug}&error=1`);
  }

  if (id) {
    await prisma.deliveryZone.update({
      where: { id },
      data: {
        citySlug,
        nameEn,
        nameVi,
        km,
        sortOrder,
        noteEn,
        noteVi,
        quoteOnly,
        active,
      },
    });
  } else {
    await prisma.deliveryZone.create({
      data: {
        citySlug,
        nameEn,
        nameVi,
        km,
        sortOrder,
        noteEn,
        noteVi,
        quoteOnly,
        active,
      },
    });
  }

  revalidatePath("/en/delivery");
  revalidatePath("/vi/delivery");
  revalidatePath("/en/checkout");
  revalidatePath("/vi/checkout");
  redirect(`/admin/delivery?city=${citySlug}&zones=1`);
}

export async function deleteDeliveryZoneAction(formData: FormData) {
  await requireAdmin("manager");
  const id = String(formData.get("id") || "");
  const citySlug =
    String(formData.get("citySlug") || "").trim() === "dalat"
      ? "dalat"
      : "danang";
  if (id) {
    await prisma.deliveryZone.delete({ where: { id } });
  }
  revalidatePath("/en/delivery");
  revalidatePath("/vi/delivery");
  revalidatePath("/en/checkout");
  revalidatePath("/vi/checkout");
  redirect(`/admin/delivery?city=${citySlug}&zones=1`);
}

export async function saveAddonAction(formData: FormData) {
  await requireAdmin("manager");

  const id = String(formData.get("id") || "");
  const kind = String(formData.get("kind") || "extra") === "partner" ? "partner" : "extra";
  const nameEn = String(formData.get("nameEn") || "").trim();
  const nameVi = String(formData.get("nameVi") || "").trim();
  let slug = String(formData.get("slug") || "").trim() || makeAddonSlug(nameEn || nameVi);
  const descriptionEn = String(formData.get("descriptionEn") || "").trim();
  const descriptionVi = String(formData.get("descriptionVi") || "").trim();
  const price = Number(formData.get("price") || 0);
  const sortOrder = Number(formData.get("sortOrder") || 0);
  const requiresNote = formData.get("requiresNote") === "on";
  const active = formData.get("active") === "on";
  const partnerName = String(formData.get("partnerName") || "").trim();
  const partnerCategory = String(formData.get("partnerCategory") || "").trim();
  const commissionPercent = Number(formData.get("commissionPercent") || 0);
  const validityDays = Math.max(
    1,
    Number(formData.get("validityDays") || 90) || 90,
  );
  const existingImage = String(formData.get("existingImage") || "");

  if (!nameEn || !nameVi || price < 0) {
    redirect("/admin/addons?error=1");
  }

  let image = existingImage;
  const file = formData.get("image") as File | null;
  if (file && file.size > 0) {
    const bytes = Buffer.from(await file.arrayBuffer());
    const ext = path.extname(file.name || "").toLowerCase() || ".jpg";
    const safeExt = [".jpg", ".jpeg", ".png", ".webp"].includes(ext) ? ext : ".jpg";
    const filename = `${slug}-${Date.now()}${safeExt}`;
    const dir = path.join(process.cwd(), "public", "bouquets", "uploads");
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, filename), bytes);
    image = `/bouquets/uploads/${filename}`;
  }

  const data = {
    slug,
    kind,
    nameEn,
    nameVi,
    descriptionEn,
    descriptionVi,
    price,
    image,
    requiresNote,
    active,
    sortOrder,
    partnerName: kind === "partner" ? partnerName : "",
    partnerCategory: kind === "partner" ? partnerCategory : "",
    commissionPercent: kind === "partner" ? commissionPercent : 0,
    validityDays: kind === "partner" ? validityDays : 90,
  };

  if (id) {
    const current = await prisma.addon.findUnique({ where: { id } });
    if (!current) redirect("/admin/addons");
    if (slug !== current.slug) {
      const clash = await prisma.addon.findUnique({ where: { slug } });
      if (clash) slug = `${slug}-${Date.now().toString(36)}`;
      data.slug = slug;
    }
    await prisma.addon.update({ where: { id }, data });
  } else {
    const clash = await prisma.addon.findUnique({ where: { slug } });
    if (clash) {
      data.slug = `${slug}-${Date.now().toString(36)}`;
    }
    await prisma.addon.create({ data });
  }

  revalidatePath("/en/shop");
  revalidatePath("/vi/shop");
  bumpShopCatalogCache();
  redirect("/admin/addons?saved=1");
}

export async function deleteAddonAction(formData: FormData) {
  await requireAdmin("manager");
  const id = String(formData.get("id") || "");
  if (id) {
    await prisma.addon.delete({ where: { id } });
  }
  revalidatePath("/en/shop");
  revalidatePath("/vi/shop");
  bumpShopCatalogCache();
  redirect("/admin/addons?saved=1");
}

export async function redeemVoucherAdminAction(formData: FormData) {
  await requireAdmin();
  const code = String(formData.get("code") || "").trim();
  const { redeemVoucher } = await import("@/lib/vouchers");
  const result = await redeemVoucher(code);
  revalidatePath("/admin/vouchers");
  revalidatePath("/admin/orders");
  if (!result.ok) {
    redirect(`/admin/vouchers?error=${result.error}`);
  }
  redirect("/admin/vouchers?redeemed=1");
}

export async function createStudioOrderAction(formData: FormData) {
  const staff = await requireAdmin("florist");

  const {
    allocateSaleCode,
    parseStudioLines,
  } = await import("@/lib/studio-orders");
  const { makeOrderReference } = await import("@/lib/orders");

  const createNonce = String(formData.get("createNonce") || "").trim();
  if (createNonce) {
    const existing = await prisma.order.findUnique({
      where: { createNonce },
      select: { saleCode: true, reference: true },
    });
    if (existing) {
      const created = existing.saleCode || existing.reference;
      redirect(
        `/admin/orders?created=${encodeURIComponent(created)}&dup=1`,
      );
    }
  }

  const branchId = String(formData.get("branchId") || "").trim();
  const customerName = String(formData.get("customerName") || "").trim();
  const phone = String(formData.get("phone") || "").trim();
  const recipientName = String(formData.get("recipientName") || "").trim();
  const recipientPhone = String(formData.get("recipientPhone") || "").trim();
  const fulfillment =
    String(formData.get("fulfillment") || "delivery") === "pickup"
      ? "pickup"
      : "delivery";
  const address = String(formData.get("address") || "").trim();
  const deliveryDate = String(formData.get("deliveryDate") || "").trim();
  const deliveryTime = String(formData.get("deliveryTime") || "").trim();
  const cardMessage = String(formData.get("cardMessage") || "").trim();
  const notes = String(formData.get("notes") || "").trim();
  const emailRaw = String(formData.get("email") || "").trim().toLowerCase();
  const email =
    emailRaw && emailRaw.includes("@") ? emailRaw : null;
  const paymentStatusRaw = String(formData.get("paymentStatus") || "unpaid");
  const paymentStatus = ["unpaid", "deposit", "paid", "cod"].includes(
    paymentStatusRaw,
  )
    ? paymentStatusRaw
    : "unpaid";
  const depositAmount = Math.max(
    0,
    Math.round(Number(formData.get("depositAmount") || 0) || 0),
  );
  const deliveryFee = Math.max(
    0,
    Math.round(Number(formData.get("deliveryFee") || 0) || 0),
  );

  const structuredNames = formData.getAll("lineName").map((v) => String(v).trim());
  const structuredQty = formData.getAll("lineQty").map((v) => String(v).trim());
  const structuredPrice = formData
    .getAll("linePrice")
    .map((v) => String(v).trim());
  const structuredLines: { name: string; qty: number; price: number }[] = [];
  for (let i = 0; i < structuredNames.length; i++) {
    const name = structuredNames[i];
    if (!name) continue;
    const qty = Math.max(1, Number(structuredQty[i]) || 1);
    const price = Math.max(0, Math.round(Number(structuredPrice[i]) || 0));
    if (!price) continue;
    structuredLines.push({ name, qty, price });
  }
  const extraLines = parseStudioLines(String(formData.get("lines") || ""));
  const lines = [...structuredLines, ...extraLines];

  const branch = branchId
    ? await prisma.branch.findUnique({
        where: { id: branchId },
        include: { city: true },
      })
    : null;

  if (
    !branch ||
    !customerName ||
    !lines.length ||
    (fulfillment === "delivery" && !address)
  ) {
    redirect("/admin/orders/new?error=1");
  }
  if (
    staff.cityScope !== "both" &&
    branch.city.slug !== staff.cityScope
  ) {
    redirect("/admin/orders/new?denied=city");
  }

  const subtotal = lines.reduce((sum, line) => sum + line.qty * line.price, 0);
  const fee = fulfillment === "delivery" ? deliveryFee : 0;
  const deliveryTotal = subtotal + fee;
  const saleCode = await allocateSaleCode(branch.slug);
  const reference = makeOrderReference();
  const zone =
    fulfillment === "pickup"
      ? `pickup:${branch.city.slug}`
      : `studio:${branch.city.slug}`;

  const orderAddress =
    fulfillment === "pickup"
      ? branch.addressVi || branch.addressEn || "Pickup at studio"
      : address || "—";

  const { upsertBuyerCustomer } = await import("@/lib/customer-identity");
  const customerId = await upsertBuyerCustomer({
    name: customerName,
    phone: phone || null,
    email,
    address: orderAddress,
    preferredLocale: "vi",
  });

  let order;
  try {
    order = await prisma.order.create({
      data: {
        reference,
        saleCode,
        source: "studio",
        branchId: branch.id,
        locale: "vi",
        customerName,
        phone: phone || "—",
        email: email || undefined,
        customerId: customerId || undefined,
        zone,
        deliveryFee: fee || null,
        address: orderAddress,
        deliveryDate: deliveryDate || null,
        deliveryTime: deliveryTime || null,
        fulfillment,
        notes: notes || null,
        recipientName: recipientName || null,
        recipientPhone: recipientPhone || null,
        cardMessage: cardMessage || null,
        subtotal,
        deliveryTotal,
        paymentStatus,
        depositAmount: paymentStatus === "deposit" ? depositAmount : 0,
        status: "new",
        createNonce: createNonce || undefined,
        statusHistory: {
          create: {
            fromStatus: null,
            toStatus: "new",
            note: "Order created",
            actor: staffActor(staff),
          },
        },
        payments:
          paymentStatus === "unpaid"
            ? undefined
            : {
                create: {
                  kind:
                    paymentStatus === "deposit"
                      ? "deposit"
                      : paymentStatus === "cod"
                        ? "cod"
                        : "full",
                  method: paymentStatus === "cod" ? "cash" : "other",
                  amount:
                    paymentStatus === "deposit"
                      ? depositAmount
                      : paymentStatus === "paid"
                        ? deliveryTotal
                        : deliveryTotal,
                  seenAt: new Date(),
                  note: "Recorded at create",
                },
              },
      },
    });
  } catch (error) {
    // Race: two submits with the same nonce — return the first order.
    if (createNonce) {
      const existing = await prisma.order.findUnique({
        where: { createNonce },
        select: { saleCode: true, reference: true },
      });
      if (existing) {
        const created = existing.saleCode || existing.reference;
        redirect(
          `/admin/orders?created=${encodeURIComponent(created)}&dup=1`,
        );
      }
    }
    throw error;
  }

  const {
    looksLikeStudioPhoto,
    saveStudioOrderPhoto,
  } = await import("@/lib/studio-order-photos");

  const photoCounts = await Promise.all(
    lines.map(async (line, lineIndex) => {
      const files = formData
        .getAll(`linePhotos_${lineIndex}`)
        .flatMap((value) => {
          if (typeof value === "string") return [];
          if (!(value instanceof Blob) || value.size <= 0) return [];
          return [value as Blob];
        })
        .slice(0, 4);

      let attached = 0;
      let savedCount = 0;

      const savedResults = await Promise.all(
        files.map(async (file, i) => {
          const filenameHint =
            typeof File !== "undefined" && file instanceof File
              ? file.name
              : `photo-${i + 1}.jpg`;
          attached += 1;
          if (
            !looksLikeStudioPhoto({
              type: file.type,
              name: filenameHint,
              size: file.size,
            })
          ) {
            return null;
          }
          const saved = await saveStudioOrderPhoto({
            bytes: Buffer.from(await file.arrayBuffer()),
            orderId: order.id,
            lineIndex,
            photoIndex: i,
            mime: file.type,
            filenameHint,
          });
          if (!saved) return null;
          savedCount += 1;
          return { ...saved, sortOrder: i };
        }),
      );

      const mediaCreates = savedResults.filter(
        (row): row is { url: string; mime: string; sortOrder: number } =>
          Boolean(row),
      );
      const primaryImage = mediaCreates[0]?.url || "";

      const item = await prisma.orderItem.create({
        data: {
          orderId: order.id,
          slug: `studio-line-${lineIndex + 1}`,
          name: line.name,
          price: line.price,
          qty: line.qty,
          image: primaryImage,
          kind: "studio",
        },
      });

      if (mediaCreates.length) {
        await prisma.orderMedia.createMany({
          data: mediaCreates.map((m) => ({
            orderId: order.id,
            orderItemId: item.id,
            url: m.url,
            mime: m.mime,
            sortOrder: m.sortOrder,
          })),
        });
      }

      return { attached, saved: savedCount };
    }),
  );

  const attachedPhotos = photoCounts.reduce((sum, row) => sum + row.attached, 0);
  const savedPhotos = photoCounts.reduce((sum, row) => sum + row.saved, 0);

  // Must await before redirect — fire-and-forget is killed when the action returns.
  try {
    const { notifyStaffNewOrderPush } = await import("@/lib/staff-push");
    await notifyStaffNewOrderPush({
      orderId: order.id,
      reference: order.reference,
      saleCode: order.saleCode,
      customerName: order.customerName,
      citySlug: branch.city.slug,
      source: "studio",
      fulfillment: order.fulfillment,
      total: order.deliveryTotal,
      deliveryDate: order.deliveryDate,
      deliveryTime: order.deliveryTime,
    });
  } catch (error) {
    console.error("[studio-order] staff push failed", error);
  }

  try {
    const { notifyOrderEmails } = await import("@/lib/mail/order-notify");
    await notifyOrderEmails({
      locale: "vi",
      reference: order.saleCode || order.reference,
      orderId: order.id,
      customerName: order.customerName,
      phone: order.phone,
      email: order.email,
      address: order.address,
      zone: order.zone,
      citySlug: branch.city.slug,
      deliveryDate: order.deliveryDate,
      deliveryTime: order.deliveryTime,
      notes: order.notes,
      fulfillment: order.fulfillment,
      paymentMethod: paymentStatus,
      recipientName: order.recipientName,
      recipientPhone: order.recipientPhone,
      cardMessage: order.cardMessage,
      subtotal: order.subtotal,
      deliveryFee: order.deliveryFee,
      deliveryTotal: order.deliveryTotal,
      items: lines.map((line) => ({
        name: line.name,
        qty: line.qty,
        price: line.price,
      })),
    });
  } catch (error) {
    console.error("[studio-order] notify emails failed", error);
  }

  await writeStaffAudit({
    staff,
    action: "order.create",
    entityType: "order",
    entityId: order.id,
    summary: `Created order ${order.saleCode || order.reference}`,
    meta: {
      saleCode: order.saleCode,
      reference: order.reference,
      source: "studio",
      city: branch.city.slug,
      total: order.deliveryTotal,
    },
  });

  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${order.id}`);
  const created = order.saleCode || order.reference;
  if (attachedPhotos > 0 && savedPhotos === 0) {
    redirect(
      `/admin/orders?created=${encodeURIComponent(created)}&photoError=1`,
    );
  }
  if (attachedPhotos > savedPhotos) {
    redirect(
      `/admin/orders?created=${encodeURIComponent(created)}&photoPartial=1`,
    );
  }
  redirect(`/admin/orders?created=${encodeURIComponent(created)}`);
}

function studioOrdersReturnPath(
  formData: FormData,
  extra?: Record<string, string>,
) {
  const params = new URLSearchParams();
  const day = String(formData.get("day") || "").trim();
  const status = String(formData.get("status") || "").trim();
  if (day) params.set("day", day);
  if (status) params.set("status", status);
  if (extra) {
    for (const [key, value] of Object.entries(extra)) {
      if (value) params.set(key, value);
    }
  }
  const q = params.toString();
  return q ? `/admin/orders?${q}` : "/admin/orders";
}

export async function advanceStudioOrderAction(formData: FormData) {
  const staff = await requireAdmin("florist");
  const studio = await import("@/lib/studio-orders");

  const id = String(formData.get("id") || "");
  if (!id) redirect("/admin/orders");

  const order = await prisma.order.findUnique({
    where: { id },
    include: { branch: { include: { city: true } } },
  });
  if (
    !order ||
    order.source !== "studio" ||
    !orderMatchesCityScope(staff.cityScope, order)
  ) {
    redirect("/admin/orders");
  }

  const current = order.status as (typeof studio.STUDIO_STATUSES)[number];
  const next = studio.STUDIO_NEXT[current];
  if (!next) {
    redirect(studioOrdersReturnPath(formData));
  }

  if (next === "making" && !studio.canStartMaking(order.paymentStatus)) {
    redirect(studioOrdersReturnPath(formData, { needPayment: "1" }));
  }

  await prisma.$transaction([
    prisma.order.update({
      where: { id },
      data: {
        status: next,
        version: { increment: 1 },
        ...(order.acknowledgedAt ? {} : { acknowledgedAt: new Date() }),
      },
    }),
    prisma.orderStatusHistory.create({
      data: {
        orderId: id,
        fromStatus: current,
        toStatus: next,
        actor: staffActor(staff),
      },
    }),
  ]);

  await writeStaffAudit({
    staff,
    action: "order.status",
    entityType: "order",
    entityId: id,
    summary: `Status ${current} → ${next}`,
    meta: { from: current, to: next, source: "studio" },
  });

  if (order.email && (next === "ready" || next === "cancelled")) {
    try {
      const { notifyOrderStatusEmail } = await import(
        "@/lib/mail/order-notify"
      );
      await notifyOrderStatusEmail({
        orderId: order.id,
        reference: order.saleCode || order.reference,
        locale: order.locale === "en" ? "en" : "vi",
        status:
          next === "cancelled"
            ? "cancelled"
            : order.fulfillment === "pickup"
              ? "ready_pickup"
              : "ready_ship",
        customerName: order.customerName,
        email: order.email,
        citySlug: order.branch?.city.slug || null,
      });
    } catch (error) {
      console.error("[studio-order] status email failed", error);
    }
  }

  revalidatePath("/admin/orders");
  redirect(studioOrdersReturnPath(formData));
}

export async function markStudioPaymentAction(formData: FormData) {
  const staff = await requireAdmin("florist");
  const id = String(formData.get("id") || "");
  const amount = Math.max(0, Math.round(Number(formData.get("amount") || 0) || 0));
  const returnTo = String(formData.get("returnTo") || "").trim();

  if (!id) redirect("/admin/orders");
  const order = await prisma.order.findUnique({
    where: { id },
    include: { branch: { include: { city: true } } },
  });
  if (
    !order ||
    order.source !== "studio" ||
    !orderMatchesCityScope(staff.cityScope, order)
  ) {
    redirect("/admin/orders");
  }
  if (order.paymentStatus === "paid") {
    redirect(`/admin/orders/${id}?saved=1`);
  }

  const studio = await import("@/lib/studio-orders");
  const previousDeposit =
    order.paymentStatus === "deposit" ? order.depositAmount : 0;
  const resolved = studio.resolveStudioPayment({
    deliveryTotal: order.deliveryTotal,
    amountReceivedNow: amount,
    previousDeposit,
  });
  if (!resolved.ok) {
    redirect(`/admin/orders/${id}?payError=1`);
  }

  const paymentStatus = resolved.paymentStatus;
  const depositAmount = resolved.depositAmount;

  await prisma.$transaction([
    prisma.order.update({
      where: { id },
      data: {
        paymentStatus,
        depositAmount: paymentStatus === "deposit" ? depositAmount : order.depositAmount,
        // Deposit or paid → production queue (Waiting)
        acknowledgedAt: order.acknowledgedAt || new Date(),
        version: { increment: 1 },
      },
    }),
    prisma.orderPayment.create({
      data: {
        orderId: id,
        kind: paymentStatus === "deposit" ? "deposit" : "full",
        method: "other",
        amount: resolved.thisPayment || amount,
        seenAt: new Date(),
        note:
          paymentStatus === "deposit"
            ? `Deposit received ${resolved.thisPayment}; remain ${resolved.remain}`
            : "Marked paid by admin",
      },
    }),
    prisma.orderStatusHistory.create({
      data: {
        orderId: id,
        fromStatus: order.status,
        toStatus: order.status,
        note: `payment:${paymentStatus}:received=${resolved.thisPayment}:remain=${resolved.remain}`,
        actor: staffActor(staff),
      },
    }),
  ]);

  await writeStaffAudit({
    staff,
    action: "order.payment",
    entityType: "order",
    entityId: id,
    summary: `Marked payment ${paymentStatus} (+${resolved.thisPayment}, remain ${resolved.remain})`,
    meta: {
      paymentStatus,
      depositAmount,
      received: resolved.thisPayment,
      remain: resolved.remain,
    },
  });

  try {
    const citySlug = order.branch?.city.slug || null;
    const {
      notifyStudioPaymentConfirmed,
    } = await import("@/lib/mail/order-notify");
    const {
      notifyStaffPaymentPush,
    } = await import("@/lib/staff-push");
    await notifyStudioPaymentConfirmed({
      orderId: order.id,
      reference: order.saleCode || order.reference,
      customerName: order.customerName,
      phone: order.phone,
      amount: resolved.thisPayment || amount,
      citySlug,
      fulfillment: order.fulfillment,
      advancedTo:
        paymentStatus === "paid"
          ? "paid"
          : `deposit remain ${resolved.remain}`,
      locale: "vi",
      paymentStatus,
      remain: resolved.remain,
      total: order.deliveryTotal,
    });
    await notifyStaffPaymentPush({
      orderId: order.id,
      reference: order.reference,
      saleCode: order.saleCode,
      customerName: order.customerName,
      citySlug,
      paymentStatus,
      amount: resolved.thisPayment || amount,
      total: order.deliveryTotal,
      remain: resolved.remain,
    });
  } catch (error) {
    console.error("[studio-order] payment notify failed", error);
  }

  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${id}`);
  if (returnTo.startsWith("/admin/orders/")) {
    redirect(`${returnTo}?saved=1`);
  }
  redirect(studioOrdersReturnPath(formData));
}

/** Set studio order status from the unified order detail page. */
function adminOrdersReturnTo(formData: FormData, fallback: string) {
  const returnTo = String(formData.get("returnTo") || "").trim();
  if (returnTo.startsWith("/admin/orders")) return returnTo;
  return fallback;
}

function withQueryFlag(path: string, flag: string) {
  return path.includes("?") ? `${path}&${flag}` : `${path}?${flag}`;
}

export async function setStudioOrderStatusAction(formData: FormData) {
  const staff = await requireAdmin("florist");
  const studio = await import("@/lib/studio-orders");

  const id = String(formData.get("id") || "").trim();
  const statusRaw = String(formData.get("status") || "").trim();
  if (!id) redirect("/admin/orders");
  const returnTo = adminOrdersReturnTo(formData, `/admin/orders/${id}`);

  const order = await prisma.order.findUnique({
    where: { id },
    include: { branch: { include: { city: true } } },
  });
  if (
    !order ||
    order.source !== "studio" ||
    !orderMatchesCityScope(staff.cityScope, order)
  ) {
    redirect(id ? `/admin/orders` : "/admin/orders");
  }

  const status = (
    studio.STUDIO_STATUSES as readonly string[]
  ).includes(statusRaw)
    ? statusRaw
    : order.status;

  if (
    status === "making" &&
    !studio.canStartMaking(order.paymentStatus) &&
    order.status !== "making"
  ) {
    redirect(withQueryFlag(returnTo, "err=payment"));
  }

  if (status !== order.status) {
    await prisma.$transaction([
      prisma.order.update({
        where: { id },
        data: {
          status,
          version: { increment: 1 },
          ...(order.acknowledgedAt
            ? {}
            : { acknowledgedAt: new Date() }),
        },
      }),
      prisma.orderStatusHistory.create({
        data: {
          orderId: id,
          fromStatus: order.status,
          toStatus: status,
          actor: staffActor(staff),
        },
      }),
    ]);

    await writeStaffAudit({
      staff,
      action: "order.status",
      entityType: "order",
      entityId: id,
      summary: `Status ${order.status} → ${status}`,
      meta: { from: order.status, to: status, source: "studio" },
    });

    if (order.email && (status === "ready" || status === "cancelled")) {
      try {
        const { notifyOrderStatusEmail } = await import(
          "@/lib/mail/order-notify"
        );
        await notifyOrderStatusEmail({
          orderId: order.id,
          reference: order.saleCode || order.reference,
          locale: order.locale === "en" ? "en" : "vi",
          status:
            status === "cancelled"
              ? "cancelled"
              : order.fulfillment === "pickup"
                ? "ready_pickup"
                : "ready_ship",
          customerName: order.customerName,
          email: order.email,
          citySlug: order.branch?.city.slug || null,
        });
      } catch (error) {
        console.error("[studio-order] status email failed", error);
      }
    }
  }

  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${id}`);
  redirect(withQueryFlag(returnTo, "saved=1"));
}

/**
 * Accept a New order → leaves New queue; first progress step becomes Waiting.
 * Sets acknowledgedAt without advancing production status.
 */
export async function acceptOrderAction(formData: FormData) {
  const staff = await requireAdmin("florist");
  const id = String(formData.get("id") || "").trim();
  const returnTo = String(formData.get("returnTo") || "").trim();
  if (!id) redirect("/admin/orders");

  const order = await prisma.order.findUnique({
    where: { id },
    include: { branch: { include: { city: true } } },
  });
  if (!order || !orderMatchesCityScope(staff.cityScope, order)) {
    redirect("/admin/orders?denied=city");
  }
  if (order.status === "cancelled") {
    redirect("/admin/orders");
  }

  if (!order.acknowledgedAt) {
    await prisma.$transaction([
      prisma.order.update({
        where: { id },
        data: { acknowledgedAt: new Date(), version: { increment: 1 } },
      }),
      prisma.orderStatusHistory.create({
        data: {
          orderId: id,
          fromStatus: order.status,
          toStatus: order.status,
          note: "Accepted — waiting / in queue",
          actor: staffActor(staff),
        },
      }),
    ]);
    await writeStaffAudit({
      staff,
      action: "order.accept",
      entityType: "order",
      entityId: id,
      summary: `Accepted ${order.saleCode || order.reference} (New → Waiting)`,
      meta: { saleCode: order.saleCode, reference: order.reference },
    });
  }

  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${id}`);
  if (returnTo.startsWith("/admin/orders")) {
    redirect(returnTo.includes("?") ? `${returnTo}&saved=1` : `${returnTo}?saved=1`);
  }
  redirect(`/admin/orders/${id}?saved=1`);
}

/** Soft-cancel shop or studio order (keeps history — no hard delete). */
export async function cancelOrderAction(formData: FormData) {
  const staff = await requireAdmin("florist");
  const id = String(formData.get("id") || "").trim();
  if (!id) redirect("/admin/orders");

  const order = await prisma.order.findUnique({
    where: { id },
    include: { branch: { include: { city: true } } },
  });
  if (!order || !orderMatchesCityScope(staff.cityScope, order)) {
    redirect("/admin/orders?denied=city");
  }
  if (order.status === "cancelled") {
    redirect("/admin/orders");
  }

  await prisma.$transaction([
    prisma.order.update({
      where: { id },
      data: { status: "cancelled", version: { increment: 1 } },
    }),
    prisma.orderStatusHistory.create({
      data: {
        orderId: id,
        fromStatus: order.status,
        toStatus: "cancelled",
        note: "Cancelled from orders list",
        actor: staffActor(staff),
      },
    }),
  ]);

  await writeStaffAudit({
    staff,
    action: "order.cancel",
    entityType: "order",
    entityId: id,
    summary: `Cancelled ${order.saleCode || order.reference}`,
    meta: { from: order.status, saleCode: order.saleCode, reference: order.reference },
  });

  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${id}`);
  redirect("/admin/orders?cancelled=1");
}

/**
 * Hard-delete an order (owner only). Cascades items/media/history.
 * Use for duplicates so the next studio sale code reuses the freed sequence.
 */
export async function deleteOrderAction(formData: FormData) {
  const staff = await requireAdmin("owner");
  const id = String(formData.get("id") || "").trim();
  if (!id) redirect("/admin/orders");

  const order = await prisma.order.findUnique({
    where: { id },
    include: { branch: { include: { city: true } } },
  });
  if (!order || !orderMatchesCityScope(staff.cityScope, order)) {
    redirect("/admin/orders?denied=city");
  }

  const label = order.saleCode || order.reference;
  await writeStaffAudit({
    staff,
    action: "order.delete",
    entityType: "order",
    entityId: id,
    summary: `Hard-deleted ${label}`,
    meta: {
      saleCode: order.saleCode,
      reference: order.reference,
      source: order.source,
      status: order.status,
    },
  });
  await prisma.order.delete({ where: { id } });

  revalidatePath("/admin/orders");
  revalidatePath("/admin");
  redirect("/admin/orders?deleted=1");
}

/** Correct buyer / receiver / delivery / payment fields on shop or studio orders. */
export async function updateOrderDetailsAction(formData: FormData) {
  const staff = await requireAdmin("manager");
  const id = String(formData.get("id") || "").trim();
  if (!id) redirect("/admin/orders");

  const order = await prisma.order.findUnique({
    where: { id },
    include: { items: true, branch: { include: { city: true } } },
  });
  if (!order || !orderMatchesCityScope(staff.cityScope, order)) {
    redirect("/admin/orders?denied=city");
  }

  const customerName = String(formData.get("customerName") || "").trim();
  const phone = String(formData.get("phone") || "").trim();
  const email = String(formData.get("email") || "").trim() || null;
  const address = String(formData.get("address") || "").trim();
  const zone = String(formData.get("zone") || "").trim() || order.zone;
  const deliveryDate = String(formData.get("deliveryDate") || "").trim() || null;
  const deliveryTime = String(formData.get("deliveryTime") || "").trim() || null;
  const fulfillment =
    String(formData.get("fulfillment") || order.fulfillment) === "pickup"
      ? "pickup"
      : "delivery";
  const recipientName =
    String(formData.get("recipientName") || "").trim() || null;
  const recipientPhone =
    String(formData.get("recipientPhone") || "").trim() || null;
  const notes = String(formData.get("notes") || "").trim() || null;
  const cardMessage =
    String(formData.get("cardMessage") || "").trim() || null;
  const hotelName = String(formData.get("hotelName") || "").trim() || null;
  const roomNumber = String(formData.get("roomNumber") || "").trim() || null;
  const anonymousSender = formData.get("anonymousSender") === "on";

  const paymentStatusRaw = String(
    formData.get("paymentStatus") || order.paymentStatus,
  );
  const paymentStatus = [
    "unpaid",
    "deposit",
    "paid",
    "cod",
    "pending",
    "expired",
    "refunded",
  ].includes(paymentStatusRaw)
    ? paymentStatusRaw
    : order.paymentStatus;

  const deliveryFee =
    fulfillment === "pickup"
      ? 0
      : Math.max(
          0,
          Math.round(
            Number(formData.get("deliveryFee") ?? order.deliveryFee ?? 0) || 0,
          ),
        );
  const depositAmount = Math.max(
    0,
    Math.round(Number(formData.get("depositAmount") || order.depositAmount) || 0),
  );

  if (!customerName || !phone) {
    redirect(`/admin/orders/${id}/edit?error=1`);
  }
  if (fulfillment === "delivery" && !address) {
    redirect(`/admin/orders/${id}/edit?error=1`);
  }

  const itemIds = formData.getAll("itemId").map(String);
  const itemNames = formData.getAll("itemName").map(String);
  const itemQtys = formData.getAll("itemQty").map(String);
  const itemPrices = formData.getAll("itemPrice").map(String);

  let subtotal = 0;
  const itemUpdates: {
    id: string;
    name: string;
    qty: number;
    price: number;
  }[] = [];

  for (let i = 0; i < itemIds.length; i++) {
    const itemId = itemIds[i];
    if (!itemId) continue;
    const name = (itemNames[i] || "").trim();
    const qty = Math.max(1, Math.round(Number(itemQtys[i]) || 1));
    const price = Math.max(0, Math.round(Number(itemPrices[i]) || 0));
    if (!name) continue;
    itemUpdates.push({ id: itemId, name, qty, price });
    subtotal += qty * price;
  }

  if (!itemUpdates.length) {
    subtotal = order.subtotal;
  }

  const deliveryTotal = subtotal + deliveryFee;

  await prisma.$transaction(async (tx) => {
    for (const item of itemUpdates) {
      await tx.orderItem.update({
        where: { id: item.id },
        data: { name: item.name, qty: item.qty, price: item.price },
      });
    }
    await tx.order.update({
      where: { id },
      data: {
        customerName,
        phone: phone || "—",
        email,
        address:
          fulfillment === "pickup"
            ? address || "Pickup at studio"
            : address,
        zone,
        deliveryDate,
        deliveryTime,
        fulfillment,
        recipientName,
        recipientPhone,
        notes,
        cardMessage,
        hotelName,
        roomNumber,
        anonymousSender,
        paymentStatus,
        depositAmount: paymentStatus === "deposit" ? depositAmount : 0,
        deliveryFee,
        subtotal,
        deliveryTotal,
        version: { increment: 1 },
      },
    });
    await tx.orderStatusHistory.create({
      data: {
        orderId: id,
        fromStatus: order.status,
        toStatus: order.status,
        note: `details edited · payment:${paymentStatus}`,
        actor: staffActor(staff),
      },
    });
  });

  await writeStaffAudit({
    staff,
    action: "order.update",
    entityType: "order",
    entityId: id,
    summary: `Edited details ${order.saleCode || order.reference}`,
    meta: {
      customerName,
      phone,
      recipientName,
      fulfillment,
      paymentStatus,
      deliveryDate,
      address,
    },
  });

  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${id}`);
  redirect(`/admin/orders/${id}?saved=1`);
}

export async function saveJournalPostAction(formData: FormData) {
  await requireAdmin("manager");
  const { makeJournalSlug } = await import("@/lib/journal");

  const id = String(formData.get("id") || "");
  const titleEn = String(formData.get("titleEn") || "").trim();
  const titleVi = String(formData.get("titleVi") || "").trim();
  const titleRu = String(formData.get("titleRu") || "").trim();
  const titleKo = String(formData.get("titleKo") || "").trim();
  const titleZh = String(formData.get("titleZh") || "").trim();
  let slug =
    String(formData.get("slug") || "").trim() ||
    makeJournalSlug(titleEn || titleVi);
  const kind = String(formData.get("kind") || "tip");
  const cityScope = String(formData.get("cityScope") || "both");
  const excerptEn = String(formData.get("excerptEn") || "");
  const excerptVi = String(formData.get("excerptVi") || "");
  const excerptRu = String(formData.get("excerptRu") || "");
  const excerptKo = String(formData.get("excerptKo") || "");
  const excerptZh = String(formData.get("excerptZh") || "");
  const { sanitizeJournalHtml } = await import("@/lib/journal-html");
  const bodyEn = sanitizeJournalHtml(String(formData.get("bodyEn") || ""));
  const bodyVi = sanitizeJournalHtml(String(formData.get("bodyVi") || ""));
  const bodyRu = sanitizeJournalHtml(String(formData.get("bodyRu") || ""));
  const bodyKo = sanitizeJournalHtml(String(formData.get("bodyKo") || ""));
  const bodyZh = sanitizeJournalHtml(String(formData.get("bodyZh") || ""));
  const seoTitleEn = String(formData.get("seoTitleEn") || "");
  const seoTitleVi = String(formData.get("seoTitleVi") || "");
  const seoTitleRu = String(formData.get("seoTitleRu") || "");
  const seoTitleKo = String(formData.get("seoTitleKo") || "");
  const seoTitleZh = String(formData.get("seoTitleZh") || "");
  const seoDescriptionEn = String(formData.get("seoDescriptionEn") || "");
  const seoDescriptionVi = String(formData.get("seoDescriptionVi") || "");
  const seoDescriptionRu = String(formData.get("seoDescriptionRu") || "");
  const seoDescriptionKo = String(formData.get("seoDescriptionKo") || "");
  const seoDescriptionZh = String(formData.get("seoDescriptionZh") || "");
  const coverAltEn = String(formData.get("coverAltEn") || "");
  const coverAltVi = String(formData.get("coverAltVi") || "");
  const coverAltRu = String(formData.get("coverAltRu") || "");
  const coverAltKo = String(formData.get("coverAltKo") || "");
  const coverAltZh = String(formData.get("coverAltZh") || "");
  const sortOrder = Number(formData.get("sortOrder") || 0);
  const published = formData.get("published") === "on";
  const clearCover = formData.get("clearCover") === "1";
  const existingCover = clearCover
    ? ""
    : String(formData.get("existingCover") || "");

  if (!titleEn || !titleVi || !slug) {
    redirect(id ? `/admin/journal/${id}?error=1` : "/admin/journal/new?error=1");
  }

  let coverImage: string | null = existingCover || null;
  const file = formData.get("cover") as File | null;
  if (file && file.size > 0) {
    const { uploadJournalImage } = await import("@/lib/journal-upload");
    const bytes = Buffer.from(await file.arrayBuffer());
    coverImage = await uploadJournalImage({
      bytes,
      filenameHint: file.name,
      postSlug: slug,
      kind: "cover",
    });
  } else if (clearCover) {
    coverImage = null;
  }

  const data = {
    slug,
    kind,
    cityScope,
    titleEn,
    titleVi,
    titleRu,
    titleKo,
    titleZh,
    excerptEn,
    excerptVi,
    excerptRu,
    excerptKo,
    excerptZh,
    bodyEn,
    bodyVi,
    bodyRu,
    bodyKo,
    bodyZh,
    coverImage,
    coverAltEn,
    coverAltVi,
    coverAltRu,
    coverAltKo,
    coverAltZh,
    seoTitleEn,
    seoTitleVi,
    seoTitleRu,
    seoTitleKo,
    seoTitleZh,
    seoDescriptionEn,
    seoDescriptionVi,
    seoDescriptionRu,
    seoDescriptionKo,
    seoDescriptionZh,
    sortOrder: Number.isFinite(sortOrder) ? sortOrder : 0,
    published,
    publishedAt: published ? new Date() : null,
  };

  if (id) {
    const current = await prisma.journalPost.findUnique({ where: { id } });
    if (!current) redirect("/admin/journal");
    if (slug !== current.slug) {
      const clash = await prisma.journalPost.findUnique({ where: { slug } });
      if (clash) slug = `${slug}-${Date.now().toString(36)}`;
    }
    await prisma.journalPostRevision.create({
      data: {
        postId: id,
        note: "autosave",
        snapshot: {
          titleEn: current.titleEn,
          titleVi: current.titleVi,
          excerptEn: current.excerptEn,
          excerptVi: current.excerptVi,
          bodyEn: current.bodyEn,
          bodyVi: current.bodyVi,
          seoTitleEn: current.seoTitleEn,
          seoTitleVi: current.seoTitleVi,
          seoDescriptionEn: current.seoDescriptionEn,
          seoDescriptionVi: current.seoDescriptionVi,
          coverImage: current.coverImage,
        },
      },
    });
    const oldRevs = await prisma.journalPostRevision.findMany({
      where: { postId: id },
      orderBy: { createdAt: "desc" },
      skip: 20,
      select: { id: true },
    });
    if (oldRevs.length) {
      await prisma.journalPostRevision.deleteMany({
        where: { id: { in: oldRevs.map((r) => r.id) } },
      });
    }
    await prisma.journalPost.update({
      where: { id },
      data: {
        ...data,
        slug,
        publishedAt:
          published && !current.publishedAt
            ? new Date()
            : published
              ? current.publishedAt
              : null,
      },
    });
  } else {
    const clash = await prisma.journalPost.findUnique({ where: { slug } });
    if (clash) slug = `${slug}-${Date.now().toString(36)}`;
    await prisma.journalPost.create({
      data: { ...data, slug },
    });
  }

  revalidatePath("/en/journal");
  revalidatePath("/vi/journal");
  revalidatePath("/sitemap.xml");
  redirect("/admin/journal");
}

export async function deleteJournalPostAction(formData: FormData) {
  await requireAdmin("manager");
  const id = String(formData.get("id") || "");
  if (id) {
    await prisma.journalPost.delete({ where: { id } });
  }
  revalidatePath("/en/journal");
  revalidatePath("/vi/journal");
  redirect("/admin/journal");
}

function parseBuilderSection(formData: FormData, section: string) {
  const ids = formData.getAll(`${section}Id`).map(String);
  const prices = formData.getAll(`${section}Price`).map(String);
  const labelsEn = formData.getAll(`${section}LabelEn`).map(String);
  const labelsVi = formData.getAll(`${section}LabelVi`).map(String);
  const labelsRu = formData.getAll(`${section}LabelRu`).map(String);
  const labelsKo = formData.getAll(`${section}LabelKo`).map(String);
  const labelsZh = formData.getAll(`${section}LabelZh`).map(String);
  const swatches = formData.getAll(`${section}Swatch`).map(String);
  const images = formData.getAll(`${section}Image`).map(String);
  const sorts = formData.getAll(`${section}Sort`).map(String);
  const activeFlags = formData.getAll(`${section}Active`).map(String);

  return ids.flatMap((id, index) => {
    const cleanId = id.trim();
    if (!cleanId) return [];
    const price = Number(prices[index] || 0);
    const sortOrder = Number(sorts[index] || index * 10);
    const swatch = (swatches[index] || "").trim();
    const image = (images[index] || "").trim();
    const en = (labelsEn[index] || cleanId).trim();
    return [
      {
        id: cleanId,
        price: Number.isFinite(price) ? Math.max(0, Math.round(price)) : 0,
        labelEn: en,
        labelVi: (labelsVi[index] || cleanId).trim(),
        labelRu: (labelsRu[index] || en).trim(),
        labelKo: (labelsKo[index] || en).trim(),
        labelZh: (labelsZh[index] || en).trim(),
        swatch: swatch || undefined,
        image: image || undefined,
        sortOrder: Number.isFinite(sortOrder) ? sortOrder : index * 10,
        // Checkbox posts "on" / "1" at matching index when checked via hidden+checkbox pattern below
        active: activeFlags[index] === "1",
      },
    ];
  });
}

function revalidateCustomBuilderPaths() {
  revalidatePath("/en/custom");
  revalidatePath("/vi/custom");
  revalidatePath("/ru/custom");
  revalidatePath("/ko/custom");
  revalidatePath("/zh/custom");
}

export async function saveBuilderSettingsAction(formData: FormData) {
  await requireAdmin("manager");
  const { saveBuilderCatalog } = await import("@/lib/builder-settings");
  await saveBuilderCatalog({
    sizes: parseBuilderSection(formData, "sizes"),
    moods: parseBuilderSection(formData, "moods"),
    wraps: parseBuilderSection(formData, "wraps"),
    ribbons: parseBuilderSection(formData, "ribbons"),
    premiums: parseBuilderSection(formData, "premiums"),
    addons: parseBuilderSection(formData, "addons"),
  });
  revalidateCustomBuilderPaths();
  redirect("/admin/builder?saved=1");
}

export async function resetBuilderSettingsAction() {
  await requireAdmin("manager");
  const { DEFAULT_BUILDER_CATALOG } = await import("@/data/bouquet-builder");
  const { saveBuilderCatalog } = await import("@/lib/builder-settings");
  await saveBuilderCatalog(structuredClone(DEFAULT_BUILDER_CATALOG));
  revalidateCustomBuilderPaths();
  redirect("/admin/builder?saved=1");
}

"use server";

import { revalidatePath } from "next/cache";
import { bumpShopCatalogCache } from "@/lib/shop-cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { INTERNAL_ANALYTICS_COOKIE, INTERNAL_ANALYTICS_MAX_AGE } from "@/lib/gtm";
import {
  clearAdminSession,
  requireStaff,
} from "@/lib/admin-auth";
import {
  orderMatchesCityScope,
  orderWhereForCityScope,
  type StaffRole,
} from "@/lib/staff-roles";
import { writeStaffAudit } from "@/lib/staff-audit";
import { slugify } from "@/lib/products";
import { resolveUniqueSku } from "@/lib/product-sku";
import { makeAddonSlug } from "@/lib/addons";
import { isOrderAcquisitionSource } from "@/lib/order-acquisition-source";
import {
  listCitiesForPricing,
  parseOptionalVnd,
  upsertProductCityStock,
} from "@/lib/product-city";
import {
  productUsesSizeLadder,
  syncListPrice,
  type SizePriceMap,
} from "@/lib/product-sizes";
import { isProductTypeSlug } from "@/lib/product-types";
import { writeFile, mkdir } from "fs/promises";
import path from "path";

function readBaseSizePrices(formData: FormData): SizePriceMap {
  return {
    sm: parseOptionalVnd(formData.get("priceSm")),
    md: parseOptionalVnd(formData.get("priceMd")),
    lg: parseOptionalVnd(formData.get("priceLg")),
  };
}

function bulkRedirect(formData: FormData, extra: Record<string, string> = {}) {
  const q = String(formData.get("returnQ") || "").trim();
  const status = String(formData.get("returnStatus") || "").trim();
  const type = String(formData.get("returnType") || "").trim();
  const page = Number(formData.get("returnPage"));
  const params = new URLSearchParams(extra);
  if (q) params.set("q", q);
  if (status && status !== "all") params.set("status", status);
  if (type && type !== "all") params.set("type", type);
  if (Number.isSafeInteger(page) && page > 1) params.set("page", String(page));
  // Changing nonce so re-saving the same product still remounts scroll restore.
  params.set("_", String(Date.now()));
  redirect(`/admin/products?${params.toString()}`);
}

/** City assortment toggles only. */
async function readCityAvailabilityFromForm(formData: FormData) {
  const cities = await listCitiesForPricing();
  return cities.map((city) => ({
    cityId: city.id,
    available: formData.get(`cityAvailable_${city.slug}`) === "on",
  }));
}

async function requireAdmin(minRole: StaffRole = "florist") {
  return requireStaff({ minRole });
}

/** Actor label for statusHistory — name only (no staff cuid in ops UI). */
function staffActor(staff: { id: string; name?: string | null; email?: string | null }) {
  const who = staff.name || staff.email || "staff";
  return `staff:${who}`;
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
  // A separate preference, explicitly chosen on successful staff login.
  // Signing out clears the session marker but preserves this device preference.
  const { cookies } = await import("next/headers");
  const jar = await cookies();
  if (formData.get("internalAnalytics") === "on") {
    jar.set(INTERNAL_ANALYTICS_COOKIE, "1", {
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      httpOnly: false,
      maxAge: INTERNAL_ANALYTICS_MAX_AGE,
    });
  } else {
    jar.delete(INTERNAL_ANALYTICS_COOKIE);
  }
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

async function replaceAssignments(productId: string, categoryIds: string[], attributeIds: string[]) {
  await prisma.productCategory.deleteMany({ where: { productId } });
  if (categoryIds.length) {
    await prisma.productCategory.createMany({
      data: categoryIds.map((categoryId) => ({ productId, categoryId })),
    });
  }
  await prisma.productAttribute.deleteMany({ where: { productId } });
  if (attributeIds.length) {
    await prisma.productAttribute.createMany({
      data: attributeIds.map((attributeId) => ({ productId, attributeId, confidence: 1 })),
    });
  }
}

async function scheduleCatalogAi(productId: string) {
  const { after } = await import("next/server");
  after(async () => {
    try {
      const { processCatalogQueue } = await import("@/lib/catalog-ai/queue");
      await processCatalogQueue(1, { productId });
    } catch (error) {
      console.error("[catalog-queue]", error);
    }
  });
}

export async function retryCatalogAiAction(formData: FormData) {
  await requireAdmin("manager");
  const id = String(formData.get("id") || "");
  if (!id) redirect("/admin/products");
  const { retryCatalogAi } = await import("@/lib/catalog-ai/lifecycle");
  if (await retryCatalogAi(id)) await scheduleCatalogAi(id);
  redirect(`/admin/products/${id}`);
}

export async function resumeCatalogAiAction() {
  await requireAdmin("manager");
  const { resumeQueue } = await import("@/lib/catalog-ai/budget");
  await resumeQueue();
  const { after } = await import("next/server");
  after(async () => {
    const { processCatalogQueue } = await import("@/lib/catalog-ai/queue");
    await processCatalogQueue().catch((error) => console.error("[catalog-queue]", error));
  });
  redirect("/admin/products");
}

export async function saveProductAction(formData: FormData) {
  await requireAdmin("manager");

  const id = String(formData.get("id") || "");
  const nameEn = String(formData.get("nameEn") || "").trim();
  const nameVi = String(formData.get("nameVi") || "").trim();
  const productTypeRaw = String(formData.get("productType") || "bouquet").trim();
  const productType = isProductTypeSlug(productTypeRaw)
    ? productTypeRaw
    : "bouquet";
  const usesLadder = productUsesSizeLadder(productType);
  const sizePrices = usesLadder
    ? readBaseSizePrices(formData)
    : { sm: null, md: null, lg: null };
  const legacyPrice = Number(formData.get("price") || 0);
  const price = usesLadder
    ? syncListPrice(sizePrices, legacyPrice)
    : Math.round(legacyPrice);
  let slug = String(formData.get("slug") || "").trim() || slugify(nameEn || nameVi);
  const skuRaw = String(formData.get("sku") || "").trim();
  const accent = String(formData.get("accent") || "rose");
  const { COPY_KEYS, readCopy } = await import("@/lib/catalog-ai/copy");
  const rawCopy = Object.fromEntries(COPY_KEYS.map((key) => [key, String(formData.get(key) || "")]));
  const submittedCopy = readCopy(rawCopy);
  // Products created before automation keep their previous save behaviour.
  const legacyCopy = {
    ...rawCopy,
    ...Object.fromEntries(COPY_KEYS.filter((key) => key.startsWith("name")).map((key) => [key, rawCopy[key].trim()])),
    tagEn: rawCopy.tagEn || "Wrapped bouquet",
    tagVi: rawCopy.tagVi || "Bó hoa gói giấy",
  } as typeof submittedCopy;
  const contentLocked = formData.get("contentLocked") === "on";
  const sortOrder = Number(formData.get("sortOrder") || 0);
  const published = formData.get("published") === "on";
  const googleShopping = formData.get("googleShopping") === "on";

  if (!nameEn || !nameVi || !price || !slug) {
    redirect(id ? `/admin/products/${id}?error=1` : "/admin/products/new?error=1");
  }

  const sizeData = {
    priceSm: sizePrices.sm,
    priceMd: sizePrices.md,
    priceLg: sizePrices.lg,
  };

  const formPath = id ? `/admin/products/${id}` : "/admin/products/new";
  const file = formData.get("image") as File | null;
  let uploaded: { image: string; imageFallback: string } | null = null;
  if (file && file.size > 0) {
    const { storeProductImage, ProductImageError } = await import("@/lib/product-image");
    try {
      uploaded = await storeProductImage({
        bytes: Buffer.from(await file.arrayBuffer()),
        slug,
        productType,
      });
    } catch (error) {
      console.error("[product-image]", error);
      const code = error instanceof ProductImageError ? error.code : "storage_failed";
      redirect(`${formPath}?error=${code}`);
    }
  } else if (!id) {
    redirect(`${formPath}?error=missing_image`);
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
    contentLocked,
    contentSource: "manual" as const,
  };

  let productId = id;
  let previousSlug: string | null = null;
  let previouslyPublished = false;
  let queueAi = false;
  const lifecycle = await import("@/lib/catalog-ai/lifecycle");

  if (id) {
    const current = await prisma.product.findUnique({ where: { id }, include: { catalogAi: true } });
    if (!current) redirect("/admin/products");
    previousSlug = current.slug;
    previouslyPublished = current.published;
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
    const data = {
      slug,
      sku,
      price,
      productType,
      ...sizeData,
      ...(uploaded || {}),
      accent,
      ...seoData,
      sortOrder,
      published,
      googleShopping,
    };
    if (current.catalogAi) {
      const { parseSnapshot } = await import("@/lib/catalog-ai/staff-save");
      const result = await lifecycle.saveEnrolledProduct({
        productId: id,
        data,
        copy: current.catalogAi.mode === "full" ? submittedCopy : legacyCopy,
        attributeIds,
        categoryIds,
        snapshot: parseSnapshot(formData.get("aiSnapshot")),
        contentLocked,
      });
      queueAi = result.queued;
    } else {
      await prisma.product.update({ where: { id }, data: { ...data, ...legacyCopy } });
      await replaceAssignments(id, categoryIds, attributeIds);
      if (uploaded && !contentLocked) {
        await prisma.$transaction((tx) => lifecycle.enrollImageRefresh(tx, id));
        queueAi = true;
      }
    }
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
    const created = await prisma.$transaction(async (tx) => {
      const row = await tx.product.create({
        data: {
          slug,
          sku,
          price,
          productType,
          ...sizeData,
          image: uploaded!.image,
          imageFallback: uploaded!.imageFallback,
          accent,
          ...submittedCopy,
          ...seoData,
          sortOrder,
          published,
          googleShopping,
          aiStatus: contentLocked ? "skipped" : "pending",
          categories: { create: categoryIds.map((categoryId) => ({ categoryId })) },
          attributes: { create: attributeIds.map((attributeId) => ({ attributeId, confidence: 1 })) },
        },
      });
      await lifecycle.enrollCatalogAi(tx, row.id, contentLocked);
      return row;
    });
    productId = created.id;
    queueAi = !contentLocked;
  }

  if (productId) {
    const cityStock = await readCityAvailabilityFromForm(formData);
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
  if (queueAi) await scheduleCatalogAi(productId);
  {
    const { scheduleIndexNow } = await import("@/lib/indexnow/queue");
    const { productChangeUrls } = await import("@/lib/indexnow/events");
    await scheduleIndexNow(
      productChangeUrls({
        kind: id ? "update" : "create",
        slug,
        previousSlug,
        published,
        previouslyPublished,
      }),
      id ? "product.update" : "product.create",
    );
  }
  // Back to the list on the same product so the admin can continue to the next row.
  const focusId = productId || id;
  if (focusId) {
    bulkRedirect(formData, { saved: "1", focus: focusId });
  }
  redirect("/admin/products?saved=1");
}

/** Quick inline save of network prices + city sell flags from the list. */
export async function quickSaveProductCityPricesAction(formData: FormData) {
  await requireAdmin("manager");
  const id = String(formData.get("id") || "");
  if (!id) redirect("/admin/products");

  const current = await prisma.product.findUnique({ where: { id } });
  if (!current) redirect("/admin/products");

  const usesLadder = productUsesSizeLadder(current.productType);
  const sizePrices = usesLadder
    ? readBaseSizePrices(formData)
    : { sm: null, md: null, lg: null };
  const legacyPrice = Number(formData.get("price") || current.price || 0);
  const price = usesLadder
    ? syncListPrice(sizePrices, legacyPrice)
    : Math.round(legacyPrice);
  if (!price || !Number.isFinite(price)) {
    bulkRedirect(formData, { error: "price", focus: id });
  }

  await prisma.product.update({
    where: { id },
    data: {
      price: Math.round(price),
      priceSm: sizePrices.sm,
      priceMd: sizePrices.md,
      priceLg: sizePrices.lg,
    },
  });

  const cityStock = await readCityAvailabilityFromForm(formData);
  if (cityStock.length) {
    await upsertProductCityStock(id, cityStock);
  }

  revalidatePath("/");
  revalidatePath("/en/shop");
  revalidatePath("/vi/shop");
  bumpShopCatalogCache(current.slug);
  {
    const { scheduleIndexNow } = await import("@/lib/indexnow/queue");
    const { productChangeUrls } = await import("@/lib/indexnow/events");
    await scheduleIndexNow(
      productChangeUrls({
        kind: "price",
        slug: current.slug,
        published: current.published,
        previouslyPublished: current.published,
      }),
      "product.price_or_availability",
    );
  }
  // Keep filters and jump back to this product — do not dump the admin at list top.
  bulkRedirect(formData, { saved: "1", focus: id });
}

/** Legacy bulk absolute — disabled (one-price admin uses per-product edit). */
export async function bulkSetAbsolutePricesAction(formData: FormData) {
  await requireAdmin("manager");
  bulkRedirect(formData, { error: "bulk" });
}

/** Legacy bulk actions — disabled under one-network-price admin. */
export async function bulkSetFixedPriceAction(formData: FormData) {
  await requireAdmin("manager");
  bulkRedirect(formData, { error: "bulk" });
}

export async function bulkMarkupPricesAction(formData: FormData) {
  await requireAdmin("manager");
  bulkRedirect(formData, { error: "bulk" });
}

export async function bulkDiscountPricesAction(formData: FormData) {
  await requireAdmin("manager");
  bulkRedirect(formData, { error: "bulk" });
}

export async function bulkClearDiscountsAction(formData: FormData) {
  await requireAdmin("manager");
  bulkRedirect(formData, { error: "bulk" });
}

export async function deleteProductAction(formData: FormData) {
  await requireAdmin("manager");
  const id = String(formData.get("id") || "");
  const focusAfter = String(formData.get("focusAfter") || "").trim();
  if (id) {
    const existing = await prisma.product.findUnique({
      where: { id },
      select: { slug: true, published: true },
    });
    await prisma.product.delete({ where: { id } });
    if (existing?.slug) {
      const { scheduleIndexNow } = await import("@/lib/indexnow/queue");
      const { productChangeUrls } = await import("@/lib/indexnow/events");
      await scheduleIndexNow(
        productChangeUrls({
          kind: "delete",
          slug: existing.slug,
          published: existing.published,
          previouslyPublished: existing.published,
        }),
        "product.delete",
      );
    }
  }
  revalidatePath("/en/shop");
  revalidatePath("/vi/shop");
  bumpShopCatalogCache();
  // Keep filters and land near the deleted row (neighbor), not list top.
  bulkRedirect(formData, focusAfter ? { focus: focusAfter } : {});
}

export async function deleteCustomerAction(formData: FormData) {
  const staff = await requireAdmin("manager");
  const id = String(formData.get("id") || "");
  const q = String(formData.get("returnQ") || "").trim();
  if (id) {
    if (staff.cityScope !== "both") {
      const inScope = await prisma.order.count({
        where: {
          customerId: id,
          ...orderWhereForCityScope(staff.cityScope),
        },
      });
      if (!inScope) {
        redirect("/admin/customers?denied=city");
      }
      const totalOrders = await prisma.order.count({ where: { customerId: id } });
      if (totalOrders !== inScope) {
        redirect("/admin/customers?denied=city");
      }
    }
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
  {
    const { scheduleIndexNow } = await import("@/lib/indexnow/queue");
    const { localeUrls } = await import("@/lib/indexnow/urls");
    await scheduleIndexNow(localeUrls("/delivery"), "delivery.update");
  }
  redirect(`/admin/delivery?city=${citySlug}&saved=1`);
}

export async function saveDeliveryEngineAction(formData: FormData) {
  const staff = await requireAdmin("manager");
  const { validateDeliveryPricingSettings } = await import(
    "@/lib/delivery-engine/pricing"
  );
  const km = (name: string) => Math.round(Number(formData.get(name) || 0) * 1000);
  const maxRaw = String(formData.get("maxKm") || "").trim();
  const settings = {
    active: formData.get("active") === "on",
    baseDistanceMeters: km("baseKm"),
    baseFeeVnd: Math.round(Number(formData.get("baseFeeVnd") || 0)),
    additionalKmFeeVnd: Math.round(Number(formData.get("extraKmFee") || 0)),
    freeDeliveryEnabled: formData.get("freeEnabled") === "on",
    freeDeliveryThresholdVnd: Math.round(Number(formData.get("freeThreshold") || 0)),
    freeDeliveryDistanceMeters: km("freeKm"),
    freeDeliveryMode:
      formData.get("freeMode") === "FREE_WITHIN_RADIUS"
        ? ("FREE_WITHIN_RADIUS" as const)
        : ("FREE_BASE_DISTANCE" as const),
    roundingStepVnd: Math.round(Number(formData.get("rounding") || 1000)),
    maxDistanceMeters: maxRaw ? Math.round(Number(maxRaw) * 1000) : null,
    pricingVersion: 1,
  };
  const dailyRequestLimit = Math.round(Number(formData.get("dailyRequestLimit") || 0));
  const { validDailyRequestLimit } = await import("@/lib/delivery-engine/settings");
  if (
    validateDeliveryPricingSettings(settings).length ||
    !validDailyRequestLimit(dailyRequestLimit)
  ) {
    redirect("/admin/delivery?error=1");
  }
  const previous = await prisma.deliveryEngineSettings.findUnique({
    where: { id: "default" },
  });
  const saved = await prisma.deliveryEngineSettings.upsert({
    where: { id: "default" },
    update: {
      ...settings,
      dailyRequestLimit,
      pricingVersion: (previous?.pricingVersion || 1) + 1,
    },
    create: { id: "default", ...settings, dailyRequestLimit },
  });
  const { writeStaffAudit } = await import("@/lib/staff-audit");
  await writeStaffAudit({
    staff,
    action: "delivery.v2.update",
    entityType: "delivery",
    entityId: "default",
    summary: "Updated Delivery Engine V2 policy",
    meta: { previous, next: saved },
  });
  redirect("/admin/delivery?v2=1");
}

export async function saveBranchCoordinatesAction(formData: FormData) {
  const staff = await requireAdmin("manager");
  const branchId = String(formData.get("branchId") || "");
  const latitude = Number(formData.get("latitude"));
  const longitude = Number(formData.get("longitude"));
  if (
    !branchId ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    redirect("/admin/delivery?error=1");
  }
  await prisma.branch.update({
    where: { id: branchId },
    data: {
      latitude,
      longitude,
      coordinatesConfirmedAt: new Date(),
    },
  });
  const { writeStaffAudit } = await import("@/lib/staff-audit");
  await writeStaffAudit({
    staff,
    action: "delivery.branch.coordinates",
    entityType: "branch",
    entityId: branchId,
    summary: "Confirmed branch delivery coordinates",
    meta: { latitude, longitude },
  });
  redirect("/admin/delivery?v2=1");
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
  const orderReceivedAt = new Date();
  const stageMs: Record<string, number> = {};
  let stageStarted = performance.now();
  const finishStage = (name: string) => {
    const now = performance.now();
    stageMs[name] = Math.round(now - stageStarted);
    stageStarted = now;
  };
  const staff = await requireAdmin("florist");

  const {
    allocateSaleCode,
    parseStudioLines,
    validateStudioCreatePayment,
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

  const { billingFromForm, parseBilling } = await import("@/lib/invoices/billing");
  const billing = parseBilling(billingFromForm(formData));
  if (!billing.ok) {
    redirect(`/admin/orders/new?error=billing_${billing.errors[0]}`);
  }

  const branchId = String(formData.get("branchId") || "").trim();
  const customerName = String(formData.get("customerName") || "").trim();
  const acquisitionSourceRaw = String(
    formData.get("acquisitionSource") || "",
  ).trim();
  if (!isOrderAcquisitionSource(acquisitionSourceRaw)) {
    redirect("/admin/orders/new?error=source_required");
  }
  const acquisitionSourceDetail =
    acquisitionSourceRaw === "other"
      ? String(formData.get("acquisitionSourceDetail") || "")
          .trim()
          .slice(0, 160) || null
      : null;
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
  const { suggestProductionDate } = await import(
    "@/lib/order-production-plan"
  );
  const productionDate =
    suggestProductionDate({
      createdAt: orderReceivedAt,
      deliveryDate: deliveryDate || null,
      deliveryTime: deliveryTime || null,
      productionDate: String(formData.get("productionDate") || "").trim() || null,
    }) || null;
  const cardMessage = String(formData.get("cardMessage") || "").trim();
  const notes = String(formData.get("notes") || "").trim();
  const emailRaw = String(formData.get("email") || "").trim().toLowerCase();
  const email =
    emailRaw && emailRaw.includes("@") ? emailRaw : null;
  const paymentStatusRaw = String(formData.get("paymentStatus") || "full");
  const fullPayment = paymentStatusRaw === "full" || paymentStatusRaw === "paid";
  const depositAlreadyReceived = formData.get("depositReceived") === "on";
  const deliveryQuoteToken = String(
    formData.get("deliveryQuoteToken") || "",
  ).trim();

  const structuredNames = formData.getAll("lineName").map((v) => String(v).trim());
  const structuredQty = formData.getAll("lineQty").map((v) => String(v).trim());
  const structuredPrice = formData
    .getAll("linePrice")
    .map((v) => String(v).trim());
  const structuredNamesVi = formData.getAll("lineNameVi").map((v) => String(v).trim().slice(0, 250));
  const structuredSlugs = formData.getAll("lineProductSlug").map((v) => String(v).trim());
  const structuredLines: { name: string; nameVi?: string; qty: number; price: number; productSlug?: string }[] = [];
  for (let i = 0; i < structuredNames.length; i++) {
    const name = structuredNames[i];
    if (!name) continue;
    const qty = Math.max(1, Number(structuredQty[i]) || 1);
    const price = Math.max(0, Math.round(Number(structuredPrice[i]) || 0));
    if (!price) continue;
    structuredLines.push({
      name,
      nameVi: structuredNamesVi[i] || undefined,
      qty,
      price,
      productSlug: structuredSlugs[i] || undefined,
    });
  }
  const extraLines: { name: string; nameVi?: string; qty: number; price: number; productSlug?: string }[] =
    parseStudioLines(String(formData.get("lines") || ""));
  const lines = [...structuredLines, ...extraLines];

  const branch = branchId
    ? await prisma.branch.findUnique({
        where: { id: branchId },
        include: { city: true },
      })
    : null;

  if (!branch || !customerName || !lines.length) {
    redirect("/admin/orders/new?error=1");
  }
  if (
    staff.cityScope !== "both" &&
    branch.city.slug !== staff.cityScope
  ) {
    redirect("/admin/orders/new?denied=city");
  }

  const { resolveVietnameseItemNames } = await import("@/lib/invoices/item-names");
  const studioInvoiceNames = await resolveVietnameseItemNames(
    prisma,
    lines.map((line, index) => ({
      slug: `studio-line-${index + 1}`,
      name: line.name,
      nameVi: line.nameVi,
      kind: "studio",
    })),
  );
  const subtotal = lines.reduce((sum, line) => sum + line.qty * line.price, 0);
  let fee = 0;
  let quotedAddress = address;
  let deliveryDistanceMeters: number | null = null;
  let deliveryPricingVersion: number | null = null;
  let deliveryLat: number | null = null;
  let deliveryLng: number | null = null;
  if (fulfillment === "delivery") {
    const { getDeliveryEngineSettings } = await import(
      "@/lib/delivery-engine/settings"
    );
    const { resolveStudioDeliveryQuote } = await import("@/lib/studio-delivery");
    const settings = await getDeliveryEngineSettings();
    const resolved = resolveStudioDeliveryQuote({
      token: deliveryQuoteToken,
      citySlug: branch.city.slug,
      subtotalVnd: subtotal,
      settings,
    });
    if (!resolved.ok) {
      redirect("/admin/orders/new?error=quote_required");
    }
    fee = resolved.snapshot.feeVnd;
    quotedAddress = resolved.snapshot.address;
    deliveryDistanceMeters = resolved.snapshot.distanceMeters;
    deliveryPricingVersion = resolved.snapshot.pricingVersion;
    deliveryLat = resolved.snapshot.lat;
    deliveryLng = resolved.snapshot.lng;
  }
  const deliveryTotal = subtotal + fee;
  const depositRequired =
    paymentStatusRaw === "cod"
      ? 0
      : fullPayment
        ? deliveryTotal
        : Math.max(
            0,
            Math.round(Number(formData.get("depositRequired") || 0) || 0),
          );
  const receivedNow = depositAlreadyReceived ? depositRequired : 0;
  const { roleAtLeast } = await import("@/lib/staff-roles");
  const depositAmount = receivedNow;
  if (
    paymentStatusRaw === "deposit" &&
    (depositRequired <= 0 || depositRequired >= deliveryTotal)
  ) {
    redirect("/admin/orders/new?error=deposit_required");
  }
  const paymentStatus =
    paymentStatusRaw === "cod"
      ? "cod"
      : receivedNow >= deliveryTotal && receivedNow > 0
        ? "paid"
        : receivedNow > 0
          ? "deposit"
          : "unpaid";
  const paymentOk = validateStudioCreatePayment({
    paymentStatus,
    depositAmount,
    depositRequired: paymentStatus === "cod" ? 0 : depositRequired,
    deliveryTotal,
    allowNoDeposit: roleAtLeast(staff.role, "manager"),
  });
  if (receivedNow > deliveryTotal) {
    redirect("/admin/orders/new?error=deposit_required");
  }
  if (!paymentOk.ok) {
    redirect(
      `/admin/orders/new?error=${encodeURIComponent(paymentOk.reason)}`,
    );
  }
  const { sellerAssignmentForBranch } = await import("@/lib/sellers");
  const sellerAssignment = await sellerAssignmentForBranch(branch.id);
  if (!sellerAssignment) {
    redirect("/admin/orders/new?error=seller_not_ready");
  }
  if (billing.value.type === "retail") {
    const invoiceConfig = await prisma.sellerInvoiceConfig.findUnique({
      where: { sellerId: sellerAssignment.sellerId },
      select: { allowRetail: true },
    });
    if (invoiceConfig && !invoiceConfig.allowRetail) {
      redirect("/admin/orders/new?error=billing_retail_disabled");
    }
  }
  const selectedCustomerId = String(formData.get("customerId") || "").trim();
  const { customerWhereForCityScope } = await import("@/lib/staff-roles");
  if (selectedCustomerId) {
    const selected = await prisma.customer.findFirst({
      where: {
        AND: [
          { id: selectedCustomerId },
          customerWhereForCityScope(staff.cityScope),
        ],
      },
      select: { id: true },
    });
    if (!selected) redirect("/admin/orders/new?error=customer_not_found");
  }

  const saleCode = await allocateSaleCode(branch.slug);
  const reference = makeOrderReference();
  const zone =
    fulfillment === "pickup"
      ? `pickup:${branch.city.slug}`
      : `studio:${branch.city.slug}`;

  const orderAddress =
    fulfillment === "pickup"
      ? branch.addressVi || branch.addressEn || "Pickup at studio"
      : quotedAddress || "—";

  const { upsertBuyerCustomer } = await import("@/lib/customer-identity");
  const customerId =
    selectedCustomerId ||
    (await upsertBuyerCustomer({
      name: customerName,
      phone: phone || null,
      email,
      preferredLocale: "vi",
    }));

  let order;
  try {
    order = await prisma.order.create({
      data: {
        reference,
        saleCode,
        source: "studio",
        createdAt: orderReceivedAt,
        acquisitionSource: acquisitionSourceRaw,
        acquisitionSourceDetail,
        billingDetails: { ...billing.value },
        branchId: branch.id,
        sellerId: sellerAssignment.sellerId,
        sellerSnapshot: sellerAssignment.sellerSnapshot,
        locale: "vi",
        customerName,
        phone: phone || "—",
        email: email || undefined,
        customerId: customerId || undefined,
        zone,
        deliveryFee: fee || null,
        deliveryKm:
          deliveryDistanceMeters == null
            ? null
            : Math.round(deliveryDistanceMeters / 1000),
        deliveryDistanceMeters,
        deliveryPricingVersion,
        deliveryProvider: fulfillment === "delivery" ? "vietmap" : null,
        deliveryQuotedAt: fulfillment === "delivery" ? new Date() : null,
        deliveryLat,
        deliveryLng,
        address: orderAddress,
        deliveryDate: deliveryDate || null,
        deliveryTime: deliveryTime || null,
        productionDate,
        fulfillment,
        notes: notes || null,
        recipientName: recipientName || null,
        recipientPhone: recipientPhone || null,
        cardMessage: cardMessage || null,
        subtotal,
        deliveryTotal,
        paymentStatus,
        depositAmount:
          paymentStatus === "paid" ? deliveryTotal : depositAmount,
        depositRequired: paymentStatus === "cod" ? 0 : depositRequired,
        balanceMethod: "vietqr",
        paymentMethod: paymentStatus === "cod" ? "cod" : "vietqr",
        trackingToken: (await import("@/lib/payments/intents")).makeTrackingToken(),
        status: "new",
        acknowledgedAt:
          paymentStatus === "cod" ||
          paymentStatus === "paid" ||
          (depositRequired <= 0 && roleAtLeast(staff.role, "manager")) ||
          (depositRequired > 0 && depositAmount >= depositRequired)
            ? new Date()
            : null,
        createNonce: createNonce || undefined,
        statusHistory: {
          create: {
            fromStatus: null,
            toStatus: "new",
            note: "Order created — waiting for production (auto)",
            actor: staffActor(staff),
          },
        },
        payments:
          paymentStatus === "unpaid" || paymentStatus === "cod"
            ? paymentStatus === "cod"
              ? {
                  create: {
                    kind: "cod",
                    method: "cash",
                    amount: deliveryTotal,
                    sellerId: sellerAssignment.sellerId,
                    confirmedBy: staffActor(staff),
                    seenAt: new Date(),
                    note: "Trusted COD recorded at create",
                  },
                }
              : undefined
            : {
                create: {
                  kind: paymentStatus === "paid" ? "full" : "deposit",
                  method: "cash",
                  amount: paymentStatus === "paid" ? deliveryTotal : depositAmount,
                  sellerId: sellerAssignment.sellerId,
                  confirmedBy: staffActor(staff),
                  seenAt: new Date(),
                  note: "Cash recorded at create",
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
  finishStage("validation_and_insert");

  const {
    looksLikeStudioPhoto,
    saveStudioOrderPhoto,
  } = await import("@/lib/studio-order-photos");

  const catalogSlugs = [...new Set(lines.map((line) => line.productSlug).filter(Boolean))] as string[];
  const catalogProducts = catalogSlugs.length
    ? await prisma.product.findMany({
        where: { slug: { in: catalogSlugs }, published: true },
        select: { slug: true, image: true },
      })
    : [];
  const catalogImageBySlug = new Map(catalogProducts.map((product) => [product.slug, product.image]));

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
      const catalogImage = line.productSlug ? catalogImageBySlug.get(line.productSlug) || "" : "";
      const primaryImage = mediaCreates[0]?.url || catalogImage;

      const item = await prisma.orderItem.create({
        data: {
          orderId: order.id,
          slug: line.productSlug || `studio-line-${lineIndex + 1}`,
          name: line.name,
          nameVi: studioInvoiceNames[lineIndex]?.nameVi || null,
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
  finishStage("items_and_photos");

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
  finishStage("staff_push");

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
      paymentMethod: paymentStatus === "cod" ? "cod" : "other",
      source: "studio",
      paymentStatus,
      depositAmount: order.depositAmount,
      productionDate: order.productionDate,
      workflowStatus: order.status,
      recipientName: order.recipientName,
      recipientPhone: order.recipientPhone,
      cardMessage: order.cardMessage,
      subtotal: order.subtotal,
      deliveryFee: order.deliveryFee,
      deliveryKm: order.deliveryKm,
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
  finishStage("emails");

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
  finishStage("staff_audit");

  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${order.id}`);
  try {
    const { syncStudioPaymentIntents } = await import(
      "@/lib/payments/studio-intents"
    );
    await syncStudioPaymentIntents(order.id);
  } catch (error) {
    console.error("[studio-order] payment QR setup failed", error);
  }
  finishStage("payment_setup");
  const totalMs = Object.values(stageMs).reduce((sum, ms) => sum + ms, 0);
  if (totalMs >= 2000) {
    // No customer, order or payment details in performance logs.
    console.info("[studio-order] create timing", JSON.stringify({
      city: branch.city.slug,
      totalMs,
      stages: stageMs,
    }));
  }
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
  redirect(`/admin/orders/${order.id}?saved=1`);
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

  if (next === "making" && !studio.canStartMaking(order.paymentStatus, order)) {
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

  if (
    next === "cancelled" ||
    next === "delivered" ||
    (next === "ready" && order.fulfillment === "pickup")
  ) {
    try {
      const { notifyOrderStatusEmail, notifyStudioPaymentConfirmed } =
        await import("@/lib/mail/order-notify");
      await notifyOrderStatusEmail({
        orderId: order.id,
        reference: order.saleCode || order.reference,
        locale: order.locale,
        status:
          next === "cancelled"
            ? "cancelled"
            : next === "delivered"
              ? "delivered"
              : "ready_pickup",
        customerName: order.customerName,
        email: order.email,
        citySlug: order.branch?.city.slug || null,
        fulfillment: order.fulfillment,
      });
      if (next === "cancelled") {
        await notifyStudioPaymentConfirmed({
          orderId: order.id,
          reference: order.saleCode || order.reference,
          customerName: order.customerName,
          phone: order.phone,
          amount: 0,
          citySlug: order.branch?.city.slug || null,
          fulfillment: order.fulfillment,
          paymentStatus: order.paymentStatus,
          total: order.deliveryTotal,
          event: "cancelled",
          paymentId: `cancelled:${order.id}`,
          productionDate: order.productionDate,
          deliveryDate: order.deliveryDate,
          deliveryTime: order.deliveryTime,
        });
      }
    } catch (error) {
      console.error("[studio-order] status email failed", error);
    }
  }

  revalidatePath("/admin/orders");
  redirect(studioOrdersReturnPath(formData));
}

export async function setStudioBalanceMethodAction(formData: FormData) {
  const staff = await requireAdmin("florist");
  const id = String(formData.get("id") || "");
  const method = String(formData.get("balanceMethod") || "") === "cash" ? "cash" : "vietqr";
  if (!id) redirect("/admin/orders");
  const order = await prisma.order.findUnique({
    where: { id },
    include: { branch: { include: { city: true } } },
  });
  if (!order || order.source !== "studio" || !orderMatchesCityScope(staff.cityScope, order)) {
    redirect("/admin/orders");
  }
  if (order.paymentStatus === "paid" || order.status === "cancelled") {
    redirect(`/admin/orders/${id}?saved=1`);
  }
  await prisma.order.updateMany({
    where: {
      id,
      status: { not: "cancelled" },
      paymentStatus: { notIn: ["paid", "refunded"] },
    },
    data: { balanceMethod: method, version: { increment: 1 } },
  });
  const { syncStudioPaymentIntents } = await import("@/lib/payments/studio-intents");
  await syncStudioPaymentIntents(id);
  revalidatePath(`/admin/orders/${id}`);
  redirect(`/admin/orders/${id}?saved=1`);
}

export async function markStudioPaymentAction(formData: FormData) {
  const staff = await requireAdmin("florist");
  const id = String(formData.get("id") || "");
  const intentId = String(formData.get("intentId") || "").trim();
  const method = String(formData.get("method") || "vietqr") === "cash" ? "cash" : "vietqr";
  const returnTo = String(formData.get("returnTo") || "").trim();

  if (!id) redirect("/admin/orders");
  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      branch: { include: { city: true } },
      payments: true,
      paymentIntents: { orderBy: { createdAt: "desc" } },
    },
  });
  if (
    !order ||
    order.source !== "studio" ||
    !orderMatchesCityScope(staff.cityScope, order)
  ) {
    redirect("/admin/orders");
  }
  if (order.status === "cancelled") {
    redirect(`/admin/orders/${id}?err=cancelled`);
  }
  if (order.paymentStatus === "paid") {
    redirect(`/admin/orders/${id}?saved=1`);
  }

  const intent = intentId
    ? order.paymentIntents.find((row) => row.id === intentId) || null
    : null;
  if (intent && intent.status !== "pending") {
    const already = order.payments.find(
      (row) => row.intentId === intent.id && row.status === "confirmed",
    );
    if (already) redirect(`/admin/orders/${id}?saved=1`);
    await prisma.orderPayment.create({
      data: {
        orderId: id,
        kind: "adjustment",
        method: intent.method,
        amount: intent.amount,
        sellerId: order.sellerId,
        reference: intent.reference,
        status: "exception",
        intentId: intent.id,
        confirmedBy: staffActor(staff),
        note: `Late or closed QR ${intent.reference} needs reconciliation`,
      },
    });
    redirect(`/admin/orders/${id}?err=pay_exception`);
  }

  const { studioRemainAmount } = await import("@/lib/studio-payment-plan");
  const remain = studioRemainAmount({
    deliveryTotal: order.deliveryTotal,
    paymentStatus: order.paymentStatus,
    depositAmount: order.depositAmount,
    payments: order.payments,
  });
  const amount = intent?.amount || remain;
  if (amount <= 0 || amount > remain) {
    redirect(`/admin/orders/${id}?err=pay_amount`);
  }
  if (method === "vietqr" && !intent) {
    redirect(`/admin/orders/${id}?err=pay_qr`);
  }

  const previousDeposit = Math.max(
    0,
    order.paymentStatus === "cod"
      ? order.deliveryTotal - remain
      : order.depositAmount || 0,
  );
  const collected = previousDeposit + amount;
  const paymentStatus = collected >= order.deliveryTotal ? "paid" : "deposit";
  const depositAmount = collected;
  const depositSatisfied =
    order.depositRequired <= 0 || depositAmount >= order.depositRequired;

  let paymentConflict = false;
  try {
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${id} FOR NO KEY UPDATE`;
      const current = await tx.order.findUniqueOrThrow({ where: { id } });
      if (
        current.status === "cancelled" ||
        current.paymentStatus !== order.paymentStatus ||
        current.depositAmount !== order.depositAmount ||
        current.deliveryTotal !== order.deliveryTotal ||
        current.version !== order.version
      ) {
        throw new Error("payment_conflict");
      }
      if (intent) {
        const currentIntent = await tx.paymentIntent.findUnique({ where: { id: intent.id } });
        if (
          !currentIntent ||
          currentIntent.status !== "pending" ||
          (currentIntent.expiresAt && currentIntent.expiresAt <= new Date())
        ) {
          throw new Error("payment_conflict");
        }
      }
    await tx.order.update({
      where: { id },
      data: {
        paymentStatus,
        depositAmount,
        acknowledgedAt:
          order.acknowledgedAt || (depositSatisfied ? new Date() : null),
        version: { increment: 1 },
      },
    });
    const codPlaceholder =
      order.paymentStatus === "cod"
        ? order.payments.find(
            (row) => row.kind === "cod" && row.status === "confirmed",
          )
        : null;
    const paymentData = {
      method,
      amount,
      sellerId: order.sellerId,
      reference: intent?.reference || null,
      intentId: intent?.id || null,
      confirmedBy: staffActor(staff),
      seenAt: new Date(),
      note:
        order.paymentStatus === "cod"
          ? "COD payment confirmed by staff"
          : paymentStatus === "deposit"
            ? `Deposit received ${amount}; remain ${order.deliveryTotal - collected}`
            : "Marked paid by admin",
    };
    if (codPlaceholder) {
      await tx.orderPayment.update({
        where: { id: codPlaceholder.id },
        data: paymentData,
      });
    } else {
      await tx.orderPayment.create({
        data: {
          orderId: id,
          kind:
            order.paymentStatus === "cod"
              ? "cod"
              : paymentStatus === "paid"
                ? previousDeposit > 0
                  ? "balance"
                  : "full"
                : "deposit",
          ...paymentData,
        },
      });
    }
      if (intent) {
        await tx.paymentIntent.update({
          where: { id: intent.id },
          data: {
            status: "paid",
            paidAt: new Date(),
            confirmedBy: staffActor(staff),
          },
        });
      }
    });
  } catch (error) {
    if (error instanceof Error && error.message === "payment_conflict") {
      paymentConflict = true;
    } else {
      throw error;
    }
  }
  if (paymentConflict) redirect(`/admin/orders/${id}?err=pay_amount`);

  const { syncStudioPaymentIntents } = await import("@/lib/payments/studio-intents");
  await syncStudioPaymentIntents(id);

  const resolved = {
    thisPayment: amount,
    remain: Math.max(0, order.deliveryTotal - collected),
    collected,
  };
  const studio = { resolveStudioPayment: () => resolved };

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
      changes: [
        {
          field: "payment",
          from: String(order.paymentStatus),
          to: `${paymentStatus} (+${resolved.thisPayment}, remain ${resolved.remain})`,
        },
      ],
    },
  });

  try {
    const citySlug = order.branch?.city.slug || null;
    const {
      notifyStudioPaymentConfirmed,
      notifyCustomerPaymentConfirmed,
    } = await import("@/lib/mail/order-notify");
    const {
      notifyStaffPaymentPush,
    } = await import("@/lib/staff-push");
    const paymentEvent =
      paymentStatus === "paid"
        ? previousDeposit > 0
          ? "partial"
          : "paid"
        : previousDeposit > 0
          ? "partial"
          : "deposit";
    await notifyStudioPaymentConfirmed({
      orderId: order.id,
      reference: order.saleCode || order.reference,
      customerName: order.customerName,
      phone: order.phone,
      amount: resolved.thisPayment || amount,
      citySlug,
      fulfillment: order.fulfillment,
      locale: "vi",
      paymentStatus,
      remain: resolved.remain,
      total: order.deliveryTotal,
      totalReceived: resolved.collected,
      event: paymentStatus === "paid" && previousDeposit > 0 ? "paid" : paymentEvent,
      paymentId: `studio:${order.id}:${resolved.collected}`,
      productionDate: order.productionDate,
      deliveryDate: order.deliveryDate,
      deliveryTime: order.deliveryTime,
    });
    if (paymentStatus === "paid") {
      await notifyCustomerPaymentConfirmed({
        orderId: order.id,
        reference: order.saleCode || order.reference,
        locale: order.locale,
        customerName: order.customerName,
        email: order.email,
        citySlug,
        paymentId: `studio:${order.id}:${resolved.collected}`,
      });
    }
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
    !studio.canStartMaking(order.paymentStatus, order) &&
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
          ...(order.acknowledgedAt ||
          !studio.canStartMaking(order.paymentStatus, order)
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

    if (
      status === "cancelled" ||
      status === "delivered" ||
      (status === "ready" && order.fulfillment === "pickup")
    ) {
      try {
        const { notifyOrderStatusEmail, notifyStudioPaymentConfirmed } =
          await import("@/lib/mail/order-notify");
        await notifyOrderStatusEmail({
          orderId: order.id,
          reference: order.saleCode || order.reference,
          locale: order.locale,
          status:
            status === "cancelled"
              ? "cancelled"
              : status === "delivered"
                ? "delivered"
                : "ready_pickup",
          customerName: order.customerName,
          email: order.email,
          citySlug: order.branch?.city.slug || null,
          fulfillment: order.fulfillment,
        });
        if (status === "cancelled") {
          await notifyStudioPaymentConfirmed({
            orderId: order.id,
            reference: order.saleCode || order.reference,
            customerName: order.customerName,
            phone: order.phone,
            amount: 0,
            citySlug: order.branch?.city.slug || null,
            fulfillment: order.fulfillment,
            paymentStatus: order.paymentStatus,
            total: order.deliveryTotal,
            event: "cancelled",
            paymentId: `cancelled:${order.id}`,
            productionDate: order.productionDate,
            deliveryDate: order.deliveryDate,
            deliveryTime: order.deliveryTime,
          });
        }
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
 * @deprecated Accept step removed from the business workflow (2026-12).
 * Kept as a safe reconciler for legacy unacked committed orders only:
 * studio source, or payment already deposit/paid/cod.
 * Unpaid online orders stay New until payment is verified.
 * UI no longer exposes an Accept button.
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

  const committed =
    order.source === "studio" ||
    ["deposit", "paid", "cod"].includes(order.paymentStatus);

  if (!order.acknowledgedAt && committed) {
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
          note: "Reconciled to waiting (Accept UI removed)",
          actor: staffActor(staff),
        },
      }),
    ]);
    await writeStaffAudit({
      staff,
      action: "order.accept",
      entityType: "order",
      entityId: id,
      summary: `Reconciled ${order.saleCode || order.reference} → Waiting (legacy)`,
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

  if (order.source === "studio") {
    const { syncStudioPaymentIntents } = await import(
      "@/lib/payments/studio-intents"
    );
    await syncStudioPaymentIntents(id);
  }

  await writeStaffAudit({
    staff,
    action: "order.cancel",
    entityType: "order",
    entityId: id,
    summary: `Cancelled ${order.saleCode || order.reference}`,
    meta: { from: order.status, saleCode: order.saleCode, reference: order.reference },
  });

  try {
    const { notifyOrderStatusEmail, notifyStudioPaymentConfirmed } =
      await import("@/lib/mail/order-notify");
    await notifyOrderStatusEmail({
      orderId: order.id,
      reference: order.saleCode || order.reference,
      locale: order.locale,
      status: "cancelled",
      customerName: order.customerName,
      email: order.email,
      citySlug: order.branch?.city.slug || null,
      fulfillment: order.fulfillment,
    });
    await notifyStudioPaymentConfirmed({
      orderId: order.id,
      reference: order.saleCode || order.reference,
      customerName: order.customerName,
      phone: order.phone,
      amount: 0,
      citySlug: order.branch?.city.slug || null,
      fulfillment: order.fulfillment,
      paymentStatus: order.paymentStatus,
      total: order.deliveryTotal,
      event: "cancelled",
      paymentId: `cancelled:${order.id}`,
      productionDate: order.productionDate,
      deliveryDate: order.deliveryDate,
      deliveryTime: order.deliveryTime,
    });
  } catch (error) {
    console.error("[studio-order] cancel email failed", error);
  }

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
  let blocked = false;
  try {
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${id} FOR UPDATE`;
      const rows = await tx.$queryRaw<Array<{ protected: boolean }>>`
        SELECT sf_order_has_financial_history(${id}) AS protected
      `;
      if (rows[0]?.protected) throw new Error("order_financial_history");
      await tx.order.delete({ where: { id } });
      await tx.staffAuditLog.create({
        data: {
          staffId: staff.id,
          staffEmail: staff.email,
          staffName: staff.name,
          role: staff.role,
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
        },
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("order_financial_history")) {
      blocked = true;
    } else {
      throw error;
    }
  }
  if (blocked) {
    redirect(`/admin/orders/${id}?invoiceError=order_financial_history`);
  }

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
  const { suggestProductionDate } = await import(
    "@/lib/order-production-plan"
  );
  const productionDate = suggestProductionDate({
    createdAt: order.createdAt,
    deliveryDate,
    deliveryTime,
    productionDate:
      String(formData.get("productionDate") || "").trim() ||
      order.productionDate ||
      null,
  });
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

  const deliveryQuoteToken = String(
    formData.get("deliveryQuoteToken") || "",
  ).trim();
  const citySlug = order.branch?.city.slug || "";
  let deliveryFee = 0;
  let deliveryDistanceMeters = order.deliveryDistanceMeters;
  let deliveryPricingVersion = order.deliveryPricingVersion;
  let deliveryProvider = order.deliveryProvider;
  let deliveryQuotedAt = order.deliveryQuotedAt;
  let deliveryLat = order.deliveryLat;
  let deliveryLng = order.deliveryLng;
  let quotedAddress = address;
  const depositAmount = Math.max(
    0,
    Math.round(Number(formData.get("depositAmount") || order.depositAmount) || 0),
  );

  if (!customerName || !phone) {
    redirect(`/admin/orders/${id}/edit?error=1`);
  }
  if (fulfillment === "delivery" && !address && !deliveryQuoteToken) {
    redirect(`/admin/orders/${id}/edit?error=quote_required`);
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

  if (fulfillment === "pickup") {
    deliveryFee = 0;
    deliveryDistanceMeters = null;
    deliveryPricingVersion = null;
    deliveryProvider = null;
    deliveryQuotedAt = null;
    deliveryLat = null;
    deliveryLng = null;
  } else {
    const { getDeliveryEngineSettings } = await import(
      "@/lib/delivery-engine/settings"
    );
    const { repriceSavedStudioDistance, resolveStudioDeliveryQuote } =
      await import("@/lib/studio-delivery");
    const settings = await getDeliveryEngineSettings();
    if (deliveryQuoteToken) {
      const resolved = resolveStudioDeliveryQuote({
        token: deliveryQuoteToken,
        citySlug,
        subtotalVnd: subtotal,
        settings,
      });
      if (!resolved.ok) {
        redirect(`/admin/orders/${id}/edit?error=quote_required`);
      }
      deliveryFee = resolved.snapshot.feeVnd;
      quotedAddress = resolved.snapshot.address;
      deliveryDistanceMeters = resolved.snapshot.distanceMeters;
      deliveryPricingVersion = resolved.snapshot.pricingVersion;
      deliveryProvider = "vietmap";
      deliveryQuotedAt = new Date();
      deliveryLat = resolved.snapshot.lat;
      deliveryLng = resolved.snapshot.lng;
    } else if (
      address &&
      address === (order.address || "").trim() &&
      order.fulfillment === "delivery"
    ) {
      if (order.deliveryDistanceMeters != null) {
        const repriced = repriceSavedStudioDistance({
          distanceMeters: order.deliveryDistanceMeters,
          subtotalVnd: subtotal,
          settings,
        });
        if (!repriced.ok) {
          redirect(`/admin/orders/${id}/edit?error=quote_required`);
        }
        deliveryFee = repriced.feeVnd;
        deliveryDistanceMeters = repriced.distanceMeters;
        deliveryPricingVersion = repriced.pricingVersion;
      } else {
        deliveryFee = Math.max(0, order.deliveryFee ?? 0);
      }
    } else {
      redirect(`/admin/orders/${id}/edit?error=quote_required`);
    }
  }

  const deliveryTotal = subtotal + deliveryFee;
  const alreadyReceived = Math.max(0, order.depositAmount || 0);
  if (deliveryTotal < alreadyReceived && order.paymentStatus !== "cod") {
    redirect(`/admin/orders/${id}/edit?error=total_below_received`);
  }
  const nextDeposit =
    paymentStatus === "deposit" ? depositAmount : 0;
  const nextAddress =
    fulfillment === "pickup"
      ? address || "Pickup at studio"
      : quotedAddress;

  const { diffOrderFields, summarizeFieldChanges, ORDER_EDIT_TRACKED_FIELDS } =
    await import("@/lib/order-activity");

  const before: Record<string, unknown> = {
    customerName: order.customerName,
    phone: order.phone,
    email: order.email,
    address: order.address,
    zone: order.zone,
    deliveryDate: order.deliveryDate,
    deliveryTime: order.deliveryTime,
    productionDate: order.productionDate,
    fulfillment: order.fulfillment,
    recipientName: order.recipientName,
    recipientPhone: order.recipientPhone,
    notes: order.notes,
    cardMessage: order.cardMessage,
    hotelName: order.hotelName,
    roomNumber: order.roomNumber,
    anonymousSender: order.anonymousSender,
    paymentStatus: order.paymentStatus,
    depositAmount: order.depositAmount,
    deliveryFee: order.deliveryFee ?? 0,
    subtotal: order.subtotal,
    deliveryTotal: order.deliveryTotal,
  };
  const after: Record<string, unknown> = {
    customerName,
    phone: phone || "—",
    email,
    address: nextAddress,
    zone,
    deliveryDate,
    deliveryTime,
    productionDate,
    fulfillment,
    recipientName,
    recipientPhone,
    notes,
    cardMessage,
    hotelName,
    roomNumber,
    anonymousSender,
    paymentStatus,
    depositAmount: nextDeposit,
    deliveryFee,
    subtotal,
    deliveryTotal,
  };

  const itemChanged =
    itemUpdates.length > 0 &&
    itemUpdates.some((item) => {
      const prev = order.items.find((row) => row.id === item.id);
      if (!prev) return true;
      return (
        prev.name !== item.name ||
        prev.qty !== item.qty ||
        prev.price !== item.price
      );
    });

  const changes = diffOrderFields(
    before,
    after,
    [...ORDER_EDIT_TRACKED_FIELDS],
  );
  if (itemChanged) {
    changes.push({
      field: "items",
      from: "previous",
      to: "updated",
    });
  }

  if (!changes.length) {
    redirect(`/admin/orders/${id}?saved=1&noop=1`);
  }

  await prisma.$transaction(async (tx) => {
    for (const item of itemUpdates) {
      const previous = order.items.find((row) => row.id === item.id);
      let invoiceName: { nameVi?: string | null } = {};
      if (previous && previous.name !== item.name) {
        const { resolveVietnameseItemNames } = await import("@/lib/invoices/item-names");
        const [resolved] = await resolveVietnameseItemNames(tx, [
          { ...previous, name: item.name, nameVi: null },
        ]);
        invoiceName = { nameVi: resolved.nameVi };
      }
      await tx.orderItem.update({
        where: { id: item.id },
        data: { name: item.name, qty: item.qty, price: item.price, ...invoiceName },
      });
    }
    await tx.order.update({
      where: { id },
      data: {
        customerName,
        phone: phone || "—",
        email,
        address: nextAddress,
        zone,
        deliveryDate,
        deliveryTime,
        productionDate,
        fulfillment,
        recipientName,
        recipientPhone,
        notes,
        cardMessage,
        hotelName,
        roomNumber,
        anonymousSender,
        paymentStatus,
        depositAmount: nextDeposit,
        deliveryFee,
        deliveryKm:
          deliveryDistanceMeters == null
            ? null
            : Math.round(deliveryDistanceMeters / 1000),
        deliveryDistanceMeters,
        deliveryPricingVersion,
        deliveryProvider,
        deliveryQuotedAt,
        deliveryLat,
        deliveryLng,
        subtotal,
        deliveryTotal,
        version: { increment: 1 },
      },
    });
  });

  if (order.paymentStatus !== "refunded" && paymentStatus === "refunded") {
    try {
      const { notifyStudioPaymentConfirmed } = await import(
        "@/lib/mail/order-notify"
      );
      await notifyStudioPaymentConfirmed({
        orderId: order.id,
        reference: order.saleCode || order.reference,
        customerName: order.customerName,
        phone: order.phone,
        amount: order.depositAmount || order.deliveryTotal,
        citySlug: order.branch?.city.slug || null,
        fulfillment: order.fulfillment,
        paymentStatus: "refunded",
        remain: 0,
        total: order.deliveryTotal,
        event: "refunded",
        paymentId: `refunded:${order.id}`,
        productionDate: order.productionDate,
        deliveryDate: order.deliveryDate,
        deliveryTime: order.deliveryTime,
      });
    } catch (error) {
      console.error("[studio-order] refund email failed", error);
    }
  }

  const changedSummary = summarizeFieldChanges(changes);
  await writeStaffAudit({
    staff,
    action: "order.update",
    entityType: "order",
    entityId: id,
    summary: `Edited ${changedSummary} · ${order.saleCode || order.reference}`,
    meta: {
      changes,
      paymentStatus,
    },
  });

  if (order.source === "studio") {
    const { syncStudioPaymentIntents } = await import(
      "@/lib/payments/studio-intents"
    );
    await syncStudioPaymentIntents(id);
  }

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

  let previousJournalSlug: string | null = null;
  let previousJournalPublished = false;

  if (id) {
    const current = await prisma.journalPost.findUnique({ where: { id } });
    if (!current) redirect("/admin/journal");
    previousJournalSlug = current.slug;
    previousJournalPublished = current.published;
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
  {
    const { scheduleIndexNow } = await import("@/lib/indexnow/queue");
    const { journalChangeUrls } = await import("@/lib/indexnow/events");
    await scheduleIndexNow(
      journalChangeUrls({
        kind: "save",
        slug,
        previousSlug: previousJournalSlug,
        published,
        previouslyPublished: previousJournalPublished,
      }),
      published ? "journal.publish" : "journal.update",
    );
  }
  redirect("/admin/journal");
}

export async function deleteJournalPostAction(formData: FormData) {
  await requireAdmin("manager");
  const id = String(formData.get("id") || "");
  if (id) {
    const existing = await prisma.journalPost.findUnique({
      where: { id },
      select: { slug: true, published: true },
    });
    await prisma.journalPost.delete({ where: { id } });
    if (existing?.slug) {
      const { scheduleIndexNow } = await import("@/lib/indexnow/queue");
      const { journalChangeUrls } = await import("@/lib/indexnow/events");
      await scheduleIndexNow(
        journalChangeUrls({
          kind: "delete",
          slug: existing.slug,
          published: existing.published,
          previouslyPublished: existing.published,
        }),
        "journal.delete",
      );
    }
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
  {
    const { scheduleIndexNow } = await import("@/lib/indexnow/queue");
    const { localeUrls } = await import("@/lib/indexnow/urls");
    await scheduleIndexNow(localeUrls("/custom"), "builder.update");
  }
  redirect("/admin/builder?saved=1");
}

export async function resetBuilderSettingsAction() {
  await requireAdmin("manager");
  const { DEFAULT_BUILDER_CATALOG } = await import("@/data/bouquet-builder");
  const { saveBuilderCatalog } = await import("@/lib/builder-settings");
  await saveBuilderCatalog(structuredClone(DEFAULT_BUILDER_CATALOG));
  revalidateCustomBuilderPaths();
  {
    const { scheduleIndexNow } = await import("@/lib/indexnow/queue");
    const { localeUrls } = await import("@/lib/indexnow/urls");
    await scheduleIndexNow(localeUrls("/custom"), "builder.reset");
  }
  redirect("/admin/builder?saved=1");
}

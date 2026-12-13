"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/admin-auth";
import type { StaffRole } from "@/lib/staff-roles";
import { bumpPromotionsCache } from "@/lib/shop-cache";
import { MAX_PROMO_PERCENT } from "@/lib/promotions";
import { parseYmd, startOfDaySaigon } from "@/lib/saigon-date";

async function requireAdmin(minRole: StaffRole = "manager") {
  return requireStaff({ minRole });
}

function endOfDaySaigon(ymd: string) {
  return new Date(`${ymd}T23:59:59.999+07:00`);
}

function parseProductSlugs(raw: string) {
  return [
    ...new Set(
      raw
        .split(/[\s,;]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ];
}

export async function savePromotionAction(formData: FormData) {
  await requireAdmin("manager");

  const id = String(formData.get("id") || "").trim();
  const name = String(formData.get("name") || "").trim();
  const percentOff = Math.round(Number(formData.get("percentOff") || 0));
  const startYmd = parseYmd(String(formData.get("startsOn") || ""));
  const endYmd = parseYmd(String(formData.get("endsOn") || ""));
  const active = formData.get("active") === "on";
  const cityId = String(formData.get("cityId") || "").trim() || null;
  const categoryId = String(formData.get("categoryId") || "").trim() || null;
  const productSlugs = parseProductSlugs(
    String(formData.get("productSlugs") || ""),
  );

  if (
    !name ||
    !startYmd ||
    !endYmd ||
    percentOff < 1 ||
    percentOff > MAX_PROMO_PERCENT
  ) {
    redirect("/admin/promotions?error=1");
  }

  const startsAt = startOfDaySaigon(startYmd);
  const endsAt = endOfDaySaigon(endYmd);
  if (endsAt.getTime() < startsAt.getTime()) {
    redirect("/admin/promotions?error=1");
  }

  let productIds: string[] = [];
  if (productSlugs.length) {
    const found = await prisma.product.findMany({
      where: { slug: { in: productSlugs } },
      select: { id: true, slug: true },
    });
    if (found.length !== productSlugs.length) {
      redirect("/admin/promotions?error=products");
    }
    productIds = found.map((p) => p.id);
  }

  const data = {
    name,
    percentOff,
    startsAt,
    endsAt,
    active,
    cityId,
    categoryId,
  };

  let promotionId = id;
  if (id) {
    const current = await prisma.promotion.findUnique({ where: { id } });
    if (!current) redirect("/admin/promotions");
    await prisma.promotion.update({ where: { id }, data });
    await prisma.promotionProduct.deleteMany({ where: { promotionId: id } });
  } else {
    const created = await prisma.promotion.create({ data });
    promotionId = created.id;
  }

  if (productIds.length && promotionId) {
    await prisma.promotionProduct.createMany({
      data: productIds.map((productId) => ({
        promotionId,
        productId,
      })),
    });
  }

  bumpPromotionsCache();
  revalidatePath("/admin/promotions");
  for (const loc of ["vi", "en", "ru", "ko", "zh"]) {
    revalidatePath(`/${loc}/shop`);
  }
  {
    const { scheduleIndexNow } = await import("@/lib/indexnow/queue");
    const { productUrls, shopListingUrls } = await import("@/lib/indexnow/urls");
    const urls = [...shopListingUrls()];
    for (const slug of productSlugs) urls.push(...productUrls(slug));
    await scheduleIndexNow(urls, "promotion.save");
  }
  redirect("/admin/promotions?saved=1");
}

export async function deletePromotionAction(formData: FormData) {
  await requireAdmin("manager");
  const id = String(formData.get("id") || "").trim();
  if (id) {
    await prisma.promotion.delete({ where: { id } });
  }
  bumpPromotionsCache();
  revalidatePath("/admin/promotions");
  for (const loc of ["vi", "en", "ru", "ko", "zh"]) {
    revalidatePath(`/${loc}/shop`);
  }
  {
    const { scheduleIndexNow } = await import("@/lib/indexnow/queue");
    const { shopListingUrls } = await import("@/lib/indexnow/urls");
    await scheduleIndexNow(shopListingUrls(), "promotion.delete");
  }
  redirect("/admin/promotions?saved=1");
}

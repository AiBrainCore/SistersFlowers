"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/admin-auth";
import { BRAND } from "@/lib/brand";
import { parseMerchantLocale } from "@/lib/google-merchant/locale";

async function requireAdmin() {
  await requireStaff({ minRole: "owner" });
}

export async function saveGoogleMerchantSettingsAction(formData: FormData) {
  await requireAdmin();
  const enabled = formData.get("enabled") === "on";
  const submittedLocale = formData.get("defaultLocale");
  const defaultLocale =
    typeof submittedLocale === "string"
      ? parseMerchantLocale(submittedLocale)
      : undefined;
  const submittedCity = formData.get("defaultCitySlug");
  const defaultCitySlug =
    typeof submittedCity === "string" && submittedCity.trim()
      ? submittedCity.trim()
      : undefined;
  const brand =
    String(formData.get("brand") || BRAND.name).trim() || BRAND.name;
  const googleProductCategory =
    String(formData.get("googleProductCategory") || "").trim() ||
    "Arts & Entertainment > Party & Celebration > Gift Giving > Fresh Cut Flowers";
  const shippingRaw = String(formData.get("shippingFlatVnd") || "").trim();
  const shippingFlatVnd =
    shippingRaw === ""
      ? null
      : Number.isFinite(Number(shippingRaw))
        ? Math.max(0, Math.round(Number(shippingRaw)))
        : null;

  await prisma.googleMerchantSetting.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      enabled,
      defaultLocale: defaultLocale ?? "vi",
      defaultCitySlug: defaultCitySlug ?? "danang",
      brand,
      googleProductCategory,
      shippingFlatVnd,
    },
    update: {
      enabled,
      defaultLocale,
      defaultCitySlug,
      brand,
      googleProductCategory,
      shippingFlatVnd,
    },
  });

  revalidatePath("/admin/shopping");
  revalidatePath("/feeds/google-merchant.xml");
  revalidatePath("/feeds/google-merchant.txt");
  revalidatePath("/feeds/google-local-inventory.xml");
  revalidatePath("/feeds/google-local-inventory.txt");
  redirect("/admin/shopping?saved=settings");
}

export async function setProductGoogleShoppingAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") || "").trim();
  const include = String(formData.get("include") || "") === "1";
  if (!id) redirect("/admin/shopping?error=1");

  await prisma.product.update({
    where: { id },
    data: { googleShopping: include },
  });

  revalidatePath("/admin/shopping");
  revalidatePath("/admin/products");
  revalidatePath(`/admin/products/${id}`);
  revalidatePath("/feeds/google-merchant.xml");
  revalidatePath("/feeds/google-merchant.txt");
  revalidatePath("/feeds/google-local-inventory.xml");
  revalidatePath("/feeds/google-local-inventory.txt");
  const query = String(formData.get("q") || "").trim().slice(0, 100);
  redirect(
    `/admin/shopping?saved=product${query ? `&q=${encodeURIComponent(query)}` : ""}`,
  );
}

export async function enableAllPublishedGoogleShoppingAction() {
  await requireAdmin();
  await prisma.product.updateMany({
    where: { published: true },
    data: { googleShopping: true },
  });
  revalidatePath("/admin/shopping");
  revalidatePath("/feeds/google-merchant.xml");
  revalidatePath("/feeds/google-merchant.txt");
  revalidatePath("/feeds/google-local-inventory.xml");
  revalidatePath("/feeds/google-local-inventory.txt");
  redirect("/admin/shopping?saved=enable-all");
}

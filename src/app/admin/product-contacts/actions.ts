"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { validContactSettings } from "@/lib/product-contact-settings";

export async function saveProductContactSettings(form: FormData) {
  await requireStaff({ minRole: "owner" });
  const value = (key: string) => String(form.get(key) ?? "").trim();
  const settings = { citySlug: value("citySlug"), zaloUrl: value("zaloUrl"),
    messengerUrl: value("messengerUrl"), whatsappDigits: value("whatsappDigits"), phoneDigits: value("phoneDigits") };
  if (!validContactSettings(settings)) redirect("/admin/product-contacts?error=1");
  await prisma.productContactSettings.upsert({ where: { citySlug: settings.citySlug }, create: settings, update: settings });
  revalidatePath("/[locale]/shop/[slug]", "page");
  redirect("/admin/product-contacts?saved=1");
}

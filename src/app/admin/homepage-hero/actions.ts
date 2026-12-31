"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { HOME_HERO_SETTING_ID } from "@/lib/homepage-hero-settings";
import {
  HOME_HERO_IMAGE_MAX,
  homeHeroFormText,
  isHomeHeroTemplate,
  parseHomeHeroCampaignForm,
  type HomeHeroIssue,
} from "@/lib/homepage-hero-validation";
import { ProductImageError, storeProductImage } from "@/lib/product-image";
import { writeStaffAudit } from "@/lib/staff-audit";

export type HomeHeroActionState = { saved?: true; issue?: HomeHeroIssue };

const editorPath = "/admin/homepage-hero";

function refreshHero() {
  revalidatePath(editorPath);
  revalidatePath(`${editorPath}/preview`);
  revalidatePath("/[locale]", "page");
}

function failed(code: HomeHeroIssue["code"]): HomeHeroActionState {
  return { issue: { code } };
}

function validCampaignId(id: string) {
  return /^[a-z0-9]{1,40}$/.test(id);
}

export async function saveHomeHeroLayout(
  _: HomeHeroActionState, form: FormData,
): Promise<HomeHeroActionState> {
  const staff = await requireStaff({ pathname: editorPath });
  const template = homeHeroFormText(form, "template");
  if (!isHomeHeroTemplate(template)) return failed("templateInvalid");
  const data = { template, autoplay: form.has("autoplay"), christmasEnabled: form.has("christmasEnabled") };
  try {
    await prisma.homeHeroSetting.upsert({
      where: { id: HOME_HERO_SETTING_ID },
      create: { id: HOME_HERO_SETTING_ID, ...data },
      update: data,
    });
  } catch (error) {
    console.error("[homepage-hero] save layout", error);
    return failed("saveFailed");
  }
  await writeStaffAudit({
    staff, action: "homepage.hero.layout", entityType: "homepageHero",
    entityId: HOME_HERO_SETTING_ID, summary: template, meta: data,
  });
  refreshHero();
  return { saved: true };
}

function uploadedFile(form: FormData, key: string) {
  const entry = form.get(key);
  if (entry === null) return null;
  if (typeof entry === "string" || entry.size > HOME_HERO_IMAGE_MAX) {
    throw new ProductImageError("invalid_image", "Invalid hero upload");
  }
  return entry.size ? entry : null;
}

async function storeHeroPhoto(file: File, name: string, placement: "desktop" | "mobile") {
  const { image } = await storeProductImage({
    bytes: Buffer.from(await file.arrayBuffer()),
    slug: `${placement}-${name}`,
    productType: "homepage-hero",
  });
  return image;
}

export async function saveHomeHeroCampaign(
  id: string | null, _: HomeHeroActionState, form: FormData,
): Promise<HomeHeroActionState> {
  const staff = await requireStaff({ pathname: editorPath });
  const parsed = parseHomeHeroCampaignForm(form);
  if (!parsed.data) return { issue: parsed.issue };
  const { data } = parsed;
  if (id !== null && !validCampaignId(id)) return failed("notFound");
  let saved: { id: string };
  try {
    const desktopFile = uploadedFile(form, "desktopPhoto");
    const mobileFile = uploadedFile(form, "mobilePhoto");
    const existing = id ? await prisma.homeHeroCampaign.findUnique({
      where: { id }, select: { desktopImage: true },
    }) : null;
    if (id && !existing) return failed("notFound");
    if (!desktopFile && !existing?.desktopImage) return failed("imageRequired");

    const desktopImage = desktopFile ? await storeHeroPhoto(desktopFile, data.name, "desktop") : undefined;
    const mobileImage = mobileFile ? await storeHeroPhoto(mobileFile, data.name, "mobile")
      : form.has("clearMobile") ? "" : undefined;
    saved = id
      ? await prisma.homeHeroCampaign.update({
        where: { id },
        data: { ...data, ...(desktopImage !== undefined && { desktopImage }),
          ...(mobileImage !== undefined && { mobileImage }) },
        select: { id: true },
      })
      : await prisma.homeHeroCampaign.create({
        data: { ...data, desktopImage: desktopImage!, mobileImage: mobileImage ?? "" },
        select: { id: true },
      });
  } catch (error) {
    if (error instanceof ProductImageError) {
      if (error.code === "invalid_image") return failed("imageInvalid");
      console.error("[homepage-hero] upload campaign image", error);
      return failed("storageFailed");
    }
    console.error("[homepage-hero] save campaign", error);
    return failed("saveFailed");
  }
  await writeStaffAudit({
    staff, action: id ? "homepage.hero.campaign.update" : "homepage.hero.campaign.create",
    entityType: "homepageHeroCampaign", entityId: saved.id, summary: data.name,
    meta: { city: data.city, active: data.active, position: data.position },
  });
  refreshHero();
  // Reload the persisted campaign and show confirmation even when revalidation remounts the editor.
  redirect(`${editorPath}?edit=${saved.id}&saved=${Date.now()}#campaign-editor`);
}

export async function deleteHomeHeroCampaign(
  id: string,
): Promise<HomeHeroActionState> {
  const staff = await requireStaff({ pathname: editorPath });
  if (!validCampaignId(id)) return failed("notFound");
  try {
    await prisma.homeHeroCampaign.deleteMany({ where: { id } });
  } catch (error) {
    console.error("[homepage-hero] delete campaign", error);
    return failed("saveFailed");
  }
  await writeStaffAudit({
    staff, action: "homepage.hero.campaign.delete", entityType: "homepageHeroCampaign", entityId: id,
    summary: id,
  });
  refreshHero();
  redirect(editorPath);
}

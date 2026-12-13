"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/admin-auth";
import {
  processIndexNowQueue,
  retryFailedIndexNow,
  scheduleIndexNow,
} from "@/lib/indexnow/queue";
import { filterManualIndexNowUrls } from "@/lib/indexnow/manual";
import { localeUrls, normalizeIndexNowUrls } from "@/lib/indexnow/urls";

export async function submitIndexNowManualAction(formData: FormData) {
  await requireStaff({ minRole: "owner" });
  const raw = String(formData.get("urls") || "");
  const urls = raw
    .split(/[\s,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
  await scheduleIndexNow(await filterManualIndexNowUrls(urls), "manual");
  revalidatePath("/admin/seo");
}

export async function submitIndexNowGroupAction(formData: FormData) {
  await requireStaff({ minRole: "owner" });
  const group = String(formData.get("group") || "");
  const paths: Record<string, string[]> = {
    home: localeUrls(""),
    shop: localeUrls("/shop"),
    delivery: localeUrls("/delivery"),
    contact: localeUrls("/contact"),
    journal: localeUrls("/journal"),
    workshops: localeUrls("/workshops"),
  };
  await scheduleIndexNow(paths[group] || [], `manual:${group}`);
  revalidatePath("/admin/seo");
}

export async function retryIndexNowAction(formData: FormData) {
  await requireStaff({ minRole: "owner" });
  const id = String(formData.get("id") || "");
  if (id) await retryFailedIndexNow(id);
  revalidatePath("/admin/seo");
}

export async function processIndexNowAction() {
  await requireStaff({ minRole: "owner" });
  await processIndexNowQueue(10);
  revalidatePath("/admin/seo");
}

export async function previewIndexNowUrls(raw: string) {
  return normalizeIndexNowUrls(raw.split(/[\s,]+/));
}

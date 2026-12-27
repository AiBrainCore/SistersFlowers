"use server";

import { revalidatePath, revalidateTag, updateTag } from "next/cache";
import { syncGoogleReviewsViaOpenAI } from "@/lib/google-reviews-sync";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin-auth";
import { moderateProductReview } from "@/lib/product-reviews";
import { SHOP_CATALOG_TAG } from "@/lib/shop-cache";

async function moderate(formData: FormData, status: "approved" | "hidden") {
  await requireStaff({ minRole: "manager" });
  const id = String(formData.get("id") || "").trim();
  if (!id) redirect("/admin/reviews?error=1");
  const previous = String(formData.get("filter") || "");
  const filter = ["pending", "approved", "hidden"].includes(previous)
    ? previous
    : status;
  let updated;
  try {
    updated = await moderateProductReview({ id, status });
  } catch {
    redirect(`/admin/reviews?status=${filter}&error=1`);
  }
  revalidateTag(SHOP_CATALOG_TAG, { expire: 0 });
  revalidateTag(`product:${updated.product.slug}`, { expire: 0 });
  revalidatePath("/admin/reviews");
  revalidatePath(`/admin/reviews`);
  redirect(`/admin/reviews?status=${filter}&saved=1`);
}

export async function approveProductReviewAction(formData: FormData) {
  await moderate(formData, "approved");
}

export async function hideProductReviewAction(formData: FormData) {
  await moderate(formData, "hidden");
}

export async function refreshGoogleReviewsAction() {
  await requireStaff({ minRole: "owner", pathname: "/admin/reviews" });
  let updated = 0;
  let complete = false;
  try {
    const result = await syncGoogleReviewsViaOpenAI({ force: true });
    updated = result.studios.filter((s) => s.synced).length;
    complete = result.ok && updated === 2;
  } catch (error) {
    console.warn("[google-reviews-sync] Manual refresh failed", error);
  }
  updateTag("google-reviews");
  revalidatePath("/admin/reviews");
  revalidatePath("/", "layout");
  redirect(
    complete ? "/admin/reviews?refreshed=1" : "/admin/reviews?error=refresh",
  );
}

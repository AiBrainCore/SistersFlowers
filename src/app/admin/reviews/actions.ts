"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin-auth";
import { moderateProductReview } from "@/lib/product-reviews";
import { SHOP_CATALOG_TAG } from "@/lib/shop-cache";

async function moderate(formData: FormData, status: "approved" | "hidden") {
  await requireStaff({ minRole: "manager" });
  const id = String(formData.get("id") || "").trim();
  if (!id) redirect("/admin/reviews?error=1");
  const updated = await moderateProductReview({ id, status });
  revalidateTag(SHOP_CATALOG_TAG, { expire: 0 });
  revalidateTag(`product:${updated.product.slug}`, { expire: 0 });
  revalidatePath("/admin/reviews");
  revalidatePath(`/admin/reviews`);
  redirect(`/admin/reviews?status=${status === "approved" ? "approved" : "hidden"}&saved=1`);
}

export async function approveProductReviewAction(formData: FormData) {
  await moderate(formData, "approved");
}

export async function hideProductReviewAction(formData: FormData) {
  await moderate(formData, "hidden");
}

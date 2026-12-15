"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin-auth";
import { writeStaffAudit } from "@/lib/staff-audit";
import { canConfigureAnimationStudio } from "@/features/animation-studio/authz";
import { AnimationStudioError } from "@/features/animation-studio/errors";
import { removeFalProviderKey, saveFalProviderKey } from "@/features/animation-studio/provider-secrets";
import { checkFalConnection, readFalAccountUsage } from "@/features/animation-studio/provider-settings";

const PATH = "/admin/animation/settings/providers";

function fail(error: unknown): never {
  const code = error instanceof AnimationStudioError ? error.code : "failed";
  redirect(`${PATH}?error=${encodeURIComponent(code)}`);
}

async function requireOwner() {
  const staff = await requireStaff();
  if (!canConfigureAnimationStudio(staff.role)) redirect("/admin?denied=1");
  return staff;
}

export async function saveFalKeyAction(formData: FormData) {
  const staff = await requireOwner();
  const submitted = String(formData.get("apiKey") || "");
  try {
    const result = await saveFalProviderKey(submitted, staff.id);
    await writeStaffAudit({
      staff,
      action: result.replaced ? "animation.provider.key.replace" : "animation.provider.key.save",
      entityType: "animation_provider",
      entityId: "fal",
      summary: result.replaced ? "Replaced the encrypted fal API key" : "Saved the encrypted fal API key",
    });
  } catch (error) {
    fail(error);
  }
  revalidatePath(PATH);
  redirect(`${PATH}?saved=1`);
}

export async function removeFalKeyAction() {
  const staff = await requireOwner();
  try {
    await removeFalProviderKey(staff.id);
    await writeStaffAudit({
      staff,
      action: "animation.provider.key.remove",
      entityType: "animation_provider",
      entityId: "fal",
      summary: "Removed the encrypted fal API key",
    });
  } catch (error) {
    fail(error);
  }
  revalidatePath(PATH);
  redirect(`${PATH}?removed=1`);
}

export async function checkFalKeyAction() {
  const staff = await requireOwner();
  const result = await checkFalConnection();
  await writeStaffAudit({
    staff,
    action: "animation.provider.check",
    entityType: "animation_provider",
    entityId: "fal",
    summary: `fal connection check ${result.reason}`,
  });
  revalidatePath(PATH);
  redirect(`${PATH}?check=${encodeURIComponent(result.reason)}`);
}

export async function readFalUsageAction() {
  const staff = await requireOwner();
  const usage = await readFalAccountUsage();
  await writeStaffAudit({
    staff,
    action: "animation.provider.usage",
    entityType: "animation_provider",
    entityId: "fal",
    summary: `fal balance ${usage.balanceReason}; usage ${usage.usageReason}`,
  });
  revalidatePath(PATH);
  const params = new URLSearchParams({
    balance: usage.balanceReason,
    usage: usage.usageReason,
  });
  if (usage.balance) params.set("amount", usage.balance);
  if (usage.currency) params.set("currency", usage.currency);
  if (usage.usageTotal) params.set("spent", usage.usageTotal);
  redirect(`${PATH}?${params.toString()}`);
}

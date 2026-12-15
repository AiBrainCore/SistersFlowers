"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin-auth";
import { writeStaffAudit } from "@/lib/staff-audit";
import { canApproveAnimationStudio, canConfigureAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { AnimationStudioError } from "@/features/animation-studio/errors";
import { checkFalConnection, disablePaidMedia } from "@/features/animation-studio/provider-settings";
import { approvePilotPermit, prepareIvoryPilot, rateComparisonItem } from "@/features/animation-studio/pilot";
import { isCityScope } from "@/lib/staff-roles";

function fail(path: string, error: unknown): never {
  const code = error instanceof AnimationStudioError ? error.code : "failed";
  redirect(`${path}?error=${encodeURIComponent(code)}`);
}

export async function checkFalConnectionAction() {
  const staff = await requireStaff();
  if (!canConfigureAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const result = await checkFalConnection();
  await writeStaffAudit({
    staff,
    action: "animation.provider.check",
    entityType: "animation_provider",
    entityId: "fal",
    summary: `fal connection check ${result.reason}`,
  });
  revalidatePath("/admin/animation/providers");
  redirect(`/admin/animation/providers?check=${encodeURIComponent(result.reason)}`);
}

export async function disablePaidMediaAction() {
  const staff = await requireStaff();
  if (!canConfigureAnimationStudio(staff.role)) redirect("/admin?denied=1");
  await disablePaidMedia(staff.id);
  await writeStaffAudit({
    staff,
    action: "animation.provider.stop",
    entityType: "animation_provider",
    entityId: "fal",
    summary: "Disabled paid media generation",
  });
  revalidatePath("/admin/animation/providers");
  redirect("/admin/animation/providers");
}

export async function prepareIvoryPilotAction(formData: FormData) {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role) || !isCityScope(staff.cityScope)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/pilot`;
  try {
    await prepareIvoryPilot({ seriesId, staffId: staff.id, staff: { cityScope: staff.cityScope } });
    await writeStaffAudit({
      staff,
      action: "animation.pilot.prepare",
      entityType: "animation_series",
      entityId: seriesId,
      summary: "Prepared Ivory pilot draft without paid generation",
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function approvePilotPermitAction(formData: FormData) {
  const staff = await requireStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/pilot`;
  try {
    await approvePilotPermit({
      permitId: String(formData.get("permitId") || ""),
      seriesId,
      staffId: staff.id,
      staff: { cityScope: staff.cityScope },
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function rateComparisonAction(formData: FormData) {
  const staff = await requireStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/compare`;
  const score = (name: string) => {
    const raw = String(formData.get(name) || "");
    return raw ? Number(raw) : null;
  };
  try {
    await rateComparisonItem({
      comparisonId: String(formData.get("comparisonId") || ""),
      seriesId,
      modelId: String(formData.get("modelId") || ""),
      resolution: String(formData.get("resolution") || ""),
      scores: {
        consistency: score("consistency"),
        expression: score("expression"),
        motion: score("motion"),
        artifacts: score("artifacts"),
        socialFit: score("socialFit"),
      },
      staff: { cityScope: staff.cityScope },
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

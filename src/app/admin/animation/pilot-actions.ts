"use server";

import { revalidatePath } from "next/cache";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin-auth";
import { writeStaffAudit } from "@/lib/staff-audit";
import { canApproveAnimationStudio, canConfigureAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { AnimationStudioError } from "@/features/animation-studio/errors";
import {
  checkFalConnection,
  disablePaidMedia,
  enablePaidMediaForPilot,
} from "@/features/animation-studio/provider-settings";
import {
  approvePilotPermit,
  prepareFirstIvoryShotPermit,
  prepareIvoryHeroForFirstShot,
  prepareIvoryPilot,
  rateComparisonItem,
  runFirstIvoryShot,
} from "@/features/animation-studio/pilot";
import { finalizePaidMediaGeneration } from "@/features/animation-studio/media-generation";
import { isCityScope } from "@/lib/staff-roles";

function fail(path: string, error: unknown): never {
  // next/navigation redirect() throws; must not be turned into ?error=failed.
  if (isRedirectError(error)) throw error;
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

export async function enablePaidMediaForPilotAction() {
  const staff = await requireStaff();
  if (!canConfigureAnimationStudio(staff.role)) redirect("/admin?denied=1");
  try {
    await enablePaidMediaForPilot(staff.id);
    await writeStaffAudit({
      staff,
      action: "animation.provider.paid.enable",
      entityType: "animation_provider",
      entityId: "fal",
      summary: "Enabled paid media for pilot; publishing stayed off",
    });
  } catch (error) {
    fail("/admin/animation/providers", error);
  }
  revalidatePath("/admin/animation/providers");
  redirect("/admin/animation/providers?paid=on");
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

export async function prepareIvoryHeroForFirstShotAction(formData: FormData) {
  const staff = await requireStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/pilot`;
  try {
    const prepared = await prepareIvoryHeroForFirstShot({
      seriesId,
      staffId: staff.id,
      staff: { cityScope: staff.cityScope },
    });
    await writeStaffAudit({
      staff,
      action: "animation.pilot.ivory_hero.prepare",
      entityType: "animation_series",
      entityId: seriesId,
      summary: prepared.alreadyReady
        ? "Ivory hero already media-ready for first shot"
        : "Prepared Ivory hero reference and approved asset for media (no paid call)",
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(`${path}?hero=ready`);
}

export async function prepareFirstIvoryShotAction(formData: FormData) {
  const staff = await requireStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/pilot`;
  try {
    await prepareFirstIvoryShotPermit({
      seriesId,
      staffId: staff.id,
      staff: { cityScope: staff.cityScope },
    });
    await writeStaffAudit({
      staff,
      action: "animation.pilot.first_shot.prepare",
      entityType: "animation_series",
      entityId: seriesId,
      summary: "Prepared first Ivory Wan 480p permit without paid generation",
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function runFirstIvoryShotAction(formData: FormData) {
  const staff = await requireStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/pilot`;
  try {
    const request = await runFirstIvoryShot({
      seriesId,
      staffId: staff.id,
      staff: { cityScope: staff.cityScope },
    });
    await writeStaffAudit({
      staff,
      action: "animation.pilot.first_shot.run",
      entityType: "animation_media",
      entityId: request.id,
      summary: "Submitted first Ivory Wan 480p shot to fal",
    });
    revalidatePath(path);
    redirect(`${path}?shot=${encodeURIComponent(request.id)}&status=${encodeURIComponent(request.status)}`);
  } catch (error) {
    fail(path, error);
  }
}

export async function finalizeFirstIvoryShotAction(formData: FormData) {
  const staff = await requireStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/pilot`;
  try {
    const finished = await finalizePaidMediaGeneration({
      requestId: String(formData.get("requestId") || ""),
    });
    await writeStaffAudit({
      staff,
      action: "animation.pilot.first_shot.finalize",
      entityType: "animation_media",
      entityId: finished.id,
      summary: "Fetched first Ivory shot result",
    });
    revalidatePath(path);
    redirect(`${path}?shot=${encodeURIComponent(finished.id)}&status=${encodeURIComponent(finished.status)}`);
  } catch (error) {
    fail(path, error);
  }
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

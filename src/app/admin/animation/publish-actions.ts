"use server";

import { revalidatePath } from "next/cache";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin-auth";
import { writeStaffAudit } from "@/lib/staff-audit";
import { canApproveAnimationStudio } from "@/features/animation-studio/authz";
import { AnimationStudioError } from "@/features/animation-studio/errors";
import { reconcileFalMediaRequest } from "@/features/animation-studio/fal-reconcile";
import { importIvoryS01E01V8 } from "@/features/animation-studio/ivory-v8-import";
import { importIvoryS01E01V17 } from "@/features/animation-studio/ivory-v17-import";
import { importProductionPackage } from "@/features/animation-studio/production-import";
import { uploadEpisodeMaster } from "@/features/animation-studio/simple-master-upload";
import {
  markEpisodeReady,
  publishEpisodeToSite,
  unpublishEpisode,
} from "@/features/animation-studio/series-publishing";

function fail(path: string, error: unknown): never {
  // Successful redirect() throws; must not become ?error=failed.
  if (isRedirectError(error)) throw error;
  const code = error instanceof AnimationStudioError ? error.code : "failed";
  redirect(`${path}?error=${encodeURIComponent(code)}`);
}

export async function markEpisodeReadyAction(formData: FormData) {
  const staff = await requireStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const episodeId = String(formData.get("episodeId") || "");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/publishing`;
  try {
    await markEpisodeReady(episodeId);
    await writeStaffAudit({
      staff,
      action: "animation.episode.ready",
      entityType: "animation_episode",
      entityId: episodeId,
      summary: "Marked episode ready for publish review",
    });
    revalidatePath(path);
    if (seriesId) revalidatePath(`/admin/animation/series/${seriesId}`);
    redirect(`${path}?ok=ready`);
  } catch (error) {
    fail(path, error);
  }
}

export async function publishEpisodeAction(formData: FormData) {
  const staff = await requireStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const episodeId = String(formData.get("episodeId") || "");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/publishing`;
  try {
    await publishEpisodeToSite({ episodeId, staffId: staff.id });
    await writeStaffAudit({
      staff,
      action: "animation.episode.publish",
      entityType: "animation_episode",
      entityId: episodeId,
      summary: "Published episode to site (manual approval)",
    });
    revalidatePath(path);
    revalidatePath("/en/series/ivory");
    if (seriesId) revalidatePath(`/admin/animation/series/${seriesId}`);
    redirect(`${path}?ok=published`);
  } catch (error) {
    fail(path, error);
  }
}

export async function unpublishEpisodeAction(formData: FormData) {
  const staff = await requireStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const episodeId = String(formData.get("episodeId") || "");
  const path = `/admin/animation/publishing`;
  try {
    await unpublishEpisode({ episodeId, staffId: staff.id });
    await writeStaffAudit({
      staff,
      action: "animation.episode.unpublish",
      entityType: "animation_episode",
      entityId: episodeId,
      summary: "Archived published episode",
    });
    revalidatePath(path);
    redirect(`${path}?ok=archived`);
  } catch (error) {
    fail(path, error);
  }
}

export async function reconcileFalShotAction(formData: FormData) {
  const staff = await requireStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const requestId = String(formData.get("providerRequestId") || "").trim();
  const episodeId = String(formData.get("episodeId") || "").trim() || undefined;
  const path = `/admin/animation/series/${seriesId}/pilot`;
  try {
    const result = await reconcileFalMediaRequest({
      seriesId,
      requestId,
      staffId: staff.id,
      episodeId,
      modelId: "wan-2.2-turbo-image-to-video",
      endpoint: "fal-ai/wan/v2.2-a14b/image-to-video/turbo",
    });
    await writeStaffAudit({
      staff,
      action: "animation.fal.reconcile",
      entityType: "animation_asset",
      entityId: result.assetId,
      summary: `Reconciled fal request ${requestId} without regenerating`,
    });
    revalidatePath(path);
    redirect(`${path}?hero=ready&shot=${encodeURIComponent(result.mediaRequestId || result.assetId)}&status=succeeded`);
  } catch (error) {
    fail(path, error);
  }
}

export async function importIvoryV17Action(formData: FormData) {
  const staff = await requireStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/production-import`;
  const dryRun = String(formData.get("dryRun") || "") === "1";
  try {
    const result = await importIvoryS01E01V17({ staffId: staff.id, dryRun });
    await writeStaffAudit({
      staff,
      action: dryRun ? "animation.ivory_v17.dry_run" : "animation.ivory_v17.import",
      entityType: "animation_episode",
      entityId: result.episodeId,
      summary: dryRun
        ? "Dry-run IVORY S01E01 approved master import"
        : `Imported IVORY S01E01 approved master (${"idempotent" in result && result.idempotent ? "idempotent" : "applied"}; scenes=${"sceneCount" in result ? result.sceneCount : 12})`,
    });
    revalidatePath(path);
    if (result.episodeId) revalidatePath(`/admin/animation/episodes/${result.episodeId}`);
    revalidatePath("/admin/animation");
    redirect(
      `${path}?ok=${encodeURIComponent(dryRun ? "dry-run" : "imported")}&episode=${encodeURIComponent(result.episodeId)}`,
    );
  } catch (error) {
    fail(path, error);
  }
}

export async function uploadEpisodeMasterAction(formData: FormData) {
  const staff = await requireStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/production-import`;
  try {
    const master = formData.get("master");
    if (!(master instanceof File) || master.size <= 0) {
      throw new AnimationStudioError("missing_package_file");
    }
    const thumb = formData.get("thumbnail");
    const result = await uploadEpisodeMaster({
      seriesId,
      seasonNumber: Number(formData.get("seasonNumber") || 1),
      episodeNumber: Number(formData.get("episodeNumber") || 1),
      titleEn: String(formData.get("titleEn") || ""),
      masterBytes: Buffer.from(await master.arrayBuffer()),
      masterMimeType: master.type || "video/mp4",
      thumbnailBytes: thumb instanceof File && thumb.size > 0
        ? Buffer.from(await thumb.arrayBuffer())
        : undefined,
      thumbnailMimeType: thumb instanceof File ? thumb.type : undefined,
      staffId: staff.id,
    });
    await writeStaffAudit({
      staff,
      action: "animation.episode.master_upload",
      entityType: "animation_episode",
      entityId: result.episodeId,
      summary: `Uploaded episode master (version ${result.versionNumber})`,
    });
    revalidatePath(path);
    revalidatePath(`/admin/animation/episodes/${result.episodeId}`);
    redirect(`${path}?ok=uploaded&episode=${encodeURIComponent(result.episodeId)}`);
  } catch (error) {
    fail(path, error);
  }
}

export async function importIvoryV8Action(formData: FormData) {
  const staff = await requireStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/production-import`;
  const dryRun = String(formData.get("dryRun") || "") === "1";
  try {
    const result = await importIvoryS01E01V8({ staffId: staff.id, dryRun });
    await writeStaffAudit({
      staff,
      action: dryRun ? "animation.ivory_v8.dry_run" : "animation.ivory_v8.import",
      entityType: "animation_episode",
      entityId: result.episodeId,
      summary: dryRun
        ? "Dry-run IVORY S01E01 V8 import"
        : `Imported IVORY S01E01 V8 master (${"idempotent" in result && result.idempotent ? "idempotent" : "applied"})`,
    });
    revalidatePath(path);
    if (result.episodeId) revalidatePath(`/admin/animation/episodes/${result.episodeId}`);
    revalidatePath("/admin/animation");
    redirect(
      `${path}?ok=${encodeURIComponent(dryRun ? "v8-dry-run" : "v8-imported")}&episode=${encodeURIComponent(result.episodeId)}`,
    );
  } catch (error) {
    fail(path, error);
  }
}

export async function importProductionPackageAction(formData: FormData) {
  const staff = await requireStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/production-import`;
  const dryRun = String(formData.get("dryRun") || "") === "1";
  try {
    const manifestRaw = String(formData.get("manifestJson") || "");
    const manifest = JSON.parse(manifestRaw) as unknown;
    const files: Array<{ path: string; bytes: Buffer }> = [];
    const entries = formData.getAll("files");
    const paths = String(formData.get("filePaths") || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i];
      if (!(entry instanceof File)) continue;
      const bytes = Buffer.from(await entry.arrayBuffer());
      files.push({ path: paths[i] || entry.name, bytes });
    }
    const result = await importProductionPackage({
      seriesId,
      manifest,
      files,
      staffId: staff.id,
      dryRun,
    });
    await writeStaffAudit({
      staff,
      action: dryRun ? "animation.production_import.dry_run" : "animation.production_import.apply",
      entityType: "animation_series",
      entityId: seriesId,
      summary: `Production package ${result.status}${result.reused ? " (idempotent reuse)" : ""}`,
    });
    revalidatePath(path);
    redirect(`${path}?ok=${encodeURIComponent(result.status)}&episode=${encodeURIComponent(result.episodeId || "")}`);
  } catch (error) {
    if (error instanceof SyntaxError) fail(path, new AnimationStudioError("invalid_manifest"));
    fail(path, error);
  }
}

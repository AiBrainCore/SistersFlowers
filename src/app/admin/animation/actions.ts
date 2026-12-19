"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin-auth";
import { writeStaffAudit } from "@/lib/staff-audit";
import {
  canApproveAnimationStudio,
  canConfigureAnimationStudio,
  canUseAnimationStudio,
} from "@/features/animation-studio/authz";
import {
  approveAsset,
  approveScriptVersion,
  createCharacter,
  createEpisode,
  createSeason,
  createSeries,
  saveScriptVersion,
  storeUploadedAsset,
  type LocaleFields,
} from "@/features/animation-studio/catalog";
import { AnimationStudioError } from "@/features/animation-studio/errors";
import {
  cancelJob,
  createJob,
  decidePaidGeneration,
  processQueuedJobs,
  reconcileJob,
} from "@/features/animation-studio/jobs";
import { parseUsdToMicros } from "@/features/animation-studio/money";
import { requestPublish, type PublishTarget } from "@/features/animation-studio/publishing";
import { setAnimationStudioEnabled, updateBudgetLimits } from "@/features/animation-studio/settings";
import { seedIvorySeries } from "@/features/animation-studio/seed-ivory";
import { applyIvoryCharacterReconciliation } from "@/features/animation-studio/ivory-reconcile";
import { applyIvoryCreativePackage } from "@/features/animation-studio/ivory-creative-package";
import { requireAnimationStudioEnabled } from "@/features/animation-studio/settings";
import {
  approveTimelineRevision,
  createPilotOutline,
  saveTimelineRevision,
  type TimelineInput,
} from "@/features/animation-studio/timeline";

function locales(formData: FormData, prefix: string): LocaleFields {
  return {
    en: String(formData.get(`${prefix}En`) || ""),
    vi: String(formData.get(`${prefix}Vi`) || ""),
    ru: String(formData.get(`${prefix}Ru`) || ""),
    ko: String(formData.get(`${prefix}Ko`) || ""),
    zh: String(formData.get(`${prefix}Zh`) || ""),
  };
}

async function requireUser() {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role)) redirect("/admin?denied=1");
  return staff;
}

function fail(path: string, error: unknown): never {
  const code = error instanceof AnimationStudioError ? error.code : "error";
  redirect(`${path}?error=${encodeURIComponent(code)}`);
}

export async function setStudioEnabledAction(formData: FormData) {
  const staff = await requireUser();
  if (!canConfigureAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const enabled = String(formData.get("enabled") || "") === "1";
  await setAnimationStudioEnabled(enabled, staff.id);
  await writeStaffAudit({
    staff,
    action: enabled ? "animation.enable" : "animation.disable",
    entityType: "animation_studio",
    entityId: "default",
    summary: enabled ? "Animation Studio enabled" : "Animation Studio disabled",
  });
  revalidatePath("/admin/animation");
  redirect("/admin/animation");
}

export async function updateBudgetAction(formData: FormData) {
  const staff = await requireUser();
  if (!canConfigureAnimationStudio(staff.role)) redirect("/admin?denied=1");
  try {
    await updateBudgetLimits(
      {
        episodeLimitMicros: parseUsdToMicros(String(formData.get("episodeLimit") || "")),
        dayLimitMicros: parseUsdToMicros(String(formData.get("dayLimit") || "")),
        monthLimitMicros: parseUsdToMicros(String(formData.get("monthLimit") || "")),
      },
      staff.id,
    );
  } catch (error) {
    fail("/admin/animation/budget", error);
  }
  revalidatePath("/admin/animation");
  revalidatePath("/admin/animation/budget");
  redirect("/admin/animation/budget");
}

export async function createSeriesAction(formData: FormData) {
  const staff = await requireUser();
  try {
    const series = await createSeries({
      slug: String(formData.get("slug") || ""),
      titles: locales(formData, "title"),
      synopsis: locales(formData, "synopsis"),
      bibleNotes: String(formData.get("bibleNotes") || ""),
    });
    await writeStaffAudit({
      staff,
      action: "animation.series.create",
      entityType: "animation_series",
      entityId: series.id,
      summary: `Created series ${series.slug}`,
    });
    revalidatePath("/admin/animation");
    redirect(`/admin/animation/series/${series.id}`);
  } catch (error) {
    fail("/admin/animation/series/new", error);
  }
}

export async function seedIvoryAction() {
  const staff = await requireUser();
  if (!canConfigureAnimationStudio(staff.role)) redirect("/admin?denied=1");
  try {
    await requireAnimationStudioEnabled();
    const series = await seedIvorySeries();
    await writeStaffAudit({
      staff,
      action: "animation.seed.ivory",
      entityType: "animation_series",
      entityId: series.id,
      summary: "Explicit IVORY seed",
    });
    revalidatePath("/admin/animation");
    redirect(`/admin/animation/series/${series.id}`);
  } catch (error) {
    fail("/admin/animation", error);
  }
}

export async function reconcileIvoryCharacterAction(formData: FormData) {
  const staff = await requireUser();
  if (!canConfigureAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  try {
    const character = await applyIvoryCharacterReconciliation({
      confirmation: String(formData.get("confirmation") || ""),
      staffId: staff.id,
    });
    await writeStaffAudit({
      staff,
      action: "animation.ivory.reconcile_cookie",
      entityType: "animation_character",
      entityId: character.id,
      summary: "Owner confirmed Oliver to Cookie rename",
    });
  } catch (error) {
    fail(`/admin/animation/series/${seriesId}`, error);
  }
  revalidatePath(`/admin/animation/series/${seriesId}`);
  redirect(`/admin/animation/series/${seriesId}`);
}

export async function applyIvoryCreativePackageAction(formData: FormData) {
  const staff = await requireUser();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  try {
    const result = await applyIvoryCreativePackage({
      seriesId,
      staffId: staff.id,
      staff: { cityScope: staff.cityScope },
      importBlackEnvelopeDraft: true,
      recordAlbertDesignLock: true,
    });
    await writeStaffAudit({
      staff,
      action: "animation.ivory.creative_package",
      entityType: "animation_series",
      entityId: seriesId,
      summary: `Applied IVORY creative package (${result.preview.updatesEpisodeCount} episode titles)`,
    });
    if (result.albertDesignLock) {
      await writeStaffAudit({
        staff,
        action: "animation.ivory.albert_design_lock",
        entityType: "animation_series",
        entityId: seriesId,
        summary: `${result.albertDesignLock.label}; sheet ${result.albertDesignLock.sheetFile}; sha ${result.albertDesignLock.sheetSha256}`,
      });
    }
  } catch (error) {
    fail(`/admin/animation/series/${seriesId}?tab=story`, error);
  }
  revalidatePath("/admin/animation");
  revalidatePath(`/admin/animation/series/${seriesId}`);
  redirect(`/admin/animation/series/${seriesId}?tab=story&applied=1`);
}

export async function createSeasonAction(formData: FormData) {
  await requireUser();
  const seriesId = String(formData.get("seriesId") || "");
  try {
    await createSeason({
      seriesId,
      number: Number(formData.get("number") || 0),
      titles: locales(formData, "title"),
      episodeTarget: Number(formData.get("episodeTarget") || 20),
    });
  } catch (error) {
    fail(`/admin/animation/series/${seriesId}`, error);
  }
  revalidatePath(`/admin/animation/series/${seriesId}`);
  redirect(`/admin/animation/series/${seriesId}`);
}

export async function createEpisodeAction(formData: FormData) {
  await requireUser();
  const seriesId = String(formData.get("seriesId") || "");
  try {
    const episode = await createEpisode({
      seasonId: String(formData.get("seasonId") || ""),
      number: Number(formData.get("number") || 0),
      slug: String(formData.get("slug") || ""),
      titles: locales(formData, "title"),
      durationTargetSec: Number(formData.get("durationTargetSec") || 40),
    });
    revalidatePath(`/admin/animation/series/${seriesId}`);
    redirect(`/admin/animation/episodes/${episode.id}`);
  } catch (error) {
    fail(`/admin/animation/series/${seriesId}`, error);
  }
}

export async function createCharacterAction(formData: FormData) {
  await requireUser();
  const seriesId = String(formData.get("seriesId") || "");
  try {
    await createCharacter({
      seriesId,
      key: String(formData.get("key") || ""),
      names: locales(formData, "name"),
      roleNote: String(formData.get("roleNote") || ""),
      consistencyNotes: String(formData.get("consistencyNotes") || ""),
    });
  } catch (error) {
    fail(`/admin/animation/series/${seriesId}`, error);
  }
  revalidatePath(`/admin/animation/series/${seriesId}`);
  redirect(`/admin/animation/series/${seriesId}`);
}

export async function uploadAssetAction(formData: FormData) {
  await requireUser();
  const seriesId = String(formData.get("seriesId") || "");
  const file = formData.get("file");
  try {
    if (!(file instanceof File) || file.size <= 0) throw new AnimationStudioError("invalid_asset_size");
    await storeUploadedAsset({
      seriesId,
      episodeId: String(formData.get("episodeId") || "") || undefined,
      characterId: String(formData.get("characterId") || "") || undefined,
      kind: String(formData.get("kind") || "reference"),
      mimeType: file.type || "application/octet-stream",
      bytes: Buffer.from(await file.arrayBuffer()),
    });
  } catch (error) {
    const failedEpisodeId = String(formData.get("episodeId") || "");
    fail(failedEpisodeId ? `/admin/animation/episodes/${failedEpisodeId}` : `/admin/animation/series/${seriesId}`, error);
  }
  const uploadedEpisodeId = String(formData.get("episodeId") || "");
  if (uploadedEpisodeId) {
    revalidatePath(`/admin/animation/episodes/${uploadedEpisodeId}`);
    redirect(`/admin/animation/episodes/${uploadedEpisodeId}`);
  }
  revalidatePath(`/admin/animation/series/${seriesId}`);
  redirect(`/admin/animation/series/${seriesId}`);
}

export async function approveAssetAction(formData: FormData) {
  const staff = await requireUser();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const episodeId = String(formData.get("episodeId") || "");
  try {
    await approveAsset(String(formData.get("assetId") || ""));
  } catch (error) {
    fail(episodeId ? `/admin/animation/episodes/${episodeId}` : `/admin/animation/series/${seriesId}`, error);
  }
  if (episodeId) {
    revalidatePath(`/admin/animation/episodes/${episodeId}`);
    redirect(`/admin/animation/episodes/${episodeId}`);
  }
  revalidatePath(`/admin/animation/series/${seriesId}`);
  redirect(`/admin/animation/series/${seriesId}`);
}

export async function saveTimelineAction(formData: FormData) {
  const staff = await requireUser();
  const episodeId = String(formData.get("episodeId") || "");
  try {
    const parsed = JSON.parse(String(formData.get("timelineJson") || "")) as TimelineInput;
    await saveTimelineRevision({ episodeId, timeline: parsed, staffId: staff.id });
  } catch (error) {
    fail(`/admin/animation/episodes/${episodeId}`, error);
  }
  revalidatePath(`/admin/animation/episodes/${episodeId}`);
  redirect(`/admin/animation/episodes/${episodeId}`);
}

export async function approveTimelineAction(formData: FormData) {
  const staff = await requireUser();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const episodeId = String(formData.get("episodeId") || "");
  try {
    await approveTimelineRevision({
      timelineId: String(formData.get("timelineId") || ""),
      staffId: staff.id,
    });
  } catch (error) {
    fail(`/admin/animation/episodes/${episodeId}`, error);
  }
  revalidatePath(`/admin/animation/episodes/${episodeId}`);
  redirect(`/admin/animation/episodes/${episodeId}`);
}

export async function createPilotOutlineAction(formData: FormData) {
  const staff = await requireUser();
  const episodeId = String(formData.get("episodeId") || "");
  try {
    await createPilotOutline({ episodeId, staffId: staff.id });
  } catch (error) {
    fail(`/admin/animation/episodes/${episodeId}`, error);
  }
  revalidatePath(`/admin/animation/episodes/${episodeId}`);
  redirect(`/admin/animation/episodes/${episodeId}`);
}

export async function uploadEpisodeAssetAction(formData: FormData) {
  await requireUser();
  const episodeId = String(formData.get("episodeId") || "");
  const seriesId = String(formData.get("seriesId") || "");
  const file = formData.get("file");
  try {
    if (!(file instanceof File) || file.size <= 0) throw new AnimationStudioError("invalid_asset_size");
    await storeUploadedAsset({
      seriesId,
      episodeId,
      kind: String(formData.get("kind") || "frame"),
      mimeType: file.type || "application/octet-stream",
      bytes: Buffer.from(await file.arrayBuffer()),
    });
  } catch (error) {
    fail(`/admin/animation/episodes/${episodeId}`, error);
  }
  revalidatePath(`/admin/animation/episodes/${episodeId}`);
  redirect(`/admin/animation/episodes/${episodeId}`);
}

export async function saveScriptAction(formData: FormData) {
  const staff = await requireUser();
  const episodeId = String(formData.get("episodeId") || "");
  try {
    await saveScriptVersion({
      episodeId,
      body: String(formData.get("body") || ""),
      notes: String(formData.get("notes") || ""),
      staffId: staff.id,
    });
  } catch (error) {
    fail(`/admin/animation/episodes/${episodeId}`, error);
  }
  revalidatePath(`/admin/animation/episodes/${episodeId}`);
  redirect(`/admin/animation/episodes/${episodeId}`);
}

export async function approveScriptAction(formData: FormData) {
  const staff = await requireUser();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const episodeId = String(formData.get("episodeId") || "");
  try {
    await approveScriptVersion({
      scriptId: String(formData.get("scriptId") || ""),
      staffId: staff.id,
    });
  } catch (error) {
    fail(`/admin/animation/episodes/${episodeId}`, error);
  }
  revalidatePath(`/admin/animation/episodes/${episodeId}`);
  redirect(`/admin/animation/episodes/${episodeId}`);
}

export async function createJobAction(formData: FormData) {
  const staff = await requireUser();
  const episodeId = String(formData.get("episodeId") || "");
  try {
    const job = await createJob({
      episodeId,
      kind: String(formData.get("kind") || "compose_episode"),
      idempotencyKey: String(formData.get("idempotencyKey") || ""),
      paid: String(formData.get("paid") || "") === "1",
      staffId: staff.id,
    });
    revalidatePath("/admin/animation/jobs");
    redirect(`/admin/animation/jobs/${job.id}`);
  } catch (error) {
    fail(`/admin/animation/episodes/${episodeId}`, error);
  }
}

export async function processQueueAction() {
  await requireUser();
  try {
    await processQueuedJobs(3);
  } catch (error) {
    fail("/admin/animation/jobs", error);
  }
  revalidatePath("/admin/animation/jobs");
  redirect("/admin/animation/jobs");
}

export async function reconcileJobAction(formData: FormData) {
  await requireUser();
  const jobId = String(formData.get("jobId") || "");
  try {
    await reconcileJob(jobId);
  } catch (error) {
    fail(`/admin/animation/jobs/${jobId}`, error);
  }
  revalidatePath(`/admin/animation/jobs/${jobId}`);
  redirect(`/admin/animation/jobs/${jobId}`);
}

export async function decidePaidAction(formData: FormData) {
  const staff = await requireUser();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const jobId = String(formData.get("jobId") || "");
  try {
    await decidePaidGeneration({
      jobId,
      staffId: staff.id,
      approve: String(formData.get("approve") || "") === "1",
    });
  } catch (error) {
    fail(`/admin/animation/jobs/${jobId}`, error);
  }
  revalidatePath(`/admin/animation/jobs/${jobId}`);
  redirect(`/admin/animation/jobs/${jobId}`);
}

export async function cancelJobAction(formData: FormData) {
  await requireUser();
  const jobId = String(formData.get("jobId") || "");
  try {
    await cancelJob(jobId);
  } catch (error) {
    fail(`/admin/animation/jobs/${jobId}`, error);
  }
  revalidatePath(`/admin/animation/jobs/${jobId}`);
  redirect(`/admin/animation/jobs/${jobId}`);
}

export async function requestPublishAction(formData: FormData) {
  const staff = await requireUser();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const episodeId = String(formData.get("episodeId") || "");
  try {
    await requestPublish({
      episodeId,
      target: String(formData.get("target") || "youtube") as PublishTarget,
      staffId: staff.id,
    });
  } catch (error) {
    fail(`/admin/animation/episodes/${episodeId}`, error);
  }
}

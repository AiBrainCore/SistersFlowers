"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin-auth";
import { writeStaffAudit } from "@/lib/staff-audit";
import { canApproveAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { AnimationStudioError } from "@/features/animation-studio/errors";
import {
  activatePaidMediaGeneration,
  approveAssetForMedia,
  approveMediaGeneration,
  cancelMediaGeneration,
  createMediaGeneration,
  finalizePaidMediaGeneration,
  retryMediaGeneration,
  runMockMediaGeneration,
} from "@/features/animation-studio/media-generation";
import {
  approveProductionVoice,
  approveVoiceLanguage,
  createVoiceTake,
  ensureVoiceProfiles,
  requestLipSync,
  saveVoiceDirection,
} from "@/features/animation-studio/voices";
import {
  assignShotCast,
  decideCharacterReference,
  recordVisualReview,
  registerCharacterReference,
} from "@/features/animation-studio/continuity-library";
import { isCityScope } from "@/lib/staff-roles";
import { prisma } from "@/lib/db";
import { requireSeriesAccess } from "@/features/animation-studio/series-access";
import {
  assignImportedImageCharacter,
  importPrivateCharacterImages,
  importPrivateImageDirectory,
  syncImportedImageStatus,
} from "@/features/animation-studio/private-image-import";
import {
  advanceEpisodeProduction,
  retryEpisodeProduction,
  startEpisodeProduction,
} from "@/features/animation-studio/episode-production";
import { prepareCharacterVisualCanon } from "@/features/animation-studio/character-canon";
import { prepareBlackEnvelopeDraft } from "@/features/animation-studio/episode-draft";
import { registerAnimationClip, reuseAnimationClip } from "@/features/animation-studio/animation-library";
import { PRIVATE_IMAGE_MAX_BYTES } from "@/features/animation-studio/private-image-import";

async function requireProductionStaff() {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role) || !isCityScope(staff.cityScope)) redirect("/admin?denied=1");
  return staff;
}

function fail(path: string, error: unknown): never {
  const code = error instanceof AnimationStudioError ? error.code : "error";
  redirect(`${path}?error=${encodeURIComponent(code)}`);
}

export async function createMediaAction(formData: FormData) {
  const staff = await requireProductionStaff();
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/media`;
  try {
    await createMediaGeneration({
      seriesId,
      episodeId: String(formData.get("episodeId") || ""),
      shotKey: String(formData.get("shotKey") || ""),
      modelId: String(formData.get("modelId") || "mock-video"),
      prompt: String(formData.get("prompt") || ""),
      referenceAssetId: String(formData.get("referenceAssetId") || "") || undefined,
      durationSec: Number(formData.get("durationSec") || 5),
      aspectRatio: String(formData.get("aspectRatio") || "9:16"),
      resolution: String(formData.get("resolution") || "720p"),
      idempotencyKey: String(formData.get("idempotencyKey") || ""),
      staffId: staff.id,
      staff: { cityScope: staff.cityScope },
      paid: String(formData.get("paid") || "") === "yes",
    });
    await writeStaffAudit({
      staff,
      action: "animation.media.create",
      entityType: "animation_series",
      entityId: seriesId,
      summary: "Created media generation draft",
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function approveMediaAction(formData: FormData) {
  const staff = await requireProductionStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/media`;
  try {
    const approved = await approveMediaGeneration({
      requestId: String(formData.get("requestId") || ""),
      staffId: staff.id,
      seriesId,
      staff: { cityScope: staff.cityScope },
    });
    if (approved.status === "queued") await runMockMediaGeneration(approved.id);
    await writeStaffAudit({
      staff,
      action: "animation.media.approve",
      entityType: "animation_media",
      entityId: approved.id,
      summary: "Approved media generation",
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function activatePaidMediaAction(formData: FormData) {
  const staff = await requireProductionStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/media`;
  try {
    const activated = await activatePaidMediaGeneration(String(formData.get("requestId") || ""), {
      seriesId,
      staff: { cityScope: staff.cityScope },
    });
    await writeStaffAudit({
      staff,
      action: "animation.media.activate",
      entityType: "animation_media",
      entityId: activated.id,
      summary: "Activated paid media submission",
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function finalizePaidMediaAction(formData: FormData) {
  const staff = await requireProductionStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/media`;
  try {
    const finished = await finalizePaidMediaGeneration({
      requestId: String(formData.get("requestId") || ""),
    });
    await writeStaffAudit({
      staff,
      action: "animation.media.finalize",
      entityType: "animation_media",
      entityId: finished.id,
      summary: "Fetched paid media result",
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function cancelMediaAction(formData: FormData) {
  const staff = await requireProductionStaff();
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/media`;
  try {
    const cancelled = await cancelMediaGeneration(String(formData.get("requestId") || ""), {
      seriesId,
      staff: { cityScope: staff.cityScope },
    });
    await writeStaffAudit({
      staff,
      action: "animation.media.cancel",
      entityType: "animation_media",
      entityId: cancelled.id,
      summary: "Cancelled media generation",
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function retryMediaAction(formData: FormData) {
  const staff = await requireProductionStaff();
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/media`;
  try {
    const retried = await retryMediaGeneration({
      requestId: String(formData.get("requestId") || ""),
      staffId: staff.id,
      idempotencyKey: String(formData.get("idempotencyKey") || ""),
      seriesId,
      staff: { cityScope: staff.cityScope },
    });
    await writeStaffAudit({
      staff,
      action: "animation.media.retry",
      entityType: "animation_media",
      entityId: retried?.id || seriesId,
      summary: "Retried media generation",
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function approveAssetMediaAction(formData: FormData) {
  const staff = await requireProductionStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/references`;
  try {
    const asset = await approveAssetForMedia({
      seriesId,
      assetId: String(formData.get("assetId") || ""),
      staffId: staff.id,
      staff: { cityScope: staff.cityScope },
    });
    await writeStaffAudit({
      staff,
      action: "animation.asset.approve_media",
      entityType: "animation_asset",
      entityId: asset.id,
      summary: "Approved asset for media use",
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function ensureVoicesAction(formData: FormData) {
  const staff = await requireProductionStaff();
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/voices`;
  try {
    await ensureVoiceProfiles(seriesId, { cityScope: staff.cityScope });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function saveVoiceAction(formData: FormData) {
  const staff = await requireProductionStaff();
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/voices`;
  try {
    await saveVoiceDirection({
      seriesId,
      characterKey: String(formData.get("characterKey") || ""),
      direction: String(formData.get("direction") || ""),
      gender: String(formData.get("gender") || ""),
      staff: { cityScope: staff.cityScope },
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function createVoiceTakeAction(formData: FormData) {
  const staff = await requireProductionStaff();
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/voices`;
  try {
    await createVoiceTake({
      seriesId,
      episodeId: String(formData.get("episodeId") || ""),
      characterKey: String(formData.get("characterKey") || ""),
      emotion: String(formData.get("emotion") || ""),
      dialogueVi: String(formData.get("dialogueVi") || ""),
      subtitleEn: String(formData.get("subtitleEn") || ""),
      startMs: Number(formData.get("startMs") || 0),
      endMs: Number(formData.get("endMs") || 0),
      staffId: staff.id,
      staff: { cityScope: staff.cityScope },
      cloneVoice: String(formData.get("cloneVoice") || "") === "yes",
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function approveVoiceAction(formData: FormData) {
  const staff = await requireProductionStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/voices`;
  try {
    const take = await approveVoiceLanguage({
      takeId: String(formData.get("takeId") || ""),
      staffId: staff.id,
      seriesId,
      staff: { cityScope: staff.cityScope },
    });
    await writeStaffAudit({
      staff,
      action: "animation.voice.language",
      entityType: "animation_voice",
      entityId: take.id,
      summary: "Recorded language review",
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function approveProductionVoiceAction(formData: FormData) {
  const staff = await requireProductionStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/voices`;
  try {
    const take = await approveProductionVoice({
      takeId: String(formData.get("takeId") || ""),
      staffId: staff.id,
      seriesId,
      staff: { cityScope: staff.cityScope },
    });
    await writeStaffAudit({
      staff,
      action: "animation.voice.production",
      entityType: "animation_voice",
      entityId: take.id,
      summary: "Approved production voice take",
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function lipSyncAction(formData: FormData) {
  const staff = await requireProductionStaff();
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/voices`;
  try {
    await requestLipSync(String(formData.get("takeId") || ""), {
      seriesId,
      staff: { cityScope: staff.cityScope },
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function registerReferenceAction(formData: FormData) {
  const staff = await requireProductionStaff();
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/references`;
  try {
    await requireSeriesAccess(seriesId, { cityScope: staff.cityScope });
    const assetId = String(formData.get("assetId") || "");
    const asset = await prisma.animAsset.findUnique({ where: { id: assetId } });
    if (!asset || asset.seriesId !== seriesId) throw new AnimationStudioError("missing_asset");
    await registerCharacterReference({
      seriesId,
      assetId,
      characterKey: String(formData.get("characterKey") || ""),
      characterId: asset.characterId || undefined,
      origin: String(formData.get("origin") || "") === "original" ? "original" : "candidate",
      view: String(formData.get("view") || "board"),
      notes: String(formData.get("notes") || ""),
      relativeScale: String(formData.get("relativeScale") || ""),
      staffId: staff.id,
      staff: { cityScope: staff.cityScope },
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function decideReferenceAction(formData: FormData) {
  const staff = await requireProductionStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/references`;
  try {
    const decided = await decideCharacterReference({
      referenceId: String(formData.get("referenceId") || ""),
      staffId: staff.id,
      approve: String(formData.get("decision") || "") === "approve",
      seriesId,
      staff: { cityScope: staff.cityScope },
    });
    await syncImportedImageStatus(decided.id, decided.status);
    await writeStaffAudit({
      staff,
      action: "animation.reference.decide",
      entityType: "animation_reference",
      entityId: decided.id,
      summary: decided.status === "approved" ? "Approved character reference" : "Rejected character reference",
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function assignCastAction(formData: FormData) {
  const staff = await requireProductionStaff();
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/references`;
  try {
    await assignShotCast({
      seriesId,
      episodeId: String(formData.get("episodeId") || ""),
      shotKey: String(formData.get("shotKey") || ""),
      characterKey: String(formData.get("characterKey") || ""),
      referenceId: String(formData.get("referenceId") || ""),
      costume: String(formData.get("costume") || ""),
      expression: String(formData.get("expression") || ""),
      pose: String(formData.get("pose") || ""),
      staff: { cityScope: staff.cityScope },
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function reviewVisualAction(formData: FormData) {
  const staff = await requireProductionStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/references`;
  try {
    const review = await recordVisualReview({
      seriesId,
      episodeId: String(formData.get("episodeId") || ""),
      shotKey: String(formData.get("shotKey") || ""),
      generatedAssetId: String(formData.get("generatedAssetId") || ""),
      referenceId: String(formData.get("referenceId") || ""),
      accept: String(formData.get("decision") || "") === "accept",
      reason: String(formData.get("reason") || ""),
      staffId: staff.id,
      staff: { cityScope: staff.cityScope },
    });
    await writeStaffAudit({
      staff,
      action: "animation.visual.review",
      entityType: "animation_review",
      entityId: review.id,
      summary: review.status === "accepted" ? "Accepted visual review" : "Rejected visual review",
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function importPrivateImagesAction(formData: FormData) {
  const staff = await requireProductionStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/images`;
  try {
    const confirm = String(formData.get("confirm") || "");
    const directory = String(formData.get("directory") || "").trim();
    if (directory) {
      await importPrivateImageDirectory({
        seriesId,
        directory,
        staffId: staff.id,
        staff: { cityScope: staff.cityScope },
        confirm,
      });
    } else {
      const files = formData.getAll("images").filter((item): item is File => item instanceof File && item.size > 0);
      const sources = [];
      for (const file of files) {
        if (file.size > PRIVATE_IMAGE_MAX_BYTES) throw new AnimationStudioError("invalid_asset_size");
        sources.push({
          relativePath: file.name,
          bytes: Buffer.from(await file.arrayBuffer()),
        });
      }
      await importPrivateCharacterImages({
        seriesId,
        sources,
        staffId: staff.id,
        staff: { cityScope: staff.cityScope },
        confirm,
      });
    }
    await writeStaffAudit({
      staff,
      action: "animation.images.import",
      entityType: "animation_series",
      entityId: seriesId,
      summary: "Imported private character images as candidates",
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function assignImportedImageAction(formData: FormData) {
  const staff = await requireProductionStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/images`;
  try {
    await assignImportedImageCharacter({
      itemId: String(formData.get("itemId") || ""),
      characterKey: String(formData.get("characterKey") || ""),
      seriesId,
      staff: { cityScope: staff.cityScope },
    });
    await writeStaffAudit({
      staff,
      action: "animation.images.assign",
      entityType: "animation_series",
      entityId: seriesId,
      summary: "Assigned a candidate image to a character",
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function decideImportedImageAction(formData: FormData) {
  const staff = await requireProductionStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/images`;
  try {
    const decided = await decideCharacterReference({
      referenceId: String(formData.get("referenceId") || ""),
      staffId: staff.id,
      approve: String(formData.get("decision") || "") === "approve",
      seriesId,
      staff: { cityScope: staff.cityScope },
    });
    await syncImportedImageStatus(decided.id, decided.status);
    await writeStaffAudit({
      staff,
      action: "animation.images.decide",
      entityType: "animation_reference",
      entityId: decided.id,
      summary: decided.status === "approved" ? "Approved character image" : "Rejected character image",
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function recordVisualCanonAction(formData: FormData) {
  const staff = await requireProductionStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/canon`;
  try {
    await prepareCharacterVisualCanon({
      seriesId,
      sourceAssetId: String(formData.get("sourceAssetId") || ""),
      staffId: staff.id,
      staff: { cityScope: staff.cityScope },
      confirm: String(formData.get("confirm") || ""),
      sourceFileName: String(formData.get("sourceFileName") || ""),
    });
    await writeStaffAudit({
      staff,
      action: "animation.canon.record",
      entityType: "animation_series",
      entityId: seriesId,
      summary: "Recorded visual canon and prepared character references",
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function decideCanonReferenceAction(formData: FormData) {
  const staff = await requireProductionStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/canon`;
  try {
    const decided = await decideCharacterReference({
      referenceId: String(formData.get("referenceId") || ""),
      staffId: staff.id,
      approve: String(formData.get("decision") || "") === "approve",
      seriesId,
      staff: { cityScope: staff.cityScope },
    });
    await syncImportedImageStatus(decided.id, decided.status);
    await writeStaffAudit({
      staff,
      action: "animation.canon.decide",
      entityType: "animation_reference",
      entityId: decided.id,
      summary: decided.status === "approved" ? "Approved character reference" : "Rejected character reference",
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function prepareEpisodeDraftAction(formData: FormData) {
  const staff = await requireProductionStaff();
  const seriesId = String(formData.get("seriesId") || "");
  const episodeId = String(formData.get("episodeId") || "");
  const path = `/admin/animation/episodes/${episodeId}/production`;
  try {
    const draft = await prepareBlackEnvelopeDraft({
      seriesId,
      episodeId,
      staffId: staff.id,
      staff: { cityScope: staff.cityScope },
    });
    if (draft.status === "approved") throw new AnimationStudioError("invalid_transition");
    await writeStaffAudit({
      staff,
      action: "animation.episode.draft",
      entityType: "animation_episode",
      entityId: episodeId,
      summary: "Prepared S01E01 working draft without approval",
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function registerClipAction(formData: FormData) {
  const staff = await requireProductionStaff();
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/library`;
  try {
    await registerAnimationClip({
      seriesId,
      characterKey: String(formData.get("characterKey") || ""),
      emotion: String(formData.get("emotion") || ""),
      action: String(formData.get("action") || ""),
      costume: String(formData.get("costume") || ""),
      durationMs: Number(formData.get("durationMs") || 0),
      assetId: String(formData.get("assetId") || "") || undefined,
      title: String(formData.get("title") || ""),
      staffId: staff.id,
      staff: { cityScope: staff.cityScope },
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function reuseClipAction(formData: FormData) {
  const staff = await requireProductionStaff();
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/library`;
  try {
    await reuseAnimationClip({
      clipId: String(formData.get("clipId") || ""),
      seriesId,
      staff: { cityScope: staff.cityScope },
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function startProductionAction(formData: FormData) {
  const staff = await requireProductionStaff();
  const seriesId = String(formData.get("seriesId") || "");
  const episodeId = String(formData.get("episodeId") || "");
  const path = `/admin/animation/episodes/${episodeId}/production`;
  try {
    const run = await startEpisodeProduction({
      seriesId,
      episodeId,
      staffId: staff.id,
      staff: { cityScope: staff.cityScope },
    });
    await advanceEpisodeProduction({
      runId: run.id,
      staffId: staff.id,
      seriesId,
      staff: { cityScope: staff.cityScope },
    });
    await writeStaffAudit({
      staff,
      action: "animation.production.start",
      entityType: "animation_episode",
      entityId: episodeId,
      summary: "Started mock episode production",
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function advanceProductionAction(formData: FormData) {
  const staff = await requireProductionStaff();
  const seriesId = String(formData.get("seriesId") || "");
  const episodeId = String(formData.get("episodeId") || "");
  const path = `/admin/animation/episodes/${episodeId}/production`;
  try {
    await advanceEpisodeProduction({
      runId: String(formData.get("runId") || ""),
      staffId: staff.id,
      seriesId,
      staff: { cityScope: staff.cityScope },
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function retryProductionAction(formData: FormData) {
  const staff = await requireProductionStaff();
  const seriesId = String(formData.get("seriesId") || "");
  const episodeId = String(formData.get("episodeId") || "");
  const path = `/admin/animation/episodes/${episodeId}/production`;
  try {
    await retryEpisodeProduction({
      runId: String(formData.get("runId") || ""),
      staffId: staff.id,
      seriesId,
      staff: { cityScope: staff.cityScope },
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

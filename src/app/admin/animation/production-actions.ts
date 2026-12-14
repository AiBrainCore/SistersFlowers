"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin-auth";
import { writeStaffAudit } from "@/lib/staff-audit";
import { canApproveAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { AnimationStudioError } from "@/features/animation-studio/errors";
import {
  approveMediaGeneration,
  cancelMediaGeneration,
  createMediaGeneration,
  retryMediaGeneration,
  runMockMediaGeneration,
} from "@/features/animation-studio/media-generation";
import {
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
    });
    if (approved.status === "queued") await runMockMediaGeneration(approved.id);
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function cancelMediaAction(formData: FormData) {
  await requireProductionStaff();
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/media`;
  try {
    await cancelMediaGeneration(String(formData.get("requestId") || ""));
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
    await retryMediaGeneration({
      requestId: String(formData.get("requestId") || ""),
      staffId: staff.id,
      idempotencyKey: String(formData.get("idempotencyKey") || ""),
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function ensureVoicesAction(formData: FormData) {
  await requireProductionStaff();
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/voices`;
  try {
    await ensureVoiceProfiles(seriesId);
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function saveVoiceAction(formData: FormData) {
  await requireProductionStaff();
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/voices`;
  try {
    await saveVoiceDirection({
      seriesId,
      characterKey: String(formData.get("characterKey") || ""),
      direction: String(formData.get("direction") || ""),
      gender: String(formData.get("gender") || ""),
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
    await approveVoiceLanguage({ takeId: String(formData.get("takeId") || ""), staffId: staff.id });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function lipSyncAction(formData: FormData) {
  await requireProductionStaff();
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/voices`;
  try {
    await requestLipSync(String(formData.get("takeId") || ""));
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
    const assetId = String(formData.get("assetId") || "");
    const asset = await prisma.animAsset.findUnique({ where: { id: assetId } });
    await registerCharacterReference({
      seriesId,
      assetId,
      characterKey: String(formData.get("characterKey") || ""),
      characterId: asset?.characterId || undefined,
      origin: String(formData.get("origin") || "") === "original" ? "original" : "candidate",
      view: String(formData.get("view") || "board"),
      notes: String(formData.get("notes") || ""),
      relativeScale: String(formData.get("relativeScale") || ""),
      staffId: staff.id,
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
    await decideCharacterReference({
      referenceId: String(formData.get("referenceId") || ""),
      staffId: staff.id,
      approve: String(formData.get("decision") || "") === "approve",
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function assignCastAction(formData: FormData) {
  await requireProductionStaff();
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
    await recordVisualReview({
      seriesId,
      episodeId: String(formData.get("episodeId") || ""),
      shotKey: String(formData.get("shotKey") || ""),
      generatedAssetId: String(formData.get("generatedAssetId") || ""),
      referenceId: String(formData.get("referenceId") || ""),
      accept: String(formData.get("decision") || "") === "accept",
      reason: String(formData.get("reason") || ""),
      staffId: staff.id,
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin-auth";
import { writeStaffAudit } from "@/lib/staff-audit";
import { canApproveAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { AnimationStudioError } from "@/features/animation-studio/errors";
import {
  applyCreativeImport,
  approveCreativeRevision,
  bibleFromForm,
  createTimelineDraftFromApprovedScript,
  parseContinuity,
  parseFutureIdeas,
  parseSeasonPlan,
  parseScript,
  parseStoryboard,
  preparePilotWorkingDraft,
  previewCreativeImport,
  revertCreativeRevision,
  rollbackCreativeImport,
  saveCreativeRevision,
  type CreativeScope,
} from "@/features/animation-studio/creative";
import { prisma } from "@/lib/db";
import { isCityScope } from "@/lib/staff-roles";

async function requireCreativeStaff() {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role) || !isCityScope(staff.cityScope)) redirect("/admin?denied=1");
  return staff;
}

function fail(path: string, error: unknown): never {
  const code = error instanceof AnimationStudioError ? error.code : "error";
  redirect(`${path}?error=${encodeURIComponent(code)}`);
}

function safeReturn(path: string) {
  return path.startsWith("/admin/animation/") && !path.includes("//") ? path : "/admin/animation";
}

async function auditCreative(staff: Awaited<ReturnType<typeof requireStaff>>, action: string, entityId: string, summary: string) {
  await writeStaffAudit({
    staff,
    action,
    entityType: "animation_creative",
    entityId,
    summary,
  });
}

export async function saveBibleAction(formData: FormData) {
  const staff = await requireCreativeStaff();
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/bible`;
  try {
    const characters = await prisma.animCharacter.findMany({ where: { seriesId }, select: { key: true } });
    await saveCreativeRevision({
      seriesId,
      scope: "bible",
      targetId: seriesId,
      payload: bibleFromForm(formData, characters.map((row) => row.key)),
      staffId: staff.id,
      summary: String(formData.get("summary") || ""),
    });
    await writeStaffAudit({
      staff,
      action: "animation.bible.save",
      entityType: "animation_series",
      entityId: seriesId,
      summary: "Saved series bible draft",
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function saveSeasonPlanAction(formData: FormData) {
  const staff = await requireCreativeStaff();
  const seriesId = String(formData.get("seriesId") || "");
  const seasonId = String(formData.get("seasonId") || "");
  const path = `/admin/animation/series/${seriesId}/seasons`;
  try {
    const episodes = await prisma.animEpisode.findMany({ where: { seasonId }, orderBy: { number: "asc" } });
    await saveCreativeRevision({
      seriesId,
      scope: "season_plan",
      targetId: seasonId,
      staffId: staff.id,
      payload: parseSeasonPlan({
        arcStatus: String(formData.get("arcStatus") || "planned"),
        storyDirection: String(formData.get("storyDirection") || ""),
        characterTransformations: String(formData.get("characterTransformations") || ""),
        timeline: String(formData.get("timeline") || ""),
        unresolvedQuestions: String(formData.get("unresolvedQuestions") || ""),
        futureIdeas: String(formData.get("futureIdeas") || ""),
        notes: String(formData.get("notes") || ""),
        episodeSummaries: episodes.map((episode) => ({
          number: episode.number,
          summary: String(formData.get(`episodeSummary:${episode.number}`) || ""),
        })),
      }),
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function saveFutureIdeasAction(formData: FormData) {
  const staff = await requireCreativeStaff();
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/seasons`;
  try {
    const ideas = [];
    for (let index = 0; index < 12; index += 1) {
      const seasonNumber = Number(formData.get(`ideaSeason${index}`) || 0);
      const direction = String(formData.get(`ideaDirection${index}`) || "").trim();
      if (!seasonNumber || !direction) continue;
      ideas.push({ seasonNumber, direction, status: "draft" });
    }
    await saveCreativeRevision({
      seriesId,
      scope: "future_ideas",
      targetId: seriesId,
      staffId: staff.id,
      payload: parseFutureIdeas({ ideas }),
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function saveScriptWorkspaceAction(formData: FormData) {
  const staff = await requireCreativeStaff();
  const episodeId = String(formData.get("episodeId") || "");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/episodes/${episodeId}/script`;
  try {
    const payload = parseScript(JSON.parse(String(formData.get("payload") || "{}")));
    await saveCreativeRevision({
      seriesId,
      scope: "episode_script",
      targetId: episodeId,
      payload,
      staffId: staff.id,
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function saveStoryboardAction(formData: FormData) {
  const staff = await requireCreativeStaff();
  const episodeId = String(formData.get("episodeId") || "");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/episodes/${episodeId}/storyboard`;
  try {
    const payload = parseStoryboard(JSON.parse(String(formData.get("payload") || "{}")));
    await saveCreativeRevision({
      seriesId,
      scope: "storyboard",
      targetId: episodeId,
      payload,
      staffId: staff.id,
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function saveContinuityAction(formData: FormData) {
  const staff = await requireCreativeStaff();
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/continuity`;
  try {
    const facts = [];
    for (let index = 0; index < 20; index += 1) {
      const statement = String(formData.get(`factStatement${index}`) || "").trim();
      if (!statement) continue;
      facts.push({
        kind: String(formData.get(`factKind${index}`) || "event"),
        subject: String(formData.get(`factSubject${index}`) || ""),
        statement,
        sourceScope: String(formData.get(`factScope${index}`) || ""),
        sourceId: String(formData.get(`factSource${index}`) || ""),
        status: String(formData.get(`factStatus${index}`) || "open"),
      });
    }
    await saveCreativeRevision({
      seriesId,
      scope: "continuity",
      targetId: seriesId,
      staffId: staff.id,
      payload: parseContinuity({ facts }),
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function approveCreativeAction(formData: FormData) {
  const staff = await requireCreativeStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const revisionId = String(formData.get("revisionId") || "");
  const path = safeReturn(String(formData.get("returnTo") || "/admin/animation"));
  try {
    const revision = await approveCreativeRevision({ revisionId, staffId: staff.id });
    await writeStaffAudit({
      staff,
      action: "animation.creative.approve",
      entityType: "animation_creative",
      entityId: revision.id,
      summary: `Approved ${revision.scope} version ${revision.version}`,
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function revertCreativeAction(formData: FormData) {
  const staff = await requireCreativeStaff();
  const revisionId = String(formData.get("revisionId") || "");
  const path = safeReturn(String(formData.get("returnTo") || "/admin/animation"));
  try {
    await revertCreativeRevision({ revisionId, staffId: staff.id });
    await auditCreative(staff, "animation.creative.revert", revisionId, "Restored creative version as a new draft");
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function previewImportAction(formData: FormData) {
  await requireCreativeStaff();
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/import`;
  let previewQuery = "";
  try {
    const preview = await previewCreativeImport(seriesId, String(formData.get("packageJson") || ""));
    previewQuery = encodeURIComponent(JSON.stringify({
      packageHash: preview.packageHash,
      conflicts: preview.conflicts,
      plannedCount: preview.plannedCount,
      alreadyApplied: preview.alreadyApplied,
    }).slice(0, 3500));
  } catch (error) {
    fail(path, error);
  }
  redirect(`${path}?preview=${previewQuery}`);
}

export async function applyImportAction(formData: FormData) {
  const staff = await requireCreativeStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/import`;
  try {
    await applyCreativeImport({
      seriesId,
      raw: String(formData.get("packageJson") || ""),
      confirmation: String(formData.get("confirmation") || ""),
      staffId: staff.id,
    });
    await writeStaffAudit({
      staff,
      action: "animation.creative.import",
      entityType: "animation_series",
      entityId: seriesId,
      summary: "Imported creative draft package",
    });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function rollbackImportAction(formData: FormData) {
  const staff = await requireCreativeStaff();
  if (!canApproveAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const seriesId = String(formData.get("seriesId") || "");
  const path = `/admin/animation/series/${seriesId}/import`;
  try {
    await rollbackCreativeImport({ importId: String(formData.get("importId") || ""), staffId: staff.id });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function prepareWorkingDraftAction(formData: FormData) {
  const staff = await requireCreativeStaff();
  const episodeId = String(formData.get("episodeId") || "");
  const path = `/admin/animation/episodes/${episodeId}/script`;
  try {
    await preparePilotWorkingDraft({ episodeId, staffId: staff.id });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(path);
  redirect(path);
}

export async function deriveTimelineAction(formData: FormData) {
  const staff = await requireCreativeStaff();
  const episodeId = String(formData.get("episodeId") || "");
  const path = `/admin/animation/episodes/${episodeId}/script`;
  try {
    await createTimelineDraftFromApprovedScript({ episodeId, staffId: staff.id });
  } catch (error) {
    fail(path, error);
  }
  revalidatePath(`/admin/animation/episodes/${episodeId}`);
  redirect(`/admin/animation/episodes/${episodeId}`);
}

export type { CreativeScope };

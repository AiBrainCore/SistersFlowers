import { prisma } from "@/lib/db";
import {
  canonicalCharacterKey,
  listCreativeRevisions,
  parseScript,
  parseStoryboard,
  saveCreativeRevision,
  type ScriptPayload,
} from "./creative";
import { AnimationStudioError } from "./errors";
import { createMediaGeneration, retryMediaGeneration, runMockMediaGeneration } from "./media-generation";
import { requireEpisodeInSeries, requireSeriesAccess, type StaffAccess } from "./series-access";
import { requireAnimationStudioEnabled } from "./settings";
import { inspectTimelineReadiness } from "./timeline-readiness";
import { saveTimelineRevision } from "./timeline";
import { createVoiceTake, ensureVoiceProfiles, VOICE_EMOTIONS } from "./voices";

type ProductionPayload = {
  shots: Array<{ shotKey: string; requestId: string; status: string; assetId: string }>;
  voices: Array<{ takeId: string; characterKey: string; status: string }>;
  subtitles: Array<{ shotKey: string; text: string; startMs: number; endMs: number }>;
  qa: string[];
  simulation: true;
};

const EMPTY: ProductionPayload = { shots: [], voices: [], subtitles: [], qa: [], simulation: true };

function readPayload(raw: string): ProductionPayload {
  try {
    const parsed = JSON.parse(raw) as Partial<ProductionPayload>;
    return {
      shots: parsed.shots || [],
      voices: parsed.voices || [],
      subtitles: parsed.subtitles || [],
      qa: parsed.qa || [],
      simulation: true,
    };
  } catch {
    return { ...EMPTY };
  }
}

function durationSecFor(durationMs: number) {
  if (durationMs <= 5500) return 5;
  if (durationMs <= 8000) return 6;
  return 10;
}

function emotionFor(value: string) {
  return (VOICE_EMOTIONS as readonly string[]).includes(value) ? value : "neutral";
}

async function loadRun(runId: string, seriesId?: string, staff?: StaffAccess) {
  const run = await prisma.animEpisodeProduction.findUnique({ where: { id: runId } });
  if (!run) throw new AnimationStudioError("not_found");
  if (seriesId && seriesId !== run.seriesId) throw new AnimationStudioError("not_found");
  await requireSeriesAccess(run.seriesId, staff);
  await requireEpisodeInSeries(run.episodeId, run.seriesId);
  return run;
}

async function saveRun(
  id: string,
  data: {
    status: string;
    currentStep: string;
    scriptRevisionId?: string;
    storyboardRevisionId?: string;
    timelineId?: string;
    payload?: ProductionPayload;
    estimatedCostMicros?: bigint;
    actualCostMicros?: bigint;
    errorCode?: string;
    retryCount?: number;
  },
) {
  return prisma.animEpisodeProduction.update({
    where: { id },
    data: {
      status: data.status,
      currentStep: data.currentStep,
      scriptRevisionId: data.scriptRevisionId,
      storyboardRevisionId: data.storyboardRevisionId,
      timelineId: data.timelineId,
      payload: data.payload ? JSON.stringify(data.payload) : undefined,
      estimatedCostMicros: data.estimatedCostMicros,
      actualCostMicros: data.actualCostMicros,
      errorCode: data.errorCode ?? "",
      retryCount: data.retryCount,
      leaseUntil: null,
    },
  });
}

export async function startEpisodeProduction(input: {
  seriesId: string;
  episodeId: string;
  staffId: string;
  staff?: StaffAccess;
}) {
  await requireAnimationStudioEnabled();
  await requireSeriesAccess(input.seriesId, input.staff);
  await requireEpisodeInSeries(input.episodeId, input.seriesId);
  const latest = await prisma.animEpisodeProduction.findFirst({
    where: { episodeId: input.episodeId },
    orderBy: { version: "desc" },
  });
  if (latest && !["completed", "qa_blocked", "failed"].includes(latest.status) && latest.leaseUntil && latest.leaseUntil > new Date()) {
    return latest;
  }
  if (latest && ["awaiting_script", "awaiting_storyboard", "awaiting_shot_approval", "awaiting_voice_review", "awaiting_timeline_approval", "running"].includes(latest.status)) {
    return latest;
  }
  return prisma.animEpisodeProduction.create({
    data: {
      seriesId: input.seriesId,
      episodeId: input.episodeId,
      version: (latest?.version || 0) + 1,
      status: "running",
      currentStep: "script",
      payload: JSON.stringify(EMPTY),
      createdByStaffId: input.staffId,
    },
  });
}

async function approvedReferenceAsset(seriesId: string) {
  const reference = await prisma.animCharacterReference.findFirst({
    where: { seriesId, status: "approved", characterKey: { not: "" } },
    orderBy: { decidedAt: "desc" },
  });
  if (!reference) return null;
  const asset = await prisma.animAsset.findUnique({ where: { id: reference.assetId } });
  if (!asset || asset.seriesId !== seriesId || !asset.approved || asset.source === "mock") return null;
  return asset;
}

export async function advanceEpisodeProduction(input: {
  runId: string;
  staffId: string;
  seriesId?: string;
  staff?: StaffAccess;
}) {
  await requireAnimationStudioEnabled();
  const run = await loadRun(input.runId, input.seriesId, input.staff);
  if (run.status === "completed") return run;
  const claimed = await prisma.animEpisodeProduction.updateMany({
    where: {
      id: run.id,
      OR: [{ leaseUntil: null }, { leaseUntil: { lt: new Date() } }],
    },
    data: { leaseUntil: new Date(Date.now() + 60_000), status: run.status === "running" ? "running" : run.status },
  });
  if (claimed.count !== 1) throw new AnimationStudioError("production_busy");

  try {
    return await continueRun(run.id, input.staffId, input.staff);
  } catch (error) {
    await prisma.animEpisodeProduction.update({
      where: { id: run.id },
      data: {
        leaseUntil: null,
        status: "failed",
        errorCode: error instanceof AnimationStudioError ? error.code : "production_failed",
      },
    });
    throw error;
  }
}

async function continueRun(runId: string, staffId: string, staff?: StaffAccess) {
  let run = await prisma.animEpisodeProduction.findUniqueOrThrow({ where: { id: runId } });
  const payload = readPayload(run.payload);

  const scripts = await listCreativeRevisions(run.seriesId, "episode_script", run.episodeId);
  const approvedScript = scripts.find((revision) => revision.status === "approved");
  if (!approvedScript) {
    return saveRun(run.id, { status: "awaiting_script", currentStep: "script", payload, errorCode: "approved_script" });
  }
  const script = parseScript(JSON.parse(approvedScript.payload));

  let boards = await listCreativeRevisions(run.seriesId, "storyboard", run.episodeId);
  const approvedBoard = boards.find((revision) => revision.status === "approved");
  if (!approvedBoard) {
    if (!boards.length) {
      await saveCreativeRevision({
        seriesId: run.seriesId,
        scope: "storyboard",
        targetId: run.episodeId,
        staffId,
        summary: `Storyboard draft from script ${approvedScript.version}`,
        source: "working_draft",
        payload: {
          frames: script.scenes.flatMap((scene) => scene.shots.map((shot) => ({
            sceneTitle: scene.title,
            camera: shot.camera,
            durationMs: shot.durationMs,
            visualPrompt: shot.visualPrompt,
            referenceAssetId: shot.referenceAssetId,
            notes: shot.notes,
          }))),
        },
      });
      boards = await listCreativeRevisions(run.seriesId, "storyboard", run.episodeId);
    }
    return saveRun(run.id, {
      status: "awaiting_storyboard",
      currentStep: "storyboard",
      scriptRevisionId: approvedScript.id,
      storyboardRevisionId: boards[0]?.id || "",
      payload,
      errorCode: "storyboard_approval_required",
    });
  }

  const board = parseStoryboard(JSON.parse(approvedBoard.payload));
  const reference = await approvedReferenceAsset(run.seriesId);
  if (!reference) {
    return saveRun(run.id, {
      status: "awaiting_reference",
      currentStep: "shots",
      scriptRevisionId: approvedScript.id,
      storyboardRevisionId: approvedBoard.id,
      payload,
      errorCode: "missing_approved_reference",
    });
  }

  const shots: ProductionPayload["shots"] = [];
  let estimated = BigInt(0);
  let actual = BigInt(0);
  for (const [index, frame] of board.frames.entries()) {
    const shotKey = `s${index + 1}`;
    const existing = payload.shots.find((shot) => shot.shotKey === shotKey);
    let request = existing
      ? await prisma.animMediaRequest.findUnique({ where: { id: existing.requestId } })
      : null;
    if (!request) {
      request = await createMediaGeneration({
        seriesId: run.seriesId,
        episodeId: run.episodeId,
        shotKey,
        modelId: "mock-video",
        prompt: frame.visualPrompt || frame.sceneTitle || shotKey,
        referenceAssetId: frame.referenceAssetId && frame.referenceAssetId === reference.id ? frame.referenceAssetId : reference.id,
        durationSec: durationSecFor(frame.durationMs),
        aspectRatio: "9:16",
        resolution: "720p",
        idempotencyKey: `prod-${run.id}-${shotKey}`,
        staffId,
        staff,
        paid: false,
      });
    }
    if (!request) throw new AnimationStudioError("not_found");
    if (request.status === "queued") request = await runMockMediaGeneration(request.id);
    estimated += request.estimatedCostMicros;
    actual += request.actualCostMicros || BigInt(0);
    shots.push({
      shotKey,
      requestId: request.id,
      status: request.status,
      assetId: request.outputAssetId || "",
    });
  }
  payload.shots = shots;
  if (shots.some((shot) => shot.status === "failed")) {
    return saveRun(run.id, {
      status: "failed",
      currentStep: "shots",
      payload,
      estimatedCostMicros: estimated,
      actualCostMicros: actual,
      errorCode: "shot_failed",
    });
  }
  if (shots.some((shot) => shot.status !== "succeeded")) {
    return saveRun(run.id, {
      status: "awaiting_shot_approval",
      currentStep: "shots",
      scriptRevisionId: approvedScript.id,
      storyboardRevisionId: approvedBoard.id,
      payload,
      estimatedCostMicros: estimated,
      actualCostMicros: actual,
      errorCode: "shot_approval_required",
    });
  }

  await ensureVoiceProfiles(run.seriesId, staff);
  const voices: ProductionPayload["voices"] = [];
  const dialogue = script.scenes.flatMap((scene) => scene.shots).filter((shot) => shot.dialogueVi.trim());
  for (const [index, shot] of dialogue.entries()) {
    const existing = payload.voices[index];
    const take = existing
      ? await prisma.animVoiceTake.findUnique({ where: { id: existing.takeId } })
      : await createVoiceTake({
          seriesId: run.seriesId,
          episodeId: run.episodeId,
          characterKey: canonicalCharacterKey(shot.speaker || "ivory"),
          emotion: emotionFor(shot.emotion),
          dialogueVi: shot.dialogueVi,
          subtitleEn: shot.subtitleEn,
          startMs: Math.max(0, shot.cueStartMs),
          endMs: Math.max(shot.cueStartMs + 700, shot.cueEndMs || shot.cueStartMs + 1200),
          staffId,
          staff,
        });
    if (!take) throw new AnimationStudioError("not_found");
    voices.push({ takeId: take.id, characterKey: take.characterKey, status: take.status });
  }
  payload.voices = voices;
  const pendingVoice = await prisma.animVoiceTake.findMany({
    where: { id: { in: voices.map((voice) => voice.takeId) }, languageReview: "pending" },
  });
  if (pendingVoice.length) {
    return saveRun(run.id, {
      status: "awaiting_voice_review",
      currentStep: "voices",
      payload,
      estimatedCostMicros: estimated,
      actualCostMicros: actual,
      errorCode: "voice_review_required",
    });
  }

  payload.subtitles = dialogue.map((shot, index) => ({
    shotKey: `s${index + 1}`,
    text: shot.subtitleEn,
    startMs: Math.max(0, shot.cueStartMs),
    endMs: Math.max(shot.cueStartMs + 700, shot.cueEndMs || shot.cueStartMs + 1200),
  }));
  if (payload.subtitles.some((cue) => !cue.text.trim())) {
    return saveRun(run.id, {
      status: "awaiting_subtitles",
      currentStep: "subtitles",
      payload,
      errorCode: "missing_subtitle",
    });
  }

  if (!run.timelineId) {
    const timelineId = await draftTimeline(run.episodeId, script, shots, staffId);
    if (timelineId) {
      run = await prisma.animEpisodeProduction.update({
        where: { id: run.id },
        data: { timelineId },
      });
    } else {
      payload.qa = ["timeline_unavailable"];
    }
  }
  if (run.timelineId) {
    const timeline = await prisma.animTimeline.findUnique({ where: { id: run.timelineId } });
    if (!timeline || timeline.status !== "approved") {
      return saveRun(run.id, {
        status: "awaiting_timeline_approval",
        currentStep: "compose",
        timelineId: run.timelineId,
        payload,
        estimatedCostMicros: estimated,
        actualCostMicros: actual,
        errorCode: "timeline_approval_required",
      });
    }
  }

  const readiness = await inspectTimelineReadiness(run.episodeId);
  const qa = "missing" in readiness ? readiness.missing : [];
  if (payload.voices.length) qa.push("mock_voice_not_production");
  if (shots.some((shot) => shot.assetId)) qa.push("simulation_not_video");
  payload.qa = [...new Set(qa)];
  return saveRun(run.id, {
    status: payload.qa.length ? "qa_blocked" : "completed",
    currentStep: "qa",
    timelineId: run.timelineId,
    payload,
    estimatedCostMicros: estimated,
    actualCostMicros: actual,
    errorCode: payload.qa.length ? "qa_blocked" : "",
  });
}

async function draftTimeline(
  episodeId: string,
  script: ScriptPayload,
  shots: ProductionPayload["shots"],
  staffId: string,
) {
  let shotIndex = 0;
  const scenes = script.scenes.map((scene) => ({
    title: scene.title || "Scene",
    durationMs: scene.shots.reduce((sum, shot) => sum + shot.durationMs, 0),
    shots: scene.shots.map((shot) => {
      const durationMs = shot.durationMs;
      const startMs = Math.min(Math.max(0, shot.cueStartMs), Math.max(0, durationMs - 700));
      const endMs = Math.min(durationMs, Math.max(startMs + 700, shot.cueEndMs || startMs + 1200));
      const dialogue = shot.dialogueVi.trim()
        ? [{ language: "vi", startMs, endMs, text: shot.dialogueVi }]
        : [];
      const subtitles = shot.subtitleEn.trim()
        ? [{ language: "en", startMs, endMs, text: shot.subtitleEn }]
        : [];
      const assetId = shots[shotIndex]?.assetId || null;
      shotIndex += 1;
      return {
        durationMs,
        cameraFraming: ["wide", "medium", "close", "insert"].includes(shot.camera) ? shot.camera : "medium",
        assetId,
        dialogue,
        subtitles,
      };
    }),
  }));
  const durationMs = scenes.reduce((sum, scene) => sum + scene.durationMs, 0);
  if (durationMs < 30000 || durationMs > 45000) return "";
  try {
    const created = await saveTimelineRevision({
      episodeId,
      staffId,
      timeline: { durationMs, notes: "Mock production draft", scenes },
    });
    return created?.id || "";
  } catch {
    return "";
  }
}

export async function retryEpisodeProduction(input: {
  runId: string;
  staffId: string;
  seriesId?: string;
  staff?: StaffAccess;
}) {
  const run = await loadRun(input.runId, input.seriesId, input.staff);
  if (run.retryCount >= run.retryLimit) throw new AnimationStudioError("retry_limit");
  const payload = readPayload(run.payload);
  for (const shot of payload.shots) {
    if (shot.status !== "failed") continue;
    const retried = await retryMediaGeneration({
      requestId: shot.requestId,
      staffId: input.staffId,
      idempotencyKey: `prod-retry-${run.id}-${shot.shotKey}-${run.retryCount + 1}`,
      seriesId: run.seriesId,
      staff: input.staff,
    });
    if (retried) {
      shot.requestId = retried.id;
      shot.status = retried.status;
      shot.assetId = retried.outputAssetId || "";
    }
  }
  await prisma.animEpisodeProduction.update({
    where: { id: run.id },
    data: {
      payload: JSON.stringify(payload),
      retryCount: run.retryCount + 1,
      status: "awaiting_shot_approval",
      currentStep: "shots",
      errorCode: "",
      leaseUntil: null,
    },
  });
  return advanceEpisodeProduction(input);
}

export async function listEpisodeProductions(episodeId: string, seriesId: string, staff?: StaffAccess) {
  await requireAnimationStudioEnabled();
  await requireSeriesAccess(seriesId, staff);
  await requireEpisodeInSeries(episodeId, seriesId);
  return prisma.animEpisodeProduction.findMany({
    where: { episodeId, seriesId },
    orderBy: { version: "desc" },
    take: 12,
  });
}

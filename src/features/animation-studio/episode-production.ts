import { randomUUID } from "crypto";
import { prisma } from "@/lib/db";
import {
  canonicalCharacterKey,
  parseScript,
  parseStoryboard,
  saveCreativeRevision,
  type ScriptPayload,
  type ScriptShot,
  type StoryboardPayload,
} from "./creative";
import { CAST_KEYS } from "./private-image-import";
import { AnimationStudioError } from "./errors";
import { createMediaGeneration, retryMediaGeneration, runMockMediaGeneration } from "./media-generation";
import { requireEpisodeInSeries, requireSeriesAccess, type StaffAccess } from "./series-access";
import { requireAnimationStudioEnabled } from "./settings";
import { inspectTimelineReadiness } from "./timeline-readiness";
import { saveTimelineRevision } from "./timeline";
import { createVoiceTake, ensureVoiceProfiles, VOICE_EMOTIONS } from "./voices";

type ProductionPayload = {
  shots: Array<{ shotKey: string; requestId: string; status: string; assetId: string; characterKey?: string; referenceAssetId?: string }>;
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

function flatShots(script: ScriptPayload): ScriptShot[] {
  return script.scenes.flatMap((scene) => scene.shots);
}

function costumeFor(characterKey: string, frame: StoryboardPayload["frames"][number], shot?: ScriptShot) {
  if (characterKey !== "mochi") return frame.costume || "";
  const haystack = `${frame.costume} ${frame.notes} ${frame.visualPrompt} ${shot?.notes || ""} ${shot?.visualPrompt || ""}`.toLowerCase();
  return haystack.includes("ninja") ? "ninja" : "daily";
}

function characterForFrame(
  frame: StoryboardPayload["frames"][number],
  shot: ScriptShot | undefined,
) {
  const key = canonicalCharacterKey(frame.characterKey || shot?.speaker || "");
  if (!(CAST_KEYS as readonly string[]).includes(key)) return "";
  return key;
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
  leaseToken: string,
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
  const updated = await prisma.animEpisodeProduction.updateMany({
    where: { id, leaseToken },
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
      leaseToken: "",
    },
  });
  if (updated.count !== 1) throw new AnimationStudioError("lease_lost");
  return prisma.animEpisodeProduction.findUniqueOrThrow({ where: { id } });
}

async function touchLease(id: string, leaseToken: string) {
  const updated = await prisma.animEpisodeProduction.updateMany({
    where: { id, leaseToken },
    data: { leaseUntil: new Date(Date.now() + 60_000) },
  });
  if (updated.count !== 1) throw new AnimationStudioError("lease_lost");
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
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`anim-prod:${input.episodeId}`}))`;
    const latest = await tx.animEpisodeProduction.findFirst({
      where: { episodeId: input.episodeId },
      orderBy: { version: "desc" },
    });
    if (latest && !["completed", "qa_blocked", "failed"].includes(latest.status) && latest.leaseUntil && latest.leaseUntil > new Date()) {
      return latest;
    }
    if (latest && ["awaiting_script", "awaiting_storyboard", "awaiting_shot_approval", "awaiting_voice_review", "awaiting_timeline_approval", "awaiting_reference", "awaiting_subtitles", "running"].includes(latest.status)) {
      return latest;
    }
    return tx.animEpisodeProduction.create({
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
  });
}

async function approvedReferenceForCharacter(seriesId: string, characterKey: string, costume: string) {
  const references = await prisma.animCharacterReference.findMany({
    where: { seriesId, characterKey, status: "approved" },
    orderBy: { decidedAt: "desc" },
  });
  const matching = references.filter((reference) => reference.characterKey === characterKey);
  const preferred = costume === "ninja"
    ? matching.find((reference) => reference.view === "costume" && /ninja/i.test(reference.notes))
      || matching.find((reference) => /ninja/i.test(reference.notes))
    : matching.find((reference) => reference.view === "hero")
      || matching.find((reference) => reference.view === "costume" && !/ninja/i.test(reference.notes))
      || matching.find((reference) => reference.view !== "scale");
  const chosen = preferred || (costume === "ninja" ? undefined : matching[0]);
  if (!chosen || chosen.characterKey !== characterKey) return null;
  const asset = await prisma.animAsset.findUnique({ where: { id: chosen.assetId } });
  if (!asset || asset.seriesId !== seriesId || !asset.approved || asset.source === "mock") return null;
  return { asset, reference: chosen };
}

async function referenceForSelectedAsset(seriesId: string, characterKey: string, assetId: string) {
  const references = await prisma.animCharacterReference.findMany({
    where: { seriesId, assetId, status: "approved" },
  });
  if (!references.length) throw new AnimationStudioError("unapproved_reference");
  if (references.some((reference) => reference.characterKey && reference.characterKey !== characterKey)) {
    throw new AnimationStudioError("reference_character_mismatch");
  }
  const own = references.find((reference) => reference.characterKey === characterKey);
  if (!own) throw new AnimationStudioError("reference_character_mismatch");
  const asset = await prisma.animAsset.findUnique({ where: { id: assetId } });
  if (!asset || asset.seriesId !== seriesId || !asset.approved || asset.source === "mock") {
    throw new AnimationStudioError("reference_not_approved_for_media");
  }
  return { asset, reference: own };
}

async function pinnedRevision(input: {
  seriesId: string;
  scope: string;
  targetId: string;
  pinnedId: string;
}) {
  if (!input.pinnedId) return null;
  const revision = await prisma.animCreativeRevision.findUnique({ where: { id: input.pinnedId } });
  if (!revision || revision.seriesId !== input.seriesId || revision.scope !== input.scope || revision.targetId !== input.targetId) {
    throw new AnimationStudioError("revision_changed");
  }
  return revision;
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
  const leaseToken = randomUUID();
  const claimed = await prisma.animEpisodeProduction.updateMany({
    where: {
      id: run.id,
      OR: [{ leaseUntil: null }, { leaseUntil: { lt: new Date() } }],
    },
    data: {
      leaseUntil: new Date(Date.now() + 60_000),
      leaseToken,
      status: run.status === "running" ? "running" : run.status,
    },
  });
  if (claimed.count !== 1) throw new AnimationStudioError("production_busy");

  try {
    return await continueRun(run.id, leaseToken, input.staffId, input.staff);
  } catch (error) {
    await prisma.animEpisodeProduction.updateMany({
      where: { id: run.id, leaseToken },
      data: {
        leaseUntil: null,
        leaseToken: "",
        status: "failed",
        errorCode: error instanceof AnimationStudioError ? error.code : "production_failed",
      },
    });
    throw error;
  }
}

async function continueRun(runId: string, leaseToken: string, staffId: string, staff?: StaffAccess) {
  let run = await prisma.animEpisodeProduction.findUniqueOrThrow({ where: { id: runId } });
  const payload = readPayload(run.payload);

  let approvedScript = run.scriptRevisionId
    ? await pinnedRevision({
        seriesId: run.seriesId,
        scope: "episode_script",
        targetId: run.episodeId,
        pinnedId: run.scriptRevisionId,
      })
    : null;
  if (approvedScript && approvedScript.status !== "approved") {
    throw new AnimationStudioError("revision_changed");
  }
  if (!approvedScript) {
    approvedScript = await prisma.animCreativeRevision.findFirst({
      where: { seriesId: run.seriesId, scope: "episode_script", targetId: run.episodeId, status: "approved" },
      orderBy: { version: "desc" },
    });
  }
  if (!approvedScript) {
    return saveRun(run.id, leaseToken, { status: "awaiting_script", currentStep: "script", payload, errorCode: "approved_script" });
  }
  const script = parseScript(JSON.parse(approvedScript.payload));
  const scriptShots = flatShots(script);

  const boards = await prisma.animCreativeRevision.findMany({
    where: { seriesId: run.seriesId, scope: "storyboard", targetId: run.episodeId },
    orderBy: { version: "desc" },
  });
  let approvedBoard = run.storyboardRevisionId
    ? await pinnedRevision({
        seriesId: run.seriesId,
        scope: "storyboard",
        targetId: run.episodeId,
        pinnedId: run.storyboardRevisionId,
      })
    : null;
  if (approvedBoard && approvedBoard.status === "draft") {
    return saveRun(run.id, leaseToken, {
      status: "awaiting_storyboard",
      currentStep: "storyboard",
      scriptRevisionId: approvedScript.id,
      storyboardRevisionId: approvedBoard.id,
      payload,
      errorCode: "storyboard_approval_required",
    });
  }
  if (approvedBoard && approvedBoard.status !== "approved") {
    throw new AnimationStudioError("revision_changed");
  }
  if (!approvedBoard) {
    approvedBoard = boards.find((revision) => revision.status === "approved") || null;
  }
  if (!approvedBoard) {
    let draftId = boards[0]?.id || "";
    if (!boards.length) {
      const draft = await saveCreativeRevision({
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
            characterKey: shot.speaker,
            costume: costumeFor(shot.speaker, {
              sceneTitle: scene.title,
              camera: shot.camera,
              durationMs: shot.durationMs,
              visualPrompt: shot.visualPrompt,
              referenceAssetId: shot.referenceAssetId,
              notes: shot.notes,
              characterKey: shot.speaker,
              costume: "",
            }, shot),
          }))),
        },
      });
      draftId = draft.id;
    }
    return saveRun(run.id, leaseToken, {
      status: "awaiting_storyboard",
      currentStep: "storyboard",
      scriptRevisionId: approvedScript.id,
      storyboardRevisionId: draftId,
      payload,
      errorCode: "storyboard_approval_required",
    });
  }

  const board = parseStoryboard(JSON.parse(approvedBoard.payload));
  const resolved: Array<{
    characterKey: string;
    costume: string;
    assetId: string;
    referenceId: string;
  }> = [];
  for (const [index, frame] of board.frames.entries()) {
    const shot = scriptShots[index];
    const characterKey = characterForFrame(frame, shot);
    if (!characterKey) {
      return saveRun(run.id, leaseToken, {
        status: "awaiting_reference",
        currentStep: "shots",
        scriptRevisionId: approvedScript.id,
        storyboardRevisionId: approvedBoard.id,
        payload,
        errorCode: "missing_character",
      });
    }
    const costume = costumeFor(characterKey, frame, shot);
    const selected = frame.referenceAssetId
      ? await referenceForSelectedAsset(run.seriesId, characterKey, frame.referenceAssetId)
      : await approvedReferenceForCharacter(run.seriesId, characterKey, costume);
    if (!selected) {
      return saveRun(run.id, leaseToken, {
        status: "awaiting_reference",
        currentStep: "shots",
        scriptRevisionId: approvedScript.id,
        storyboardRevisionId: approvedBoard.id,
        payload,
        errorCode: "missing_approved_reference",
      });
    }
    resolved.push({
      characterKey,
      costume,
      assetId: selected.asset.id,
      referenceId: selected.reference.id,
    });
  }

  const shots: ProductionPayload["shots"] = [];
  let estimated = BigInt(0);
  let actual = BigInt(0);
  for (const [index, frame] of board.frames.entries()) {
    await touchLease(run.id, leaseToken);
    const shotKey = `s${index + 1}`;
    const binding = resolved[index]!;
    const casts = await prisma.animShotCast.findMany({
      where: { seriesId: run.seriesId, episodeId: run.episodeId, shotKey },
    });
    if (!casts.length) {
      await prisma.animShotCast.create({
        data: {
          seriesId: run.seriesId,
          episodeId: run.episodeId,
          shotKey,
          characterKey: binding.characterKey,
          referenceId: binding.referenceId,
          costume: binding.costume,
        },
      });
    } else if (casts.some((cast) => cast.characterKey !== binding.characterKey && casts.length === 1)) {
      throw new AnimationStudioError("reference_character_mismatch");
    }
    const existing = payload.shots.find((shot) => shot.shotKey === shotKey);
    let request = existing
      ? await prisma.animMediaRequest.findUnique({ where: { id: existing.requestId } })
      : null;
    if (request && request.referenceAssetId && request.referenceAssetId !== binding.assetId) {
      throw new AnimationStudioError("reference_changed");
    }
    if (!request) {
      request = await createMediaGeneration({
        seriesId: run.seriesId,
        episodeId: run.episodeId,
        shotKey,
        modelId: "mock-video",
        prompt: frame.visualPrompt || frame.sceneTitle || shotKey,
        referenceAssetId: binding.assetId,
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
      characterKey: binding.characterKey,
      referenceAssetId: binding.assetId,
    });
  }
  payload.shots = shots;
  if (shots.some((shot) => shot.status === "failed")) {
    return saveRun(run.id, leaseToken, {
      status: "failed",
      currentStep: "shots",
      scriptRevisionId: approvedScript.id,
      storyboardRevisionId: approvedBoard.id,
      payload,
      estimatedCostMicros: estimated,
      actualCostMicros: actual,
      errorCode: "shot_failed",
    });
  }
  if (shots.some((shot) => shot.status !== "succeeded")) {
    return saveRun(run.id, leaseToken, {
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
  const dialogueIndexes = scriptShots
    .map((shot, index) => ({ shot, index }))
    .filter((item) => item.shot.dialogueVi.trim());
  for (const [voiceIndex, item] of dialogueIndexes.entries()) {
    const existing = payload.voices[voiceIndex];
    const take = existing
      ? await prisma.animVoiceTake.findUnique({ where: { id: existing.takeId } })
      : await createVoiceTake({
          seriesId: run.seriesId,
          episodeId: run.episodeId,
          characterKey: canonicalCharacterKey(item.shot.speaker || resolved[item.index]?.characterKey || ""),
          emotion: emotionFor(item.shot.emotion),
          dialogueVi: item.shot.dialogueVi,
          subtitleEn: item.shot.subtitleEn,
          startMs: Math.max(0, item.shot.cueStartMs),
          endMs: Math.max(item.shot.cueStartMs + 700, item.shot.cueEndMs || item.shot.cueStartMs + 1200),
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
    return saveRun(run.id, leaseToken, {
      status: "awaiting_voice_review",
      currentStep: "voices",
      scriptRevisionId: approvedScript.id,
      storyboardRevisionId: approvedBoard.id,
      payload,
      estimatedCostMicros: estimated,
      actualCostMicros: actual,
      errorCode: "voice_review_required",
    });
  }

  payload.subtitles = dialogueIndexes.map((item) => ({
    shotKey: `s${item.index + 1}`,
    text: item.shot.subtitleEn,
    startMs: Math.max(0, item.shot.cueStartMs),
    endMs: Math.max(item.shot.cueStartMs + 700, item.shot.cueEndMs || item.shot.cueStartMs + 1200),
  }));
  if (payload.subtitles.some((cue) => !cue.text.trim())) {
    return saveRun(run.id, leaseToken, {
      status: "awaiting_subtitles",
      currentStep: "subtitles",
      scriptRevisionId: approvedScript.id,
      storyboardRevisionId: approvedBoard.id,
      payload,
      errorCode: "missing_subtitle",
    });
  }

  if (!run.timelineId) {
    const timelineId = await draftTimeline(run.episodeId, script, shots, staffId);
    if (timelineId) {
      const pinned = await prisma.animEpisodeProduction.updateMany({
        where: { id: run.id, leaseToken },
        data: { timelineId },
      });
      if (pinned.count !== 1) throw new AnimationStudioError("lease_lost");
      run = await prisma.animEpisodeProduction.findUniqueOrThrow({ where: { id: run.id } });
    } else {
      payload.qa = ["timeline_unavailable"];
    }
  }
  if (run.timelineId) {
    const timeline = await prisma.animTimeline.findUnique({ where: { id: run.timelineId } });
    if (!timeline || timeline.status !== "approved") {
      return saveRun(run.id, leaseToken, {
        status: "awaiting_timeline_approval",
        currentStep: "compose",
        scriptRevisionId: approvedScript.id,
        storyboardRevisionId: approvedBoard.id,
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
  return saveRun(run.id, leaseToken, {
    status: payload.qa.length ? "qa_blocked" : "completed",
    currentStep: "qa",
    scriptRevisionId: approvedScript.id,
    storyboardRevisionId: approvedBoard.id,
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
  if (run.leaseUntil && run.leaseUntil > new Date()) throw new AnimationStudioError("production_busy");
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
  const updated = await prisma.animEpisodeProduction.updateMany({
    where: {
      id: run.id,
      OR: [{ leaseUntil: null }, { leaseUntil: { lt: new Date() } }],
    },
    data: {
      payload: JSON.stringify(payload),
      retryCount: run.retryCount + 1,
      status: "awaiting_shot_approval",
      currentStep: "shots",
      errorCode: "",
      leaseUntil: null,
      leaseToken: "",
    },
  });
  if (updated.count !== 1) throw new AnimationStudioError("production_busy");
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

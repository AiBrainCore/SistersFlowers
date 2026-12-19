import { prisma } from "@/lib/db";
import { AnimationStudioError } from "./errors";
import { requireAnimationStudioEnabled } from "./settings";
import { inspectEpisodeCues } from "./timeline-cues";

export const TIMELINE_MIN_MS = 30_000;
export const TIMELINE_MAX_MS = 45_000;
export const SUBTITLE_SAFE_BOTTOM_PX = 180;
export const SUBTITLE_SAFE_MARGIN_PX = 72;
export const SUBTITLE_MAX_LINE = 42;

const FRAMINGS = new Set(["wide", "medium", "close", "insert"]);
const CROPS = new Set(["cover", "contain"]);
const TRANSITIONS = new Set(["cut", "fade", "dissolve"]);
const DIALOGUE_LANGS = new Set(["vi", "en", "ru", "ko", "zh"]);

export type DialogueInput = {
  language: string;
  startMs: number;
  endMs: number;
  text: string;
  audioAssetId?: string | null;
};

export type SubtitleInput = {
  language?: string;
  startMs: number;
  endMs: number;
  text: string;
};

export type ShotInput = {
  durationMs: number;
  cameraFraming: string;
  assetId?: string | null;
  cropMode?: string;
  cropX?: number;
  cropY?: number;
  transition?: string;
  transitionMs?: number;
  logoSafe?: boolean;
  dialogue?: DialogueInput[];
  subtitles?: SubtitleInput[];
};

export type SceneInput = {
  title: string;
  durationMs: number;
  shots: ShotInput[];
};

export type TimelineInput = {
  durationMs: number;
  notes?: string;
  audioAssetId?: string | null;
  logoAssetId?: string | null;
  scenes: SceneInput[];
};

function asInt(value: unknown, code: string): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new AnimationStudioError(code);
  }
  return value;
}

function cleanText(value: unknown, max: number, code: string): string {
  if (typeof value !== "string") throw new AnimationStudioError(code);
  const text = value.replace(/\s+/g, " ").trim();
  if (!text || text.length > max) throw new AnimationStudioError(code);
  return text;
}

export function subtitleFitsSafeArea(text: string): boolean {
  const lines = text.split(/\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length < 1 || lines.length > 2) return false;
  return lines.every((line) => line.length <= SUBTITLE_MAX_LINE);
}

export function validateTimelineInput(input: TimelineInput): TimelineInput {
  const durationMs = asInt(input.durationMs, "invalid_timeline");
  if (durationMs < TIMELINE_MIN_MS || durationMs > TIMELINE_MAX_MS) {
    throw new AnimationStudioError("timeline_bounds");
  }
  if (!Array.isArray(input.scenes) || input.scenes.length < 1 || input.scenes.length > 24) {
    throw new AnimationStudioError("invalid_timeline");
  }

  let sceneSum = 0;
  let shotCount = 0;
  const scenes = input.scenes.map((scene) => {
    const sceneDuration = asInt(scene.durationMs, "invalid_timeline");
    if (!Array.isArray(scene.shots) || scene.shots.length < 1) {
      throw new AnimationStudioError("invalid_timeline");
    }
    let shotSum = 0;
    const shots = scene.shots.map((shot) => {
      shotCount += 1;
      const shotDuration = asInt(shot.durationMs, "invalid_timeline");
      if (shotDuration < 500 || shotDuration > 15_000) {
        throw new AnimationStudioError("timeline_bounds");
      }
      if (!FRAMINGS.has(shot.cameraFraming)) throw new AnimationStudioError("invalid_framing");
      const cropMode = shot.cropMode || "cover";
      if (!CROPS.has(cropMode)) throw new AnimationStudioError("invalid_crop");
      const cropX = shot.cropX ?? 50;
      const cropY = shot.cropY ?? 50;
      if (!Number.isInteger(cropX) || !Number.isInteger(cropY) || cropX < 0 || cropX > 100 || cropY < 0 || cropY > 100) {
        throw new AnimationStudioError("invalid_crop");
      }
      const transition = shot.transition || "cut";
      if (!TRANSITIONS.has(transition)) throw new AnimationStudioError("invalid_transition");
      const transitionMs = shot.transitionMs ?? 0;
      if (!Number.isInteger(transitionMs) || transitionMs < 0 || transitionMs > 1000) {
        throw new AnimationStudioError("invalid_transition");
      }
      if (transition === "cut" && transitionMs !== 0) throw new AnimationStudioError("invalid_transition");
      if (transition !== "cut" && (transitionMs < 100 || transitionMs >= shotDuration)) {
        throw new AnimationStudioError("invalid_transition");
      }

      const dialogue = (shot.dialogue || []).map((cue) => {
        if (!DIALOGUE_LANGS.has(cue.language)) throw new AnimationStudioError("invalid_dialogue");
        const startMs = asInt(cue.startMs, "invalid_dialogue");
        const endMs = asInt(cue.endMs, "invalid_dialogue");
        if (startMs < 0 || endMs <= startMs || endMs > shotDuration) {
          throw new AnimationStudioError("timeline_bounds");
        }
        return {
          language: cue.language,
          startMs,
          endMs,
          text: cleanText(cue.text, 180, "invalid_dialogue"),
          audioAssetId: cue.audioAssetId || null,
        };
      });

      const subtitles = (shot.subtitles || []).map((cue) => {
        const language = cue.language || "en";
        if (language !== "en") throw new AnimationStudioError("invalid_subtitle");
        const startMs = asInt(cue.startMs, "invalid_subtitle");
        const endMs = asInt(cue.endMs, "invalid_subtitle");
        if (startMs < 0 || endMs <= startMs || endMs > shotDuration) {
          throw new AnimationStudioError("timeline_bounds");
        }
        const text = typeof cue.text === "string" ? cue.text.trim() : "";
        if (!subtitleFitsSafeArea(text)) throw new AnimationStudioError("subtitle_safe_area");
        return { language, startMs, endMs, text };
      });
      const ordered = [...subtitles].sort((a, b) => a.startMs - b.startMs);
      for (let index = 1; index < ordered.length; index += 1) {
        if (ordered[index].startMs < ordered[index - 1].endMs) {
          throw new AnimationStudioError("subtitle_overlap");
        }
      }

      shotSum += shotDuration;
      return {
        durationMs: shotDuration,
        cameraFraming: shot.cameraFraming,
        assetId: shot.assetId || null,
        cropMode,
        cropX,
        cropY,
        transition,
        transitionMs,
        logoSafe: shot.logoSafe !== false,
        dialogue,
        subtitles,
      };
    });
    if (shotSum !== sceneDuration) throw new AnimationStudioError("timeline_bounds");
    sceneSum += sceneDuration;
    return {
      title: cleanText(scene.title, 80, "invalid_timeline"),
      durationMs: sceneDuration,
      shots,
    };
  });

  if (shotCount > 48) throw new AnimationStudioError("invalid_timeline");
  if (sceneSum !== durationMs) throw new AnimationStudioError("timeline_bounds");
  inspectEpisodeCues(scenes.flatMap((scene) => scene.shots));

  return {
    durationMs,
    notes: typeof input.notes === "string" ? input.notes.slice(0, 2000) : "",
    audioAssetId: input.audioAssetId || null,
    logoAssetId: input.logoAssetId || null,
    scenes,
  };
}

export async function saveTimelineRevision(input: {
  episodeId: string;
  timeline: TimelineInput;
  staffId: string;
}) {
  await requireAnimationStudioEnabled();
  const timeline = validateTimelineInput(input.timeline);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "AnimEpisode" WHERE "id" = ${input.episodeId} FOR UPDATE
        `;
        if (!locked[0]) throw new AnimationStudioError("not_found");
        const latest = await tx.animTimeline.findFirst({
          where: { episodeId: input.episodeId },
          orderBy: { revision: "desc" },
        });
        const revision = (latest?.revision || 0) + 1;
        return tx.animTimeline.create({
          data: {
            episodeId: input.episodeId,
            revision,
            status: "draft",
            durationMs: timeline.durationMs,
            notes: timeline.notes || "",
            audioAssetId: timeline.audioAssetId || null,
            logoAssetId: timeline.logoAssetId || null,
            createdByStaffId: input.staffId,
            scenes: {
              create: timeline.scenes.map((scene, sceneIndex) => ({
                sortOrder: sceneIndex + 1,
                title: scene.title,
                durationMs: scene.durationMs,
                shots: {
                  create: scene.shots.map((shot, shotIndex) => ({
                    sortOrder: shotIndex + 1,
                    durationMs: shot.durationMs,
                    cameraFraming: shot.cameraFraming,
                    assetId: shot.assetId || null,
                    cropMode: shot.cropMode || "cover",
                    cropX: shot.cropX ?? 50,
                    cropY: shot.cropY ?? 50,
                    transition: shot.transition || "cut",
                    transitionMs: shot.transitionMs ?? 0,
                    logoSafe: shot.logoSafe !== false,
                    dialogue: {
                      create: (shot.dialogue || []).map((cue) => ({
                        language: cue.language,
                        startMs: cue.startMs,
                        endMs: cue.endMs,
                        text: cue.text,
                        audioAssetId: cue.audioAssetId || null,
                      })),
                    },
                    subtitles: {
                      create: (shot.subtitles || []).map((cue) => ({
                        language: cue.language || "en",
                        startMs: cue.startMs,
                        endMs: cue.endMs,
                        text: cue.text,
                        safeBottomPx: SUBTITLE_SAFE_BOTTOM_PX,
                        safeMarginPx: SUBTITLE_SAFE_MARGIN_PX,
                      })),
                    },
                  })),
                },
              })),
            },
          },
          include: timelineInclude,
        });
      });
    } catch (error) {
      const conflict =
        typeof error === "object" && error && "code" in error && (error as { code?: string }).code === "P2002";
      if (!conflict || attempt === 4) throw error;
    }
  }
  throw new AnimationStudioError("timeline_revision_conflict");
}

const timelineInclude = {
  scenes: {
    orderBy: { sortOrder: "asc" as const },
    include: {
      shots: {
        orderBy: { sortOrder: "asc" as const },
        include: {
          dialogue: { orderBy: { startMs: "asc" as const } },
          subtitles: { orderBy: { startMs: "asc" as const } },
        },
      },
    },
  },
};

export async function listTimelines(episodeId: string) {
  await requireAnimationStudioEnabled();
  return prisma.animTimeline.findMany({
    where: { episodeId },
    orderBy: { revision: "desc" },
    include: timelineInclude,
  });
}

export async function approveTimelineRevision(input: { timelineId: string; staffId: string }) {
  await requireAnimationStudioEnabled();
  return prisma.$transaction(async (tx) => {
    const timeline = await tx.animTimeline.findUnique({ where: { id: input.timelineId } });
    if (!timeline) throw new AnimationStudioError("not_found");
    await tx.$queryRaw`SELECT "id" FROM "AnimEpisode" WHERE "id" = ${timeline.episodeId} FOR UPDATE`;
    await tx.animTimeline.updateMany({
      where: { episodeId: timeline.episodeId, status: "approved", id: { not: timeline.id } },
      data: { status: "superseded" },
    });
    return tx.animTimeline.update({
      where: { id: timeline.id },
      data: {
        status: "approved",
        approvedByStaffId: input.staffId,
        approvedAt: new Date(),
      },
    });
  });
}

export async function loadApprovedTimeline(episodeId: string) {
  return prisma.animTimeline.findFirst({
    where: { episodeId, status: "approved" },
    orderBy: { revision: "desc" },
    include: timelineInclude,
  });
}

/** Draft beat outline for S01E01. Shot media stays empty until approved assets are attached. */
export function pilotOutlineTimeline(): TimelineInput {
  const beats = [
    "Shop closes",
    "Quiet time",
    "The envelope",
    "Denial",
    "The knock",
    "Cliffhanger",
  ];
  return {
    durationMs: 36_000,
    notes: "S01E01 working outline. Assets and voice are not approved by this draft.",
    scenes: beats.map((title, index) => ({
      title,
      durationMs: 6_000,
      shots: [
        {
          durationMs: 6_000,
          cameraFraming: index === 2 || index === 4 ? "close" : "medium",
          transition: index === 0 ? "cut" : "fade",
          transitionMs: index === 0 ? 0 : 300,
          cropMode: "cover",
          cropX: 50,
          cropY: 50,
          logoSafe: true,
          dialogue: [],
          subtitles: [],
        },
      ],
    })),
  };
}

export async function createPilotOutline(input: { episodeId: string; staffId: string }) {
  await requireAnimationStudioEnabled();
  const episode = await prisma.animEpisode.findUnique({
    where: { id: input.episodeId },
    include: { season: { include: { series: true } } },
  });
  if (!episode) throw new AnimationStudioError("not_found");
  if (episode.season.series.slug !== "ivory" || episode.number !== 1) {
    throw new AnimationStudioError("pilot_outline_scope");
  }
  return saveTimelineRevision({
    episodeId: episode.id,
    timeline: pilotOutlineTimeline(),
    staffId: input.staffId,
  });
}

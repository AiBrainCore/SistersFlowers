import { AnimationStudioError } from "./errors";

export type CueWindow = {
  startMs: number;
  endMs: number;
  text?: string;
  language?: string;
  audioAssetId?: string | null;
};

export type CueShot = {
  durationMs: number;
  transition?: string;
  transitionMs?: number;
  dialogue?: CueWindow[];
  subtitles?: CueWindow[];
};

export function assertSubtitleTiming(cue: { startMs: number; endMs: number; text: string }) {
  const duration = cue.endMs - cue.startMs;
  if (duration < 700 || duration > 8000) throw new AnimationStudioError("subtitle_timing");
  const chars = cue.text.replace(/\s+/g, " ").trim().length;
  if (chars / (duration / 1000) > 25) throw new AnimationStudioError("subtitle_timing");
}

export function voiceChunkFitsCue(chunkMs: number, cueDurationMs: number) {
  return chunkMs >= 200 && chunkMs <= cueDurationMs + 200;
}

/**
 * Whole-episode subtitle order, overlap, readability, and coverage of Vietnamese dialogue.
 * Draft shots with no dialogue may omit subtitles.
 */
export function inspectEpisodeCues(shots: CueShot[]) {
  if (shots[0]?.transition === "dissolve") throw new AnimationStudioError("invalid_transition");
  for (let index = 1; index < shots.length; index += 1) {
    const shot = shots[index];
    const previous = shots[index - 1];
    if ((shot.transition === "fade" || shot.transition === "dissolve") && (shot.transitionMs || 0) >= previous.durationMs) {
      throw new AnimationStudioError("invalid_transition");
    }
  }

  const absolute: Array<{ startMs: number; endMs: number }> = [];
  let cursor = 0;
  for (const shot of shots) {
    const spoken = (shot.dialogue || [])
      .filter((cue) => cue.language === "vi")
      .slice()
      .sort((a, b) => a.startMs - b.startMs);
    for (let index = 1; index < spoken.length; index += 1) {
      if (spoken[index].startMs < spoken[index - 1].endMs) {
        throw new AnimationStudioError("dialogue_overlap");
      }
    }
    for (const cue of shot.subtitles || []) {
      assertSubtitleTiming({ startMs: cue.startMs, endMs: cue.endMs, text: cue.text || "" });
      absolute.push({ startMs: cursor + cue.startMs, endMs: cursor + cue.endMs });
    }
    for (const line of spoken) {
      const covered = (shot.subtitles || []).some(
        (cue) => cue.startMs < line.endMs && line.startMs < cue.endMs,
      );
      if (!covered) throw new AnimationStudioError("subtitle_gap");
    }
    cursor += shot.durationMs;
  }

  absolute.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
  for (let index = 1; index < absolute.length; index += 1) {
    if (absolute[index].startMs < absolute[index - 1].endMs) {
      throw new AnimationStudioError("subtitle_overlap");
    }
  }
  if (absolute.some((cue) => cue.startMs < 0 || cue.endMs > cursor)) {
    throw new AnimationStudioError("subtitle_timing");
  }
  return absolute;
}

export function vietnameseCues(shots: CueShot[]) {
  const cues: Array<CueWindow & { absoluteStartMs: number; absoluteEndMs: number; shotIndex: number; cueIndex: number }> = [];
  let cursor = 0;
  shots.forEach((shot, shotIndex) => {
    (shot.dialogue || []).forEach((cue, cueIndex) => {
      if (cue.language !== "vi") return;
      cues.push({
        ...cue,
        absoluteStartMs: cursor + cue.startMs,
        absoluteEndMs: cursor + cue.endMs,
        shotIndex,
        cueIndex,
      });
    });
    cursor += shot.durationMs;
  });
  return cues;
}

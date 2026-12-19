import { listCreativeRevisions, saveCreativeRevision, type ScriptPayload } from "./creative";
import { AnimationStudioError } from "./errors";
import { requireEpisodeInSeries, requireSeriesAccess, type StaffAccess } from "./series-access";
import { requireAnimationStudioEnabled } from "./settings";

function shot(input: {
  camera: string;
  durationMs: number;
  emotion: string;
  speaker: string;
  dialogueVi?: string;
  subtitleEn?: string;
  visualPrompt: string;
  notes?: string;
}) {
  return {
    camera: input.camera,
    durationMs: input.durationMs,
    emotion: input.emotion,
    speaker: input.speaker,
    dialogueVi: input.dialogueVi || "",
    subtitleEn: input.subtitleEn || "",
    cueStartMs: 0,
    cueEndMs: input.dialogueVi ? Math.min(input.durationMs, 2800) : 0,
    visualPrompt: input.visualPrompt,
    referenceAssetId: "",
    notes: input.notes || "",
  };
}

/** Working draft for S01E01. Status stays draft until the owner reviews it. */
export function blackEnvelopeDraft(): ScriptPayload {
  return {
    notes: "S01E01 The Black Envelope working draft. Not approved. Owner review is required before canon.",
    scenes: [
      {
        title: "Closing time",
        dramaticPurpose: "Open the night",
        action: "The doors lock, the shop sign glows, and Ivory comes to life.",
        notes: "0-5s",
        shots: [
          shot({
            camera: "wide",
            durationMs: 5000,
            emotion: "warm",
            speaker: "ivory",
            dialogueVi: "Cuối cùng cũng hết giờ làm!",
            subtitleEn: "Finally, closing time!",
            visualPrompt: "Shop doors lock, Sisters Flowers sign glows, Ivory comes to life.",
          }),
        ],
      },
      {
        title: "Cookies",
        dramaticPurpose: "Introduce the cast joke",
        action: "Mochi asks Cookie for cookies. Cookie answers that he is an olive tree.",
        notes: "5-11s",
        shots: [
          shot({
            camera: "medium",
            durationMs: 3000,
            emotion: "playful",
            speaker: "mochi",
            dialogueVi: "Chú Cookie, chú có bánh quy không?",
            subtitleEn: "Cookie, got any cookies?",
            visualPrompt: "Mochi in the daily costume asks Cookie for cookies.",
          }),
          shot({
            camera: "medium",
            durationMs: 3000,
            emotion: "serious",
            speaker: "cookie",
            dialogueVi: "Ta là cây ô liu.",
            subtitleEn: "I'm an olive tree.",
            visualPrompt: "Cookie, the olive tree, answers while holding tea.",
          }),
        ],
      },
      {
        title: "The envelope",
        dramaticPurpose: "Deliver the mystery",
        action: "A black envelope slides under the door.",
        notes: "11-16s",
        shots: [
          shot({
            camera: "close",
            durationMs: 5000,
            emotion: "surprised",
            speaker: "mochi",
            dialogueVi: "Chị Ivory, thư tình kìa!",
            subtitleEn: "Ivory, a love letter!",
            visualPrompt: "A black envelope slides under the door. Mochi jumps onto it.",
          }),
        ],
      },
      {
        title: "The letter",
        dramaticPurpose: "Read the invitation",
        action: "Ivory reads the letter. Rosie faints theatrically.",
        notes: "16-24s",
        shots: [
          shot({
            camera: "close",
            durationMs: 5000,
            emotion: "serious",
            speaker: "ivory",
            dialogueVi: "Trái tim đầy gai cũng xứng đáng được yêu. Hẹn em lúc nửa đêm.",
            subtitleEn: "Even a prickly heart deserves love. Meet me at midnight.",
            visualPrompt: "Ivory reads the letter. Rosie reacts beside her.",
          }),
          shot({
            camera: "medium",
            durationMs: 3000,
            emotion: "surprised",
            speaker: "rosie",
            visualPrompt: "Rosie faints theatrically onto petals.",
            notes: "Silent reaction",
          }),
        ],
      },
      {
        title: "Blush",
        dramaticPurpose: "Comic denial",
        action: "Mochi notices the blush. Ivory says it is photosynthesis.",
        notes: "24-31s",
        shots: [
          shot({
            camera: "close",
            durationMs: 3000,
            emotion: "playful",
            speaker: "mochi",
            dialogueVi: "Chị đỏ mặt kìa!",
            subtitleEn: "You're blushing!",
            visualPrompt: "Mochi points at Ivory's blush.",
          }),
          shot({
            camera: "close",
            durationMs: 4000,
            emotion: "serious",
            speaker: "ivory",
            dialogueVi: "Chị đang quang hợp thôi!",
            subtitleEn: "It's just photosynthesis!",
            visualPrompt: "Ivory denies the blush. Mochi looks at the moon, then at Ivory.",
          }),
        ],
      },
      {
        title: "The knock",
        dramaticPurpose: "Cliffhanger",
        action: "Three knocks. Ivory asks if the door is locked.",
        notes: "31-40s",
        shots: [
          shot({
            camera: "medium",
            durationMs: 3000,
            emotion: "whisper",
            speaker: "ivory",
            dialogueVi: "Mochi… cửa khóa rồi mà?",
            subtitleEn: "Mochi… the door's locked, right?",
            visualPrompt: "Three knocks. A shadow waits behind frosted glass.",
          }),
          shot({
            camera: "close",
            durationMs: 3000,
            emotion: "playful",
            speaker: "mochi",
            dialogueVi: "Em khóa rồi!",
            subtitleEn: "I locked it!",
            visualPrompt: "Mochi answers. Cookie sets the cup down. Hard cut.",
          }),
          shot({
            camera: "wide",
            durationMs: 3000,
            emotion: "neutral",
            speaker: "ivory",
            visualPrompt: "Title card space for IVORY After Hours. No generated lettering required.",
            notes: "End card",
          }),
        ],
      },
    ],
  };
}

export function blackEnvelopeDurationMs(script = blackEnvelopeDraft()) {
  return script.scenes.reduce((sum, scene) => sum + scene.shots.reduce((inner, item) => inner + item.durationMs, 0), 0);
}

export async function prepareBlackEnvelopeDraft(input: {
  seriesId: string;
  episodeId: string;
  staffId: string;
  staff?: StaffAccess;
}) {
  await requireAnimationStudioEnabled();
  await requireSeriesAccess(input.seriesId, input.staff);
  await requireEpisodeInSeries(input.episodeId, input.seriesId);
  const existing = await listCreativeRevisions(input.seriesId, "episode_script", input.episodeId);
  const draft = existing.find((revision) => revision.source === "working_draft" && revision.summary.startsWith("S01E01"));
  if (draft) return draft;
  const payload = blackEnvelopeDraft();
  const duration = blackEnvelopeDurationMs(payload);
  if (duration < 30000 || duration > 45000) throw new AnimationStudioError("timeline_bounds");
  return saveCreativeRevision({
    seriesId: input.seriesId,
    scope: "episode_script",
    targetId: input.episodeId,
    staffId: input.staffId,
    summary: "S01E01 The Black Envelope working draft",
    source: "working_draft",
    payload,
  });
}

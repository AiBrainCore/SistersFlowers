import { prisma } from "@/lib/db";
import { storeUploadedAsset } from "./catalog";
import { AnimationStudioError } from "./errors";
import { requireAnimationStudioEnabled } from "./settings";

export const VOICE_EMOTIONS = ["neutral", "warm", "playful", "serious", "surprised", "whisper"] as const;

const CANON_GENDER: Record<string, string> = {
  ivory: "female",
  rosie: "female",
  mochi: "female",
  romeo: "male",
  cookie: "male",
};

const previewSeq = new Map<string, number>();

export function nextPreviewTicket(key: string): number {
  const next = (previewSeq.get(key) || 0) + 1;
  previewSeq.set(key, next);
  return next;
}

export function previewTicketCurrent(key: string, ticket: number): boolean {
  return previewSeq.get(key) === ticket;
}

export function voiceLineIssues(input: {
  characterKey: string;
  emotion: string;
  dialogueVi: string;
  subtitleEn: string;
  startMs: number;
  endMs: number;
  durationMs?: number | null;
}): string[] {
  const issues: string[] = [];
  if (!input.characterKey.trim()) issues.push("missing_speaker");
  if (!VOICE_EMOTIONS.includes(input.emotion as (typeof VOICE_EMOTIONS)[number])) issues.push("missing_emotion");
  if (!input.dialogueVi.trim()) issues.push("missing_dialogue");
  if (input.dialogueVi.trim() && !input.subtitleEn.trim()) issues.push("missing_subtitle");
  if (!(input.endMs > input.startMs)) issues.push("cue_timing");
  if (input.durationMs != null && input.durationMs > input.endMs - input.startMs + 150) {
    issues.push("duration_overflow");
  }
  return issues;
}

export async function ensureVoiceProfiles(seriesId: string) {
  await requireAnimationStudioEnabled();
  const characters = await prisma.animCharacter.findMany({ where: { seriesId } });
  const created = [];
  for (const character of characters) {
    const existing = await prisma.animVoiceProfile.findFirst({
      where: { seriesId, characterKey: character.key },
      orderBy: { version: "desc" },
    });
    if (existing) {
      created.push(existing);
      continue;
    }
    created.push(
      await prisma.animVoiceProfile.create({
        data: {
          seriesId,
          characterKey: character.key,
          gender: CANON_GENDER[character.key] || "",
          language: "vi",
          direction: "",
          version: 1,
          status: "draft",
          cloningAllowed: false,
          consentRecorded: false,
        },
      }),
    );
  }
  return created;
}

export async function saveVoiceDirection(input: {
  seriesId: string;
  characterKey: string;
  direction: string;
  gender: string;
}) {
  await requireAnimationStudioEnabled();
  if (input.gender !== "female" && input.gender !== "male") {
    throw new AnimationStudioError("invalid_voice");
  }
  const latest = await prisma.animVoiceProfile.findFirst({
    where: { seriesId: input.seriesId, characterKey: input.characterKey },
    orderBy: { version: "desc" },
  });
  return prisma.animVoiceProfile.create({
    data: {
      seriesId: input.seriesId,
      characterKey: input.characterKey.slice(0, 60),
      gender: input.gender,
      language: "vi",
      direction: input.direction.trim().slice(0, 500),
      version: (latest?.version || 0) + 1,
      status: "draft",
      cloningAllowed: false,
      consentRecorded: false,
    },
  });
}

function silentWav(durationMs: number): Buffer {
  const sampleRate = 8000;
  const samples = Math.max(1, Math.round((sampleRate * Math.min(durationMs, 15000)) / 1000));
  const dataSize = samples * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);
  return buffer;
}

export async function createVoiceTake(input: {
  seriesId: string;
  episodeId: string;
  characterKey: string;
  emotion: string;
  dialogueVi: string;
  subtitleEn: string;
  startMs: number;
  endMs: number;
  staffId: string;
  cloneVoice?: boolean;
}) {
  const settings = await requireAnimationStudioEnabled();
  if (input.cloneVoice) throw new AnimationStudioError("voice_clone_requires_consent");
  if (settings.paidVoiceEnabled) {
    // Paid voice stays unused. The flag alone does not call a provider.
  }
  const profile = await prisma.animVoiceProfile.findFirst({
    where: { seriesId: input.seriesId, characterKey: input.characterKey },
    orderBy: { version: "desc" },
  });
  if (!profile) throw new AnimationStudioError("missing_voice_profile");
  if (profile.cloningAllowed && !profile.consentRecorded) {
    throw new AnimationStudioError("voice_clone_requires_consent");
  }
  const issues = voiceLineIssues(input);
  if (issues.length) throw new AnimationStudioError(issues[0] || "invalid_voice");
  const episode = await prisma.animEpisode.findUnique({
    where: { id: input.episodeId },
    include: { season: true },
  });
  if (!episode || episode.season.seriesId !== input.seriesId) throw new AnimationStudioError("not_found");

  const take = await prisma.animVoiceTake.create({
    data: {
      seriesId: input.seriesId,
      episodeId: input.episodeId,
      characterKey: input.characterKey,
      profileVersion: profile.version,
      emotion: input.emotion,
      dialogueVi: input.dialogueVi.trim().slice(0, 500),
      subtitleEn: input.subtitleEn.trim().slice(0, 500),
      startMs: input.startMs,
      endMs: input.endMs,
      status: "draft",
      languageReview: "pending",
      estimatedCostMicros: BigInt(0),
      createdByStaffId: input.staffId,
    },
  });
  const asset = await storeUploadedAsset({
    seriesId: input.seriesId,
    episodeId: input.episodeId,
    kind: "audio",
    mimeType: "audio/wav",
    bytes: silentWav(input.endMs - input.startMs),
    source: "mock",
  });
  return prisma.animVoiceTake.update({
    where: { id: take.id },
    data: { audioAssetId: asset.id, status: "generated" },
  });
}

export async function approveVoiceLanguage(input: { takeId: string; staffId: string }) {
  await requireAnimationStudioEnabled();
  const take = await prisma.animVoiceTake.findUnique({ where: { id: input.takeId } });
  if (!take) throw new AnimationStudioError("not_found");
  return prisma.animVoiceTake.update({
    where: { id: take.id },
    data: { languageReview: "approved", status: "approved" },
  });
}

export interface LipSyncProvider {
  id: string;
  paid: boolean;
  submit(input: { takeId: string; audioAssetId: string }): Promise<{ status: string }>;
}

export const mockLipSync: LipSyncProvider = {
  id: "mock",
  paid: false,
  async submit() {
    return { status: "mocked" };
  },
};

export async function requestLipSync(takeId: string) {
  const settings = await requireAnimationStudioEnabled();
  const take = await prisma.animVoiceTake.findUnique({ where: { id: takeId } });
  if (!take?.audioAssetId) throw new AnimationStudioError("not_found");
  if (settings.paidLipSyncEnabled) {
    throw new AnimationStudioError("paid_provider_disabled");
  }
  const result = await mockLipSync.submit({ takeId, audioAssetId: take.audioAssetId });
  return prisma.animVoiceTake.update({
    where: { id: take.id },
    data: { lipSyncStatus: result.status },
  });
}

export async function listVoiceStudio(seriesId: string) {
  await requireAnimationStudioEnabled();
  const [profiles, takes] = await Promise.all([
    prisma.animVoiceProfile.findMany({ where: { seriesId }, orderBy: [{ characterKey: "asc" }, { version: "desc" }] }),
    prisma.animVoiceTake.findMany({ where: { seriesId }, orderBy: { createdAt: "desc" }, take: 40 }),
  ]);
  return { profiles, takes };
}

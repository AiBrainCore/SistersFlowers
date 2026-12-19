import { createHash } from "crypto";
import { prisma } from "@/lib/db";
import { approveScriptVersion, saveScriptVersion } from "./catalog";
import { AnimationStudioError } from "./errors";
import { requireAnimationStudioEnabled } from "./settings";
import { saveTimelineRevision, type TimelineInput } from "./timeline";
import { normalizeCreativeImportText } from "./handoff";

export const CREATIVE_SCOPES = [
  "bible",
  "season_plan",
  "future_ideas",
  "episode_script",
  "storyboard",
  "continuity",
] as const;

export type CreativeScope = (typeof CREATIVE_SCOPES)[number];

export type CreativeConflict = {
  code: string;
  scope?: string;
  targetId?: string;
  detail: string;
};

export type ContinuityFinding = {
  code: string;
  scope: string;
  targetId: string;
  detail: string;
};

const TEXT_MAX = 4000;

function text(value: unknown, max = TEXT_MAX): string {
  if (value == null) return "";
  if (typeof value !== "string") throw new AnimationStudioError("invalid_creative");
  return value.replace(/\r\n/g, "\n").trim().slice(0, max);
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new AnimationStudioError("invalid_creative");
  }
  return value as Record<string, unknown>;
}

function asList(value: unknown, max: number): unknown[] {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > max) throw new AnimationStudioError("invalid_creative");
  return value;
}

function intOr(value: unknown, fallback: number): number {
  if (value == null || value === "") return fallback;
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(number)) throw new AnimationStudioError("invalid_creative");
  return number;
}

export type BiblePayload = {
  premise: string;
  subtitle: string;
  tone: string;
  universeRules: string;
  canonNotes: string;
  locations: string;
  mysteries: string;
  restrictions: string;
  references: string;
  characters: Array<{
    key: string;
    bio: string;
    appearance: string;
    voice: string;
    gender: string;
    inspiration: string;
    notes: string;
  }>;
  relationships: Array<{ fromKey: string; toKey: string; kind: string; notes: string }>;
};

export type SeasonPlanPayload = {
  arcStatus: "planned" | "canonical";
  storyDirection: string;
  characterTransformations: string;
  timeline: string;
  unresolvedQuestions: string;
  futureIdeas: string;
  notes: string;
  episodeSummaries: Array<{ number: number; summary: string }>;
};

export type FutureIdeasPayload = {
  ideas: Array<{ seasonNumber: number; direction: string; status: "draft" }>;
};

export type ScriptShot = {
  camera: string;
  durationMs: number;
  emotion: string;
  speaker: string;
  dialogueVi: string;
  subtitleEn: string;
  cueStartMs: number;
  cueEndMs: number;
  visualPrompt: string;
  referenceAssetId: string;
  notes: string;
};

export type ScriptPayload = {
  notes: string;
  scenes: Array<{
    title: string;
    dramaticPurpose: string;
    action: string;
    notes: string;
    shots: ScriptShot[];
  }>;
};

export type StoryboardPayload = {
  frames: Array<{
    sceneTitle: string;
    camera: string;
    durationMs: number;
    visualPrompt: string;
    referenceAssetId: string;
    notes: string;
    characterKey: string;
    costume: string;
  }>;
};

export type ContinuityPayload = {
  facts: Array<{
    kind: string;
    subject: string;
    statement: string;
    sourceScope: string;
    sourceId: string;
    status: string;
  }>;
};

export function emptyBible(): BiblePayload {
  return {
    premise: "",
    subtitle: "",
    tone: "",
    universeRules: "",
    canonNotes: "",
    locations: "",
    mysteries: "",
    restrictions: "",
    references: "",
    characters: [],
    relationships: [],
  };
}

/** Oliver is a deprecated olive-tree key. Imported drafts store Cookie. */
export function canonicalCharacterKey(key: string): string {
  const normalized = key.trim().toLowerCase();
  return normalized === "oliver" ? "cookie" : normalized;
}

export function parseBible(value: unknown): BiblePayload {
  const row = asRecord(value);
  return {
    premise: text(row.premise),
    subtitle: text(row.subtitle, 200),
    tone: text(row.tone),
    universeRules: text(row.universeRules),
    canonNotes: text(row.canonNotes),
    locations: text(row.locations),
    mysteries: text(row.mysteries),
    restrictions: text(row.restrictions),
    references: text(row.references),
    characters: dedupeBibleCharacters(asList(row.characters, 40).map((item) => {
      const character = asRecord(item);
      return {
        key: canonicalCharacterKey(text(character.key, 60)),
        bio: text(character.bio),
        appearance: text(character.appearance),
        voice: text(character.voice),
        gender: text(character.gender, 40),
        inspiration: text(character.inspiration, 200),
        notes: text(character.notes),
      };
    })),
    relationships: asList(row.relationships, 80).map((item) => {
      const relationship = asRecord(item);
      return {
        fromKey: canonicalCharacterKey(text(relationship.fromKey, 60)),
        toKey: canonicalCharacterKey(text(relationship.toKey, 60)),
        kind: text(relationship.kind, 80),
        notes: text(relationship.notes, 1000),
      };
    }),
  };
}

function dedupeBibleCharacters(characters: BiblePayload["characters"]): BiblePayload["characters"] {
  const byKey = new Map<string, BiblePayload["characters"][number]>();
  for (const character of characters) {
    const existing = byKey.get(character.key);
    if (!existing) {
      byKey.set(character.key, character);
      continue;
    }
    byKey.set(character.key, {
      key: character.key,
      bio: existing.bio || character.bio,
      appearance: existing.appearance || character.appearance,
      voice: existing.voice || character.voice,
      gender: existing.gender || character.gender,
      inspiration: existing.inspiration || character.inspiration,
      notes: existing.notes || character.notes,
    });
  }
  return [...byKey.values()];
}

export function parseSeasonPlan(value: unknown): SeasonPlanPayload {
  const row = asRecord(value);
  const arcStatus = row.arcStatus === "canonical" ? "canonical" : "planned";
  return {
    arcStatus,
    storyDirection: text(row.storyDirection),
    characterTransformations: text(row.characterTransformations),
    timeline: text(row.timeline),
    unresolvedQuestions: text(row.unresolvedQuestions),
    futureIdeas: text(row.futureIdeas),
    notes: text(row.notes),
    episodeSummaries: asList(row.episodeSummaries, 60).map((item) => {
      const summary = asRecord(item);
      return { number: intOr(summary.number, 0), summary: text(summary.summary, 1000) };
    }),
  };
}

export function parseFutureIdeas(value: unknown): FutureIdeasPayload {
  const row = asRecord(value);
  return {
    ideas: asList(row.ideas, 40).map((item) => {
      const idea = asRecord(item);
      return {
        seasonNumber: intOr(idea.seasonNumber, 0),
        direction: text(idea.direction, 500),
        status: "draft" as const,
      };
    }),
  };
}

export function parseScript(value: unknown): ScriptPayload {
  const row = asRecord(value);
  return {
    notes: text(row.notes),
    scenes: asList(row.scenes, 24).map((item) => {
      const scene = asRecord(item);
      return {
        title: text(scene.title, 80),
        dramaticPurpose: text(scene.dramaticPurpose, 500),
        action: text(scene.action, 2000),
        notes: text(scene.notes, 1000),
        shots: asList(scene.shots, 12).map((shotItem) => {
          const shot = asRecord(shotItem);
          return {
            camera: text(shot.camera, 20) || "medium",
            durationMs: intOr(shot.durationMs, 4000),
            emotion: text(shot.emotion, 80),
            speaker: canonicalCharacterKey(text(shot.speaker, 60)),
            dialogueVi: text(shot.dialogueVi, 500),
            subtitleEn: text(shot.subtitleEn, 500),
            cueStartMs: intOr(shot.cueStartMs, 0),
            cueEndMs: intOr(shot.cueEndMs, 0),
            visualPrompt: text(shot.visualPrompt, 1000),
            referenceAssetId: text(shot.referenceAssetId, 80),
            notes: text(shot.notes, 500),
          };
        }),
      };
    }),
  };
}

export function parseStoryboard(value: unknown): StoryboardPayload {
  const row = asRecord(value);
  return {
    frames: asList(row.frames, 48).map((item) => {
      const frame = asRecord(item);
      return {
        sceneTitle: text(frame.sceneTitle, 80),
        camera: text(frame.camera, 20) || "medium",
        durationMs: intOr(frame.durationMs, 4000),
        visualPrompt: text(frame.visualPrompt, 1000),
        referenceAssetId: text(frame.referenceAssetId, 80),
        notes: text(frame.notes, 500),
        characterKey: canonicalCharacterKey(text(frame.characterKey, 60)),
        costume: text(frame.costume, 40),
      };
    }),
  };
}

export function parseContinuity(value: unknown): ContinuityPayload {
  const row = asRecord(value);
  return {
    facts: asList(row.facts, 200).map((item) => {
      const fact = asRecord(item);
      return {
        kind: text(fact.kind, 40) || "event",
        subject: text(fact.subject, 80),
        statement: text(fact.statement, 1000),
        sourceScope: text(fact.sourceScope, 40),
        sourceId: text(fact.sourceId, 80),
        status: text(fact.status, 40) || "open",
      };
    }),
  };
}

export function parseScopePayload(scope: CreativeScope, value: unknown) {
  if (scope === "bible") return parseBible(value);
  if (scope === "season_plan") return parseSeasonPlan(value);
  if (scope === "future_ideas") return parseFutureIdeas(value);
  if (scope === "episode_script") return parseScript(value);
  if (scope === "storyboard") return parseStoryboard(value);
  return parseContinuity(value);
}

export function renderScriptBody(script: ScriptPayload): string {
  const lines = [script.notes].filter(Boolean);
  script.scenes.forEach((scene, sceneIndex) => {
    lines.push(`Scene ${sceneIndex + 1} — ${scene.title}`);
    if (scene.dramaticPurpose) lines.push(scene.dramaticPurpose);
    if (scene.action) lines.push(scene.action);
    scene.shots.forEach((shot, shotIndex) => {
      lines.push(`Shot ${shotIndex + 1} · ${shot.camera} · ${shot.durationMs} ms · ${shot.emotion}`);
      if (shot.speaker || shot.dialogueVi) lines.push(`${shot.speaker || "speaker"}: ${shot.dialogueVi}`);
      if (shot.subtitleEn) lines.push(`EN: ${shot.subtitleEn}`);
      if (shot.visualPrompt) lines.push(shot.visualPrompt);
    });
  });
  return lines.join("\n").slice(0, 20000) || "Draft";
}

async function assertReferenceAssets(seriesId: string, ids: string[]) {
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
  if (!unique.length) return;
  const assets = await prisma.animAsset.findMany({
    where: { id: { in: unique }, seriesId, visibility: "private" },
    select: { id: true },
  });
  if (assets.length !== unique.length) throw new AnimationStudioError("missing_asset");
}

async function assertTarget(seriesId: string, scope: CreativeScope, targetId: string) {
  if (scope === "bible" || scope === "future_ideas" || scope === "continuity") {
    if (targetId !== seriesId) throw new AnimationStudioError("invalid_creative_target");
    const series = await prisma.animSeries.findUnique({ where: { id: seriesId } });
    if (!series) throw new AnimationStudioError("not_found");
    return series;
  }
  if (scope === "season_plan") {
    const season = await prisma.animSeason.findUnique({ where: { id: targetId } });
    if (!season || season.seriesId !== seriesId) throw new AnimationStudioError("not_found");
    return season;
  }
  const episode = await prisma.animEpisode.findUnique({
    where: { id: targetId },
    include: { season: true },
  });
  if (!episode || episode.season.seriesId !== seriesId) throw new AnimationStudioError("not_found");
  return episode;
}

export async function listCreativeRevisions(seriesId: string, scope: CreativeScope, targetId: string) {
  await requireAnimationStudioEnabled();
  return prisma.animCreativeRevision.findMany({
    where: { seriesId, scope, targetId },
    orderBy: { version: "desc" },
  });
}

export async function latestCreativeRevision(seriesId: string, scope: CreativeScope, targetId: string) {
  await requireAnimationStudioEnabled();
  const approved = await prisma.animCreativeRevision.findFirst({
    where: { seriesId, scope, targetId, status: "approved" },
    orderBy: { version: "desc" },
  });
  const latest = await prisma.animCreativeRevision.findFirst({
    where: { seriesId, scope, targetId },
    orderBy: { version: "desc" },
  });
  return { approved, latest };
}

export async function saveCreativeRevision(input: {
  seriesId: string;
  scope: CreativeScope;
  targetId: string;
  payload: unknown;
  staffId: string;
  summary?: string;
  source?: string;
  importId?: string;
}) {
  await requireAnimationStudioEnabled();
  if (!CREATIVE_SCOPES.includes(input.scope)) throw new AnimationStudioError("invalid_creative");
  await assertTarget(input.seriesId, input.scope, input.targetId);
  const payload = parseScopePayload(input.scope, input.payload);
  if (input.scope === "episode_script") {
    const script = payload as ScriptPayload;
    await assertReferenceAssets(
      input.seriesId,
      script.scenes.flatMap((scene) => scene.shots.map((shot) => shot.referenceAssetId)),
    );
  }
  if (input.scope === "storyboard") {
    const board = payload as StoryboardPayload;
    await assertReferenceAssets(input.seriesId, board.frames.map((frame) => frame.referenceAssetId));
  }
  const encoded = JSON.stringify(payload);
  if (encoded.length > 80000) throw new AnimationStudioError("invalid_creative");

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const created = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "AnimSeries" WHERE "id" = ${input.seriesId} FOR UPDATE`;
        const latest = await tx.animCreativeRevision.findFirst({
          where: { scope: input.scope, targetId: input.targetId },
          orderBy: { version: "desc" },
        });
        return tx.animCreativeRevision.create({
          data: {
            seriesId: input.seriesId,
            scope: input.scope,
            targetId: input.targetId,
            version: (latest?.version || 0) + 1,
            status: "draft",
            canonState: "draft",
            payload: encoded,
            summary: (input.summary || "").slice(0, 500),
            source: input.source || "edit",
            importId: input.importId || null,
            createdByStaffId: input.staffId,
          },
        });
      });
      if (input.scope === "episode_script") {
        const body = renderScriptBody(payload as ScriptPayload);
        await saveScriptVersion({
          episodeId: input.targetId,
          body,
          notes: `Creative script draft ${created.version}`,
          staffId: input.staffId,
        });
      }
      return created;
    } catch (error) {
      const conflict =
        typeof error === "object" && error && "code" in error && (error as { code?: string }).code === "P2002";
      if (!conflict || attempt === 4) throw error;
    }
  }
  throw new AnimationStudioError("creative_version_conflict");
}

export async function approveCreativeRevision(input: { revisionId: string; staffId: string }) {
  await requireAnimationStudioEnabled();
  return prisma.$transaction(async (tx) => {
    const revision = await tx.animCreativeRevision.findUnique({ where: { id: input.revisionId } });
    if (!revision) throw new AnimationStudioError("not_found");
    await tx.$queryRaw`SELECT "id" FROM "AnimSeries" WHERE "id" = ${revision.seriesId} FOR UPDATE`;
    await tx.animCreativeRevision.updateMany({
      where: {
        scope: revision.scope,
        targetId: revision.targetId,
        status: "approved",
        id: { not: revision.id },
      },
      data: { status: "superseded" },
    });
    return tx.animCreativeRevision.update({
      where: { id: revision.id },
      data: {
        status: "approved",
        canonState: "canon",
        approvedByStaffId: input.staffId,
        approvedAt: new Date(),
      },
    });
  }).then(async (approved) => {
    if (approved.scope === "episode_script") {
      const script = await prisma.animScriptVersion.findFirst({
        where: { episodeId: approved.targetId, notes: `Creative script draft ${approved.version}` },
        orderBy: { version: "desc" },
      });
      if (script && script.status !== "approved") {
        await approveScriptVersion({ scriptId: script.id, staffId: input.staffId });
      }
    }
    return approved;
  });
}

export async function revertCreativeRevision(input: {
  revisionId: string;
  staffId: string;
}) {
  await requireAnimationStudioEnabled();
  const revision = await prisma.animCreativeRevision.findUnique({ where: { id: input.revisionId } });
  if (!revision) throw new AnimationStudioError("not_found");
  return saveCreativeRevision({
    seriesId: revision.seriesId,
    scope: revision.scope as CreativeScope,
    targetId: revision.targetId,
    payload: JSON.parse(revision.payload),
    staffId: input.staffId,
    summary: `Reverted from version ${revision.version}`,
    source: "revert",
  });
}

export function compareCreativePayloads(left: string, right: string): string[] {
  const a = JSON.parse(left) as Record<string, unknown>;
  const b = JSON.parse(right) as Record<string, unknown>;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].filter((key) => JSON.stringify(a[key]) !== JSON.stringify(b[key]));
}

export function inspectContinuity(input: {
  characterKeys: string[];
  consistency: Array<{ key: string; consistencyNotes: string }>;
  bible: BiblePayload | null;
  scripts: Array<{ episodeId: string; episodeNumber: number; script: ScriptPayload }>;
  facts: ContinuityPayload["facts"];
  cookiePresent: boolean;
  oliverPresent: boolean;
}): ContinuityFinding[] {
  const keys = new Set(input.characterKeys);
  const findings: ContinuityFinding[] = [];
  if (input.bible) {
    for (const relationship of input.bible.relationships) {
      if (!keys.has(relationship.fromKey) || !keys.has(relationship.toKey)) {
        findings.push({
          code: "unknown_character",
          scope: "bible",
          targetId: `${relationship.fromKey}:${relationship.toKey}`,
          detail: `${relationship.fromKey} → ${relationship.toKey}`,
        });
      }
    }
    for (const character of input.bible.characters) {
      if (character.key && !keys.has(character.key)) {
        findings.push({
          code: "unknown_character",
          scope: "bible",
          targetId: character.key,
          detail: character.key,
        });
      }
      const roster = input.consistency.find((row) => row.key === character.key);
      if (
        roster?.consistencyNotes &&
        character.appearance &&
        !character.appearance.toLowerCase().includes(roster.consistencyNotes.toLowerCase()) &&
        !roster.consistencyNotes.toLowerCase().includes(character.appearance.toLowerCase())
      ) {
        findings.push({
          code: "appearance_review",
          scope: "bible",
          targetId: character.key,
          detail: character.key,
        });
      }
    }
    const bibleText = JSON.stringify(input.bible);
    if (/\boliver\b/i.test(bibleText) || input.oliverPresent) {
      findings.push({
        code: "cookie_name_review",
        scope: "bible",
        targetId: "cookie",
        detail: "Oliver",
      });
    }
  }

  const ordered = [...input.scripts].sort((a, b) => a.episodeNumber - b.episodeNumber);
  for (const entry of ordered) {
    for (const scene of entry.script.scenes) {
      const action = `${scene.action} ${scene.notes}`.toLowerCase();
      if (action.includes("customer") && action.includes("speak")) {
        findings.push({
          code: "location_rule",
          scope: "episode_script",
          targetId: entry.episodeId,
          detail: scene.title,
        });
      }
      for (const shot of scene.shots) {
        if (shot.speaker === "oliver" || /\boliver\b/i.test(shot.dialogueVi) || /\boliver\b/i.test(shot.notes)) {
          findings.push({
            code: "cookie_name_review",
            scope: "episode_script",
            targetId: entry.episodeId,
            detail: "Oliver",
          });
        }
        if (shot.speaker && shot.speaker !== "oliver" && !keys.has(shot.speaker)) {
          findings.push({
            code: "unknown_character",
            scope: "episode_script",
            targetId: entry.episodeId,
            detail: shot.speaker,
          });
        }
        if (shot.dialogueVi && shot.cueEndMs <= shot.cueStartMs) {
          findings.push({
            code: "cue_timing",
            scope: "episode_script",
            targetId: entry.episodeId,
            detail: shot.dialogueVi.slice(0, 80),
          });
        }
        if (shot.dialogueVi && !shot.subtitleEn) {
          findings.push({
            code: "missing_subtitle",
            scope: "episode_script",
            targetId: entry.episodeId,
            detail: shot.dialogueVi.slice(0, 80),
          });
        }
      }
    }
  }

  for (const fact of input.facts) {
    if (fact.kind !== "secret" || fact.status !== "unrevealed" || !fact.statement) continue;
    const needle = fact.statement.toLowerCase();
    for (const entry of ordered) {
      const haystack = renderScriptBody(entry.script).toLowerCase();
      if (haystack.includes(needle)) {
        findings.push({
          code: "secret_revealed_early",
          scope: "continuity",
          targetId: fact.sourceId || entry.episodeId,
          detail: fact.statement.slice(0, 80),
        });
      }
    }
  }
  return findings;
}

export async function reviewSeriesContinuity(seriesId: string) {
  await requireAnimationStudioEnabled();
  const series = await prisma.animSeries.findUnique({
    where: { id: seriesId },
    include: {
      characters: true,
      seasons: { include: { episodes: true } },
    },
  });
  if (!series) throw new AnimationStudioError("not_found");
  const bibleRow = await prisma.animCreativeRevision.findFirst({
    where: { seriesId, scope: "bible", targetId: seriesId },
    orderBy: [{ status: "asc" }, { version: "desc" }],
  });
  const approvedBible = await prisma.animCreativeRevision.findFirst({
    where: { seriesId, scope: "bible", targetId: seriesId, status: "approved" },
  });
  const bibleSource = approvedBible || bibleRow;
  const continuity = await prisma.animCreativeRevision.findFirst({
    where: { seriesId, scope: "continuity", targetId: seriesId },
    orderBy: { version: "desc" },
  });
  const scripts: Array<{ episodeId: string; episodeNumber: number; script: ScriptPayload }> = [];
  for (const season of series.seasons) {
    for (const episode of season.episodes) {
      const revision = await prisma.animCreativeRevision.findFirst({
        where: { seriesId, scope: "episode_script", targetId: episode.id },
        orderBy: { version: "desc" },
      });
      if (!revision) continue;
      scripts.push({
        episodeId: episode.id,
        episodeNumber: season.number * 100 + episode.number,
        script: parseScript(JSON.parse(revision.payload)),
      });
    }
  }
  const findings = inspectContinuity({
    characterKeys: series.characters.map((character) => character.key),
    consistency: series.characters.map((character) => ({
      key: character.key,
      consistencyNotes: character.consistencyNotes || character.roleNote,
    })),
    bible: bibleSource ? parseBible(JSON.parse(bibleSource.payload)) : null,
    scripts,
    facts: continuity ? parseContinuity(JSON.parse(continuity.payload)).facts : [],
    cookiePresent: series.characters.some((character) => character.key === "cookie"),
    oliverPresent: series.characters.some((character) => character.key === "oliver"),
  });
  return {
    findings,
    bibleVersion: bibleSource?.version ?? 0,
    bibleStatus: bibleSource?.status ?? "draft",
    proposalOnly: true,
  };
}

/** Offline proposal. It reports findings and does not change canon. */
export async function proposeContinuityReview(seriesId: string) {
  const review = await reviewSeriesContinuity(seriesId);
  return { ...review, changedCanon: false };
}

export type CreativePackage = {
  schemaVersion: 1;
  seriesSlug: string;
  bible?: unknown;
  seasons?: Array<{ number: number; plan: unknown }>;
  futureIdeas?: unknown;
  episodes?: Array<{ seasonNumber: number; episodeNumber: number; script?: unknown; storyboard?: unknown }>;
  continuity?: unknown;
  episodeTitles?: unknown;
  characterNames?: unknown;
};

export function parseCreativePackage(raw: string): CreativePackage {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new AnimationStudioError("invalid_creative_package");
  }
  const row = asRecord(parsed);
  if (row.schemaVersion !== 1) throw new AnimationStudioError("invalid_creative_package");
  const seriesSlug = text(row.seriesSlug, 80).toLowerCase();
  if (!seriesSlug) throw new AnimationStudioError("invalid_creative_package");
  return {
    schemaVersion: 1,
    seriesSlug,
    bible: row.bible,
    seasons: row.seasons == null ? undefined : asList(row.seasons, 40).map((item) => {
      const season = asRecord(item);
      return { number: intOr(season.number, 0), plan: season.plan };
    }),
    futureIdeas: row.futureIdeas,
    episodes: row.episodes == null ? undefined : asList(row.episodes, 200).map((item) => {
      const episode = asRecord(item);
      return {
        seasonNumber: intOr(episode.seasonNumber, 0),
        episodeNumber: intOr(episode.episodeNumber, 0),
        script: episode.script,
        storyboard: episode.storyboard,
      };
    }),
    continuity: row.continuity,
    episodeTitles: row.episodeTitles,
    characterNames: row.characterNames,
  };
}

export function creativePackageHash(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

async function targetState(seriesId: string, scope: CreativeScope, targetId: string) {
  const approved = await prisma.animCreativeRevision.findFirst({
    where: { seriesId, scope, targetId, status: "approved" },
  });
  const latest = await prisma.animCreativeRevision.findFirst({
    where: { seriesId, scope, targetId },
    orderBy: { version: "desc" },
  });
  return { approved, latest };
}

export async function previewCreativeImport(seriesId: string, raw: string) {
  await requireAnimationStudioEnabled();
  const series = await prisma.animSeries.findUnique({
    where: { id: seriesId },
    include: {
      characters: true,
      seasons: { include: { episodes: true } },
      assets: true,
    },
  });
  if (!series) throw new AnimationStudioError("not_found");
  const normalized = normalizeCreativeImportText(raw, series.slug);
  const pack = parseCreativePackage(normalized.raw);
  const conflicts: CreativeConflict[] = [...normalized.notes];
  if (normalized.handoff) {
    for (const character of series.characters) {
      const incoming = pack.characterNames && Array.isArray(pack.characterNames)
        ? (pack.characterNames as Array<{ key?: string; name?: string }>).find((row) => row.key === character.key)
        : undefined;
      if (incoming?.name && incoming.name !== character.nameEn) {
        conflicts.push({
          code: "name_differs",
          detail: `${character.key} stays ${character.nameEn}. The handoff name is not applied.`,
        });
      }
      if (character.key === "oliver") {
        conflicts.push({
          code: "cookie_oliver_review",
          detail: "An Oliver character row still exists. Reconcile it to Cookie with owner confirmation.",
        });
      }
    }
  }
  if (pack.seriesSlug !== series.slug) {
    conflicts.push({ code: "series_mismatch", detail: pack.seriesSlug });
  }
  if (pack.episodeTitles) {
    conflicts.push({ code: "titles_preserved", detail: "Episode titles stay unchanged." });
  }
  if (pack.characterNames) {
    conflicts.push({ code: "names_preserved", detail: "Character names stay unchanged." });
  }
  if (/\boliver\b/i.test(JSON.stringify(pack))) {
    conflicts.push({
      code: "oliver_mapped_to_cookie",
      detail: "Oliver is deprecated. Imported drafts store the olive tree as Cookie. Existing character rows stay unchanged.",
    });
  }
  if (series.characters.some((row) => row.key === "oliver")) {
    conflicts.push({
      code: "cookie_oliver_review",
      detail: "An Oliver character row still exists. Reconcile it to Cookie with owner confirmation. Import does not rename characters.",
    });
  }

  const planned: Array<{ scope: CreativeScope; targetId: string; payload: unknown }> = [];
  if (pack.bible != null) {
    const bible = parseBible(pack.bible);
    planned.push({ scope: "bible", targetId: series.id, payload: bible });
    const state = await targetState(series.id, "bible", series.id);
    if (state.approved) conflicts.push({ code: "approved_exists", scope: "bible", targetId: series.id, detail: "Approved bible stays approved." });
    else if (state.latest) conflicts.push({ code: "draft_exists", scope: "bible", targetId: series.id, detail: "Existing draft stays readable." });
  }
  for (const seasonPack of pack.seasons || []) {
    const season = series.seasons.find((row) => row.number === seasonPack.number);
    if (!season) {
      conflicts.push({ code: "missing_season", detail: String(seasonPack.number) });
      continue;
    }
    planned.push({ scope: "season_plan", targetId: season.id, payload: parseSeasonPlan(seasonPack.plan) });
    const state = await targetState(series.id, "season_plan", season.id);
    if (state.approved) conflicts.push({ code: "approved_exists", scope: "season_plan", targetId: season.id, detail: "Approved season plan stays approved." });
    else if (state.latest) conflicts.push({ code: "draft_exists", scope: "season_plan", targetId: season.id, detail: "Existing season draft stays readable." });
  }
  if (pack.futureIdeas != null) {
    planned.push({ scope: "future_ideas", targetId: series.id, payload: parseFutureIdeas(pack.futureIdeas) });
  }
  if (pack.continuity != null) {
    planned.push({ scope: "continuity", targetId: series.id, payload: parseContinuity(pack.continuity) });
  }
  for (const episodePack of pack.episodes || []) {
    const season = series.seasons.find((row) => row.number === episodePack.seasonNumber);
    const episode = season?.episodes.find((row) => row.number === episodePack.episodeNumber);
    if (!episode) {
      conflicts.push({
        code: "missing_episode",
        detail: `${episodePack.seasonNumber}:${episodePack.episodeNumber}`,
      });
      continue;
    }
    if (episodePack.script != null) {
      const script = parseScript(episodePack.script);
      planned.push({ scope: "episode_script", targetId: episode.id, payload: script });
      const state = await targetState(series.id, "episode_script", episode.id);
      if (state.approved) conflicts.push({ code: "approved_exists", scope: "episode_script", targetId: episode.id, detail: "Approved script stays approved." });
      for (const scene of script.scenes) {
        for (const shot of scene.shots) {
          if (!shot.referenceAssetId) continue;
          const asset = series.assets.find((row) => row.id === shot.referenceAssetId);
          if (!asset || asset.visibility !== "private") {
            conflicts.push({ code: "missing_asset", detail: shot.referenceAssetId });
          }
        }
      }
    }
    if (episodePack.storyboard != null) {
      const board = parseStoryboard(episodePack.storyboard);
      planned.push({ scope: "storyboard", targetId: episode.id, payload: board });
      for (const frame of board.frames) {
        if (!frame.referenceAssetId) continue;
        const asset = series.assets.find((row) => row.id === frame.referenceAssetId);
        if (!asset || asset.visibility !== "private") {
          conflicts.push({ code: "missing_asset", detail: frame.referenceAssetId });
        }
      }
    }
  }

  const packageHash = creativePackageHash(raw);
  const existing = await prisma.animCreativeImport.findUnique({
    where: { seriesId_packageHash: { seriesId, packageHash } },
  });
  return {
    packageHash,
    conflicts,
    plannedCount: planned.length,
    alreadyApplied: existing?.status === "applied",
    previousImportId: existing?.id ?? null,
    previousStatus: existing?.status ?? null,
    planned,
  };
}

export const CREATIVE_IMPORT_CONFIRMATION = "APPLY_CREATIVE_IMPORT";

export async function applyCreativeImport(input: {
  seriesId: string;
  raw: string;
  confirmation: string;
  staffId: string;
}) {
  await requireAnimationStudioEnabled();
  if (input.confirmation !== CREATIVE_IMPORT_CONFIRMATION) {
    throw new AnimationStudioError("import_unconfirmed");
  }
  const preview = await previewCreativeImport(input.seriesId, input.raw);
  if (preview.conflicts.some((item) => item.code === "series_mismatch" || item.code === "missing_asset")) {
    throw new AnimationStudioError("import_conflict");
  }
  if (preview.alreadyApplied) {
    return prisma.animCreativeImport.findUniqueOrThrow({
      where: { seriesId_packageHash: { seriesId: input.seriesId, packageHash: preview.packageHash } },
    });
  }
  const blocking = preview.conflicts.filter((item) => item.code === "missing_episode" || item.code === "missing_season");
  if (blocking.length) throw new AnimationStudioError("import_conflict");

  const report = JSON.stringify({ conflicts: preview.conflicts, plannedCount: preview.plannedCount });
  const created = preview.previousStatus === "rolled_back" && preview.previousImportId
    ? await prisma.animCreativeImport.update({
        where: { id: preview.previousImportId },
        data: { status: "applied", report, createdByStaffId: input.staffId },
      })
    : await prisma.animCreativeImport.create({
        data: {
          seriesId: input.seriesId,
          packageHash: preview.packageHash,
          status: "applied",
          report,
          createdByStaffId: input.staffId,
        },
      });
  try {
    for (const item of preview.planned) {
      await saveCreativeRevision({
        seriesId: input.seriesId,
        scope: item.scope,
        targetId: item.targetId,
        payload: item.payload,
        staffId: input.staffId,
        summary: "Imported draft",
        source: "import",
        importId: created.id,
      });
    }
    return created;
  } catch (error) {
    await prisma.animCreativeRevision.updateMany({
      where: { importId: created.id, status: "draft" },
      data: { status: "superseded" },
    });
    await prisma.animCreativeImport.update({
      where: { id: created.id },
      data: { status: "rolled_back" },
    });
    throw error;
  }
}

export async function rollbackCreativeImport(input: { importId: string; staffId: string }) {
  await requireAnimationStudioEnabled();
  const record = await prisma.animCreativeImport.findUnique({ where: { id: input.importId } });
  if (!record) throw new AnimationStudioError("not_found");
  const approved = await prisma.animCreativeRevision.findFirst({
    where: { importId: record.id, status: "approved" },
  });
  if (approved) throw new AnimationStudioError("import_approved");
  await prisma.animCreativeRevision.updateMany({
    where: { importId: record.id, status: "draft" },
    data: { status: "superseded" },
  });
  return prisma.animCreativeImport.update({
    where: { id: record.id },
    data: { status: "rolled_back", createdByStaffId: input.staffId },
  });
}

export async function exportCreativePackage(seriesId: string) {
  await requireAnimationStudioEnabled();
  const series = await prisma.animSeries.findUnique({
    where: { id: seriesId },
    include: { seasons: { include: { episodes: true } } },
  });
  if (!series) throw new AnimationStudioError("not_found");
  async function latest(scope: CreativeScope, targetId: string) {
    const row = await prisma.animCreativeRevision.findFirst({
      where: { seriesId, scope, targetId, status: { not: "superseded" } },
      orderBy: { version: "desc" },
    });
    return row ? JSON.parse(row.payload) : undefined;
  }
  const seasons = [];
  for (const season of series.seasons) {
    const plan = await latest("season_plan", season.id);
    if (plan) seasons.push({ number: season.number, plan });
  }
  const episodes = [];
  for (const season of series.seasons) {
    for (const episode of season.episodes) {
      const script = await latest("episode_script", episode.id);
      const storyboard = await latest("storyboard", episode.id);
      if (script || storyboard) {
        episodes.push({ seasonNumber: season.number, episodeNumber: episode.number, script, storyboard });
      }
    }
  }
  return {
    schemaVersion: 1 as const,
    seriesSlug: series.slug,
    bible: await latest("bible", series.id),
    seasons,
    futureIdeas: await latest("future_ideas", series.id),
    episodes,
    continuity: await latest("continuity", series.id),
  };
}

export async function preparePilotWorkingDraft(input: { episodeId: string; staffId: string }) {
  await requireAnimationStudioEnabled();
  const episode = await prisma.animEpisode.findUnique({
    where: { id: input.episodeId },
    include: { season: { include: { series: true } } },
  });
  if (!episode) throw new AnimationStudioError("not_found");
  if (episode.season.series.slug !== "ivory" || episode.season.number !== 1 || episode.number !== 1) {
    throw new AnimationStudioError("pilot_outline_scope");
  }
  const existing = await prisma.animCreativeRevision.findFirst({
    where: { scope: "episode_script", targetId: episode.id },
  });
  if (existing) throw new AnimationStudioError("creative_exists");
  const titles = ["Shop closes", "Quiet time", "The envelope", "Denial", "The knock", "Cliffhanger"];
  return saveCreativeRevision({
    seriesId: episode.season.seriesId,
    scope: "episode_script",
    targetId: episode.id,
    staffId: input.staffId,
    source: "working_draft",
    summary: "S01E01 working draft. Dialogue and titles stay unapproved.",
    payload: {
      notes: "Working draft only. Not approved canon.",
      scenes: titles.map((title) => ({
        title,
        dramaticPurpose: "",
        action: "",
        notes: "",
        shots: [
          {
            camera: "medium",
            durationMs: 6000,
            emotion: "",
            speaker: "",
            dialogueVi: "",
            subtitleEn: "",
            cueStartMs: 0,
            cueEndMs: 0,
            visualPrompt: "",
            referenceAssetId: "",
            notes: "",
          },
        ],
      })),
    },
  });
}

export async function createTimelineDraftFromApprovedScript(input: { episodeId: string; staffId: string }) {
  await requireAnimationStudioEnabled();
  const approved = await prisma.animCreativeRevision.findFirst({
    where: { scope: "episode_script", targetId: input.episodeId, status: "approved" },
    orderBy: { version: "desc" },
  });
  if (!approved) throw new AnimationStudioError("script_approval_required");
  const script = parseScript(JSON.parse(approved.payload));
  const scenes = script.scenes.map((scene) => {
    const shots = scene.shots.map((shot) => {
      const camera = ["wide", "medium", "close", "insert"].includes(shot.camera) ? shot.camera : "medium";
      const durationMs = shot.durationMs;
      const dialogue = shot.dialogueVi
        ? [{
            language: "vi",
            startMs: Math.max(0, shot.cueStartMs),
            endMs: shot.cueEndMs > shot.cueStartMs ? shot.cueEndMs : Math.min(durationMs, Math.max(700, shot.cueStartMs + 700)),
            text: shot.dialogueVi.slice(0, 180),
          }]
        : [];
      const subtitles = shot.subtitleEn && dialogue.length
        ? [{
            language: "en",
            startMs: dialogue[0].startMs,
            endMs: dialogue[0].endMs,
            text: shot.subtitleEn,
          }]
        : [];
      return {
        durationMs,
        cameraFraming: camera,
        assetId: shot.referenceAssetId || null,
        transition: "cut",
        transitionMs: 0,
        dialogue,
        subtitles,
      };
    });
    return {
      title: scene.title || "Scene",
      durationMs: shots.reduce((sum, shot) => sum + shot.durationMs, 0),
      shots,
    };
  });
  const timeline: TimelineInput = {
    durationMs: scenes.reduce((sum, scene) => sum + scene.durationMs, 0),
    notes: `Draft timeline from approved creative script version ${approved.version}.`,
    scenes,
  };
  return saveTimelineRevision({ episodeId: input.episodeId, timeline, staffId: input.staffId });
}

export function bibleFromForm(form: FormData, characterKeys: string[]): BiblePayload {
  const relationships = [];
  for (let index = 0; index < 12; index += 1) {
    const fromKey = String(form.get(`relationshipFrom${index}`) || "").trim();
    const toKey = String(form.get(`relationshipTo${index}`) || "").trim();
    if (!fromKey && !toKey) continue;
    relationships.push({
      fromKey,
      toKey,
      kind: String(form.get(`relationshipKind${index}`) || ""),
      notes: String(form.get(`relationshipNotes${index}`) || ""),
    });
  }
  return parseBible({
    premise: String(form.get("premise") || ""),
    subtitle: String(form.get("subtitle") || ""),
    tone: String(form.get("tone") || ""),
    universeRules: String(form.get("universeRules") || ""),
    canonNotes: String(form.get("canonNotes") || ""),
    locations: String(form.get("locations") || ""),
    mysteries: String(form.get("mysteries") || ""),
    restrictions: String(form.get("restrictions") || ""),
    references: String(form.get("references") || ""),
    characters: characterKeys.map((key) => ({
      key,
      bio: String(form.get(`bio:${key}`) || ""),
      appearance: String(form.get(`appearance:${key}`) || ""),
      voice: String(form.get(`voice:${key}`) || ""),
      gender: String(form.get(`gender:${key}`) || ""),
      inspiration: String(form.get(`inspiration:${key}`) || ""),
      notes: String(form.get(`characterNotes:${key}`) || ""),
    })),
    relationships,
  });
}

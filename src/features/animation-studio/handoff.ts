import { AnimationStudioError } from "./errors";
import { canonicalCharacterKey, type CreativeConflict } from "./creative";

export const IVORY_HANDOFF_SCHEMA = "ivory-handoff-v2";

type HandoffCharacter = {
  key: string;
  name: string;
  gender: string;
  inspiration: string;
  species: string;
  voice: string;
  aliases: string[];
};

type HandoffAsset = {
  path: string;
  sha256: string;
  status: string;
  type: string;
};

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new AnimationStudioError("invalid_creative_package");
  }
  return value as Record<string, unknown>;
}

function text(value: unknown, max: number): string {
  if (value == null) return "";
  if (typeof value !== "string") throw new AnimationStudioError("invalid_creative_package");
  return value.replace(/\r\n/g, "\n").trim().slice(0, max);
}

function list(value: unknown, max: number): unknown[] {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > max) {
    throw new AnimationStudioError("invalid_creative_package");
  }
  return value;
}

export function isIvoryHandoff(value: unknown): boolean {
  return Boolean(value && typeof value === "object" && !Array.isArray(value) && (value as { schema?: unknown }).schema === IVORY_HANDOFF_SCHEMA);
}

export function readIvoryHandoff(value: unknown): {
  characters: HandoffCharacter[];
  assets: HandoffAsset[];
  relationshipStatus: string;
  voiceStatus: string;
  legacyStatus: string;
  status: string;
} {
  const row = asRecord(value);
  if (row.schema !== IVORY_HANDOFF_SCHEMA) throw new AnimationStudioError("invalid_creative_package");
  const characters = list(row.characters, 40).map((item) => {
    const character = asRecord(item);
    const aliases = list(character.aliases, 8).map((alias) => text(alias, 60)).filter(Boolean);
    const rawKey = text(character.id_hint, 60) || text(character.name, 60);
    return {
      key: canonicalCharacterKey(rawKey),
      name: text(character.name, 80),
      gender: text(character.gender, 40),
      inspiration: text(character.private_inspiration, 200),
      species: text(character.species, 80),
      voice: text(character.voice_direction, 500),
      aliases,
    };
  });
  const assets = list(row.assets, 80).map((item) => {
    const asset = asRecord(item);
    return {
      path: text(asset.path, 240),
      sha256: text(asset.sha256, 64).toLowerCase(),
      status: text(asset.status, 40) || "candidate",
      type: text(asset.type, 80),
    };
  });
  return {
    characters,
    assets,
    relationshipStatus: text(row.fictional_relationship_status, 40),
    voiceStatus: text(row.voice_status, 40),
    legacyStatus: text(row.legacy_status, 40),
    status: text(row.status, 40),
  };
}

/** Map the private handoff format onto the Creative Studio import schema. */
export function mapIvoryHandoff(value: unknown, seriesSlug = "ivory"): {
  packageJson: string;
  notes: CreativeConflict[];
} {
  const handoff = readIvoryHandoff(value);
  const notes: CreativeConflict[] = [
    {
      code: "handoff_mapped",
      detail: "Handoff v2 was mapped to Creative Studio schema 1. The original handoff is not a native import payload.",
    },
    {
      code: "names_preserved",
      detail: "Character names stay unchanged. The handoff does not rename existing rows.",
    },
    {
      code: "titles_preserved",
      detail: "Episode titles stay unchanged.",
    },
  ];
  if (handoff.characters.some((character) => character.aliases.some((alias) => alias.toLowerCase() === "oliver") || character.key === "cookie")) {
    notes.push({
      code: "oliver_mapped_to_cookie",
      detail: "Oliver is a deprecated alias. Imported drafts store the olive tree as Cookie.",
    });
  }
  const mochi = handoff.characters.find((character) => character.key === "mochi");
  if (mochi) {
    notes.push({
      code: "mochi_gender_review",
      detail: `Mochi gender in the handoff is ${mochi.gender || "unspecified"}. Existing character rows stay unchanged.`,
    });
    notes.push({
      code: "mochi_ninja_identity",
      detail: "Mochi keeps a secret ninja identity. The same character stays in both outfits.",
    });
  }
  if (handoff.relationshipStatus === "proposed") {
    notes.push({
      code: "relationships_proposed",
      detail: "Fictional relationships stay proposed. Import does not approve them or rewrite scripts.",
    });
  }
  if (handoff.voiceStatus === "direction_only") {
    notes.push({
      code: "voice_direction_only",
      detail: "Voice notes are directions only. No recorded voice asset is imported or approved.",
    });
  }
  if (handoff.legacyStatus) {
    notes.push({
      code: "legacy_history_only",
      detail: "Legacy v1 material stays historical draft and is not imported as current canon.",
    });
  }
  for (const asset of handoff.assets) {
    notes.push({
      code: asset.status === "approved" ? "candidate_status_ignored" : "candidate_unapproved",
      detail: `${asset.path} stays a candidate reference. Owner selection is required before approval.`,
    });
    if (asset.status === "approved") {
      notes.push({
        code: "candidate_approval_rejected",
        detail: "A handoff cannot mark a new visual candidate as approved.",
      });
    }
  }
  if (handoff.assets.length) {
    notes.push({
      code: "owner_visual_selection_required",
      detail: "Original references and new candidate boards need an owner choice. New images are not final.",
    });
  }
  notes.push({
    code: "scripts_not_in_handoff",
    detail: "The handoff has no episode scripts. Approved scripts stay unchanged.",
  });

  const mapped = {
    schemaVersion: 1 as const,
    seriesSlug,
    bible: {
      premise: "",
      subtitle: "",
      tone: "",
      universeRules: "",
      canonNotes: "Mapped from a private handoff. Relationships stay proposed until an owner confirms them.",
      locations: "",
      mysteries: "",
      restrictions: "Do not approve candidate boards from import.",
      references: handoff.assets.map((asset) => `${asset.path} ${asset.sha256} candidate`).join("\n"),
      characters: handoff.characters.map((character) => ({
        key: character.key,
        bio: character.species,
        appearance: character.species,
        voice: character.voice,
        gender: character.gender,
        inspiration: character.inspiration,
        notes: character.aliases.length ? `Deprecated aliases: ${character.aliases.join(", ")}` : "",
      })),
      relationships: [],
    },
    characterNames: handoff.characters.map((character) => ({ key: character.key, name: character.name })),
  };
  return { packageJson: JSON.stringify(mapped), notes };
}

export function normalizeCreativeImportText(raw: string, seriesSlug?: string): {
  raw: string;
  notes: CreativeConflict[];
  handoff: boolean;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { raw, notes: [], handoff: false };
  }
  if (!isIvoryHandoff(parsed)) return { raw, notes: [], handoff: false };
  const mapped = mapIvoryHandoff(parsed, seriesSlug || "ivory");
  return { raw: mapped.packageJson, notes: mapped.notes, handoff: true };
}

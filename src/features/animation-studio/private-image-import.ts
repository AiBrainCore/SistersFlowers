import { createHash } from "crypto";
import { lstat, readdir, readFile } from "fs/promises";
import path from "path";
import { prisma } from "@/lib/db";
import { storeUploadedAsset } from "./catalog";
import { canonicalCharacterKey } from "./creative";
import { AnimationStudioError } from "./errors";
import { requireSeriesAccess, requireSeriesCharacter, type StaffAccess } from "./series-access";
import { requireAnimationStudioEnabled } from "./settings";

export const PRIVATE_IMAGE_IMPORT_CONFIRM = "IMPORT_PRIVATE_IMAGES";
export const CAST_KEYS = ["ivory", "rosie", "mochi", "romeo", "cookie"] as const;

const PNG_MAGIC = "89504e470d0a1a0a";

export type PrivateImageSource = {
  relativePath: string;
  bytes: Buffer;
  expectedSha256?: string;
};

export type PrivateImageMapping = {
  relativePath: string;
  sha256: string;
  origin: "original" | "candidate";
  characterKey: string;
  view: "board" | "hero";
  sharedBoard: boolean;
};

function assertOutsideRepo(directory: string) {
  const resolved = path.resolve(directory);
  const repo = path.resolve(process.cwd());
  if (resolved === repo || resolved.startsWith(repo + path.sep)) {
    throw new AnimationStudioError("private_pack_must_stay_outside_repo");
  }
  return resolved;
}

function normalizeRelativePath(relativePath: string) {
  const normalized = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!normalized || normalized.includes("..") || path.isAbsolute(relativePath)) {
    throw new AnimationStudioError("invalid_storage_key");
  }
  return normalized;
}

function sha256Of(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

function assertPng(bytes: Buffer) {
  if (bytes.byteLength < 8 || bytes.subarray(0, 8).toString("hex") !== PNG_MAGIC) {
    throw new AnimationStudioError("unsupported_media");
  }
}

/** Map a private pack path onto one of the five characters, or leave a shared board unassigned. */
export function mapPrivateImagePath(relativePath: string, sha256: string): PrivateImageMapping {
  const normalized = normalizeRelativePath(relativePath);
  const parts = normalized.split("/").filter(Boolean);
  const file = parts[parts.length - 1] || "";
  const view = /design|board|sheet|turnaround|model/i.test(file) ? "board" : "hero";
  if (parts[0] === "legacy_v1") {
    const folder = canonicalCharacterKey(parts[1] || "");
    const characterKey = (CAST_KEYS as readonly string[]).includes(folder) ? folder : "";
    return {
      relativePath: normalized,
      sha256,
      origin: "original",
      characterKey,
      view,
      sharedBoard: !characterKey,
    };
  }
  const named = parts.map((part) => canonicalCharacterKey(part.replace(/\.[^.]+$/, "")));
  const matched = CAST_KEYS.filter((key) => named.includes(key) || file.toLowerCase().includes(key));
  if (parts[0] === "visual_candidates" || matched.length !== 1) {
    return {
      relativePath: normalized,
      sha256,
      origin: "candidate",
      characterKey: "",
      view: "board",
      sharedBoard: true,
    };
  }
  return {
    relativePath: normalized,
    sha256,
    origin: "candidate",
    characterKey: matched[0],
    view,
    sharedBoard: false,
  };
}

async function walkPrivatePngs(root: string, current = root): Promise<string[]> {
  const entries = await readdir(current, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(current, entry.name);
    const info = await lstat(full);
    if (info.isSymbolicLink()) throw new AnimationStudioError("invalid_storage_key");
    if (info.isDirectory()) files.push(...(await walkPrivatePngs(root, full)));
    else if (info.isFile() && entry.name.toLowerCase().endsWith(".png")) files.push(full);
  }
  return files;
}

async function readManifestHashes(root: string): Promise<Map<string, string>> {
  const manifestPath = path.join(root, "manifest.json");
  try {
    const info = await lstat(manifestPath);
    if (info.isSymbolicLink() || !info.isFile()) throw new AnimationStudioError("invalid_storage_key");
  } catch (error) {
    if (error instanceof AnimationStudioError) throw error;
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return new Map();
    throw error;
  }
  const parsed = JSON.parse(await readFile(manifestPath, "utf8")) as {
    assets?: Array<{ path?: string; sha256?: string }>;
  };
  const hashes = new Map<string, string>();
  for (const asset of parsed.assets || []) {
    if (!asset.path || !asset.sha256) continue;
    hashes.set(normalizeRelativePath(asset.path), asset.sha256.toLowerCase());
  }
  return hashes;
}

export async function readPrivateImageDirectory(directory: string): Promise<PrivateImageSource[]> {
  const root = assertOutsideRepo(directory);
  const expected = await readManifestHashes(root);
  const files = await walkPrivatePngs(root);
  const sources: PrivateImageSource[] = [];
  const seen = new Set<string>();
  for (const file of files) {
    const relativePath = normalizeRelativePath(path.relative(root, file));
    const bytes = await readFile(file);
    assertPng(bytes);
    const sha256 = sha256Of(bytes);
    const listed = expected.get(relativePath);
    if (listed && listed !== sha256) throw new AnimationStudioError("hash_mismatch");
    seen.add(relativePath);
    sources.push({ relativePath, bytes, expectedSha256: listed });
  }
  for (const listedPath of expected.keys()) {
    if (!seen.has(listedPath)) throw new AnimationStudioError("hash_mismatch");
  }
  if (!sources.length) throw new AnimationStudioError("not_found");
  return sources;
}

function packageHashOf(sources: Array<{ relativePath: string; sha256: string }>) {
  const lines = sources
    .map((item) => `${normalizeRelativePath(item.relativePath)}:${item.sha256}`)
    .sort();
  return createHash("sha256").update(lines.join("\n")).digest("hex");
}

async function requireCast(seriesId: string) {
  const characters = await prisma.animCharacter.findMany({ where: { seriesId } });
  const byKey = new Map(characters.map((character) => [character.key, character]));
  for (const key of CAST_KEYS) {
    if (!byKey.has(key)) throw new AnimationStudioError("unknown_character");
  }
  return byKey;
}

export async function importPrivateCharacterImages(input: {
  seriesId: string;
  sources: PrivateImageSource[];
  staffId: string;
  staff?: StaffAccess;
  confirm: string;
}) {
  await requireAnimationStudioEnabled();
  await requireSeriesAccess(input.seriesId, input.staff);
  if (input.confirm !== PRIVATE_IMAGE_IMPORT_CONFIRM) {
    throw new AnimationStudioError("import_confirmation_required");
  }
  if (!input.sources.length || input.sources.length > 40) throw new AnimationStudioError("invalid_asset_size");
  const cast = await requireCast(input.seriesId);
  const before = await prisma.animCharacter.findMany({
    where: { seriesId: input.seriesId },
    orderBy: { key: "asc" },
  });

  const prepared = input.sources.map((source) => {
    const relativePath = normalizeRelativePath(source.relativePath);
    assertPng(source.bytes);
    const sha256 = sha256Of(source.bytes);
    if (source.expectedSha256 && source.expectedSha256.toLowerCase() !== sha256) {
      throw new AnimationStudioError("hash_mismatch");
    }
    return { ...source, relativePath, sha256, mapping: mapPrivateImagePath(relativePath, sha256) };
  });
  const packageHash = packageHashOf(prepared);
  const existing = await prisma.animPrivateImageImport.findUnique({
    where: { seriesId_packageHash: { seriesId: input.seriesId, packageHash } },
    include: { items: true },
  });
  if (existing) return existing;

  const stored: Array<{
    relativePath: string;
    sha256: string;
    origin: string;
    characterKey: string;
    view: string;
    assetId: string;
    referenceId: string;
  }> = [];

  for (const item of prepared) {
    const character = item.mapping.characterKey ? cast.get(item.mapping.characterKey) : null;
    if (item.mapping.characterKey && !character) throw new AnimationStudioError("unknown_character");
    const reused = await prisma.animAsset.findFirst({
      where: { seriesId: input.seriesId, sha256: item.sha256, kind: "reference" },
    });
    const asset = reused || await storeUploadedAsset({
      seriesId: input.seriesId,
      characterId: character?.id,
      kind: "reference",
      mimeType: "image/png",
      bytes: item.bytes,
      source: "upload",
    });
    if (asset.approved) {
      // Imported files stay candidates even if an earlier upload was approved for another use.
    }
    const latest = await prisma.animCharacterReference.findFirst({
      where: {
        seriesId: input.seriesId,
        characterKey: item.mapping.characterKey,
        view: item.mapping.view,
      },
      orderBy: { version: "desc" },
    });
    const reference = await prisma.animCharacterReference.create({
      data: {
        seriesId: input.seriesId,
        characterId: character?.id || null,
        characterKey: item.mapping.characterKey,
        assetId: asset.id,
        origin: item.mapping.origin,
        view: item.mapping.view,
        version: (latest?.version || 0) + 1,
        status: "candidate",
        sha256: item.sha256,
        notes: item.mapping.sharedBoard ? "shared_board" : "",
        createdByStaffId: input.staffId,
      },
    });
    stored.push({
      relativePath: item.relativePath,
      sha256: item.sha256,
      origin: item.mapping.origin,
      characterKey: item.mapping.characterKey,
      view: item.mapping.view,
      assetId: asset.id,
      referenceId: reference.id,
    });
  }

  const created = await prisma.animPrivateImageImport.create({
    data: {
      seriesId: input.seriesId,
      packageHash,
      status: "imported",
      createdByStaffId: input.staffId,
      report: JSON.stringify({
        imported: stored.length,
        approved: 0,
        charactersUnchanged: true,
        originals: stored.filter((item) => item.origin === "original").length,
        candidates: stored.filter((item) => item.origin === "candidate").length,
      }),
      items: {
        create: stored.map((item) => ({
          seriesId: input.seriesId,
          assetId: item.assetId,
          referenceId: item.referenceId,
          relativePath: item.relativePath,
          sha256: item.sha256,
          origin: item.origin,
          characterKey: item.characterKey,
          view: item.view,
          status: "candidate",
        })),
      },
    },
    include: { items: true },
  });

  const after = await prisma.animCharacter.findMany({
    where: { seriesId: input.seriesId },
    orderBy: { key: "asc" },
  });
  if (JSON.stringify(before.map(characterHistory)) !== JSON.stringify(after.map(characterHistory))) {
    throw new AnimationStudioError("character_history_changed");
  }
  const approvedItems = created.items.filter((item) => item.status !== "candidate");
  if (approvedItems.length) throw new AnimationStudioError("candidate_not_approved");
  return created;
}

function characterHistory(character: {
  id: string;
  key: string;
  nameEn: string;
  nameVi: string;
  roleNote: string;
  consistencyNotes: string;
  updatedAt: Date;
}) {
  return {
    id: character.id,
    key: character.key,
    nameEn: character.nameEn,
    nameVi: character.nameVi,
    roleNote: character.roleNote,
    consistencyNotes: character.consistencyNotes,
    updatedAt: character.updatedAt.toISOString(),
  };
}

export async function importPrivateImageDirectory(input: {
  seriesId: string;
  directory: string;
  staffId: string;
  staff?: StaffAccess;
  confirm: string;
}) {
  const sources = await readPrivateImageDirectory(input.directory);
  return importPrivateCharacterImages({ ...input, sources });
}

export async function assignImportedImageCharacter(input: {
  itemId: string;
  characterKey: string;
  seriesId?: string;
  staff?: StaffAccess;
}) {
  await requireAnimationStudioEnabled();
  const item = await prisma.animPrivateImageItem.findUnique({ where: { id: input.itemId } });
  if (!item || item.status !== "candidate") throw new AnimationStudioError("not_found");
  if (input.seriesId && input.seriesId !== item.seriesId) throw new AnimationStudioError("not_found");
  await requireSeriesAccess(item.seriesId, input.staff);
  const characterKey = canonicalCharacterKey(input.characterKey);
  const character = await requireSeriesCharacter(item.seriesId, characterKey);
  if (!(CAST_KEYS as readonly string[]).includes(characterKey)) {
    throw new AnimationStudioError("unknown_character");
  }
  await prisma.animPrivateImageItem.update({
    where: { id: item.id },
    data: { characterKey },
  });
  if (item.referenceId) {
    const reference = await prisma.animCharacterReference.findUnique({ where: { id: item.referenceId } });
    if (!reference || reference.seriesId !== item.seriesId || reference.status !== "candidate") {
      throw new AnimationStudioError("not_found");
    }
    await prisma.animCharacterReference.update({
      where: { id: reference.id },
      data: { characterKey, characterId: character.id },
    });
  }
  return prisma.animPrivateImageItem.findUniqueOrThrow({ where: { id: item.id } });
}

export async function syncImportedImageStatus(referenceId: string, status: string) {
  await prisma.animPrivateImageItem.updateMany({
    where: { referenceId },
    data: { status },
  });
}

export async function listPrivateImageReview(seriesId: string, staff?: StaffAccess) {
  await requireAnimationStudioEnabled();
  await requireSeriesAccess(seriesId, staff);
  const imports = await prisma.animPrivateImageImport.findMany({
    where: { seriesId },
    orderBy: { createdAt: "desc" },
    include: { items: { orderBy: { relativePath: "asc" } } },
    take: 8,
  });
  const references = await prisma.animCharacterReference.findMany({
    where: { id: { in: imports.flatMap((row) => row.items.map((item) => item.referenceId).filter(Boolean)) } },
  });
  const statusById = new Map(references.map((reference) => [reference.id, reference]));
  return imports.map((row) => ({
    ...row,
    items: row.items.map((item) => {
      const reference = statusById.get(item.referenceId);
      return {
        ...item,
        characterKey: reference?.characterKey ?? item.characterKey,
        status: reference?.status ?? item.status,
      };
    }),
  }));
}

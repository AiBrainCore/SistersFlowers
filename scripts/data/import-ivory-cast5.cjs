const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFileSync } = require("child_process");
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CAST = ["ivory", "mochi", "rosie", "romeo", "cookie"];
const TRAITS = {"ivory": "Leader, elegant, sarcastic. Green cactus, straw hat with pink flower, pink scarf, brown florist apron, pale earring, terracotta pot. Relative scale 1.00. Albert lock sheet 03.", "mochi": "Curious, playful, secret ninja. Cream cat; daily orange bow; ninja black with red ribbons. Relative scale 0.72. Albert lock sheet 03.", "rosie": "Emotional, romantic, theatrical. Rose bloom head, green stem and leaves, pink ribbon. Relative scale 0.92. Albert lock sheet 03.", "romeo": "Optimistic, romantic. Red heart body, white gloves, red bow, black limbs, red shoes. Relative scale 0.88. Albert lock sheet 03.", "cookie": "Analyst, philosopher, strategist. Olive tree, glasses, green vest, cream shirt, bow tie, pocket watch, teacup. Relative scale 0.98. Albert lock sheet 03."};

function storageRoot() {
  return (process.env.ANIMATION_STUDIO_STORAGE_DIR || "").trim() || path.join(process.cwd(), ".data", "animation-studio");
}

async function storePng({ seriesId, characterId, bytes, kind }) {
  if (bytes.byteLength < 8 || !bytes.subarray(0, 8).equals(PNG_MAGIC)) throw new Error("unsupported_media");
  const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
  const existing = await prisma.animAsset.findFirst({
    where: { seriesId, sha256, visibility: "private" },
    orderBy: { createdAt: "desc" },
  });
  if (existing) return existing;
  const id = crypto.randomUUID();
  const storageKey = "private/" + seriesId + "/" + id;
  const root = storageRoot();
  const full = path.resolve(root, storageKey);
  if (!full.startsWith(path.resolve(root) + path.sep)) throw new Error("invalid_storage_key");
  fs.mkdirSync(path.dirname(full), { recursive: true, mode: 0o700 });
  fs.writeFileSync(full, bytes, { mode: 0o600 });
  return prisma.animAsset.create({
    data: {
      seriesId,
      characterId: characterId || null,
      kind: kind || "reference",
      storageKey,
      mimeType: "image/png",
      byteSize: bytes.byteLength,
      sha256,
      visibility: "private",
      approved: false,
      source: "upload",
    },
  });
}

async function approveHero(seriesId, characterKey, asset, ownerId) {
  const character = await prisma.animCharacter.findFirst({ where: { seriesId, key: characterKey } });
  if (!character) throw new Error("missing character " + characterKey);
  await prisma.animCharacter.update({
    where: { id: character.id },
    data: { consistencyNotes: TRAITS[characterKey] || character.consistencyNotes },
  });
  let reference = await prisma.animCharacterReference.findFirst({
    where: {
      seriesId,
      characterKey,
      assetId: asset.id,
      view: { not: "board" },
      status: { in: ["candidate", "approved"] },
    },
    orderBy: { createdAt: "desc" },
  });
  if (!reference) {
    const latest = await prisma.animCharacterReference.findFirst({
      where: { seriesId, characterKey, view: "hero" },
      orderBy: { version: "desc" },
    });
    reference = await prisma.animCharacterReference.create({
      data: {
        seriesId,
        characterId: character.id,
        characterKey,
        assetId: asset.id,
        origin: "candidate",
        view: "hero",
        version: (latest && latest.version || 0) + 1,
        status: "candidate",
        sha256: asset.sha256,
        notes: "Cast-5 ONE SHOT import — Albert locked designs",
        createdByStaffId: ownerId,
      },
    });
  }
  if (reference.status === "candidate") {
    reference = await prisma.$transaction(async (tx) => {
      await tx.animCharacterReference.updateMany({
        where: { seriesId, characterKey, view: reference.view, status: "approved", id: { not: reference.id } },
        data: { status: "superseded" },
      });
      const updated = await tx.animCharacterReference.updateMany({
        where: { id: reference.id, status: "candidate" },
        data: { status: "approved", decidedByStaffId: ownerId, decidedAt: new Date() },
      });
      if (updated.count !== 1) throw new Error("invalid_transition:" + characterKey);
      return tx.animCharacterReference.findUniqueOrThrow({ where: { id: reference.id } });
    });
  }
  await prisma.animAsset.update({
    where: { id: asset.id },
    data: { approved: true, characterId: character.id },
  });
  return { characterKey, referenceId: reference.id, assetId: asset.id };
}

async function main() {
  const packDir = process.env.PACK_DIR;
  const series = await prisma.animSeries.findFirst({ where: { slug: "ivory" } });
  if (!series) throw new Error("ivory missing");
  const owner = await prisma.staffUser.findFirst({ where: { role: "owner", active: true } });
  if (!owner) throw new Error("owner missing");

  const heroes = [];
  for (const key of CAST) {
    const file = path.join(packDir, "heroes", "personazas-" + key + ".png");
    const bytes = fs.readFileSync(file);
    const character = await prisma.animCharacter.findFirst({ where: { seriesId: series.id, key } });
    const asset = await storePng({ seriesId: series.id, characterId: character && character.id, bytes, kind: "reference" });
    heroes.push(await approveHero(series.id, key, asset, owner.id));
  }

  const shopDir = path.join(packDir, "shop");
  const shopAssets = [];
  if (fs.existsSync(shopDir)) {
    for (const name of fs.readdirSync(shopDir).filter((n) => n.endsWith(".png"))) {
      const bytes = fs.readFileSync(path.join(shopDir, name));
      const asset = await storePng({ seriesId: series.id, characterId: null, bytes, kind: "reference" });
      await prisma.animAsset.update({ where: { id: asset.id }, data: { approved: true } });
      shopAssets.push({ file: name, assetId: asset.id });
    }
  }

  let creative = { applied: false };
  const tsx = path.join(process.cwd(), "node_modules", ".bin", "tsx");
  const helper = path.join(process.cwd(), ".tmp-apply-ivory-package-cast5.ts");
  const pkg = path.join(process.cwd(), "src/features/animation-studio/ivory-creative-package.ts");
  if (fs.existsSync(tsx) && fs.existsSync(pkg)) {
    // tsx defaults to CJS on this VPS — wrap awaits in async main (no top-level await).
    fs.writeFileSync(helper, [
      'import { prisma } from "./src/lib/db.ts";',
      'import { applyIvoryCreativePackage } from "./src/features/animation-studio/ivory-creative-package.ts";',
      'async function main() {',
      '  const series = await prisma.animSeries.findFirst({ where: { slug: "ivory" } });',
      '  const owner = await prisma.staffUser.findFirst({ where: { role: "owner", active: true } });',
      '  if (!series || !owner) throw new Error("missing series or owner");',
      '  const result = await applyIvoryCreativePackage({',
      '    seriesId: series.id,',
      '    staffId: owner.id,',
      '    staff: { cityScope: owner.cityScope },',
      '    importBlackEnvelopeDraft: true,',
      '    recordAlbertDesignLock: true,',
      '  });',
      '  console.log(JSON.stringify({ blackEnvelopeDraftId: result.blackEnvelopeDraftId }));',
      '}',
      'main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(async () => { await prisma.$disconnect(); });',
      '',
    ].join('\n'));
    try {
      const out = execFileSync(tsx, [helper], {
        cwd: process.cwd(),
        env: process.env,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });
      creative = { applied: true, out: String(out || "").trim() };
    } catch (error) {
      const err = error && typeof error === "object" ? error : null;
      const detail = err && (err.stderr || err.stdout || err.message) ? String(err.stderr || err.stdout || err.message) : String(error);
      creative = { applied: false, error: detail.slice(0, 1200) };
    } finally {
      try { fs.unlinkSync(helper); } catch (_) {}
    }
  }

  console.log(JSON.stringify({
    importedHeroes: heroes,
    shopAssets,
    creative,
    pilotUrl: "https://sistersflowers.vn/admin/animation/series/" + series.id + "/pilot",
    paid: false,
  }, null, 2));
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(async () => { await prisma.$disconnect(); });

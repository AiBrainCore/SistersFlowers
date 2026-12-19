/**
 * Local / staging helper for Issue #368.
 * Applies the IVORY creative package (titles, bible, character notes, S01E01 draft)
 * and optionally imports owner-selected sheet 03 into private storage + visual canon crops.
 *
 * Does NOT approve media references and does NOT submit paid generation.
 *
 *   DATABASE_URL=... ANIMATION_STUDIO_STORAGE_DIR=... \
 *   npx tsx scripts/apply-ivory-creative-package-local.ts --confirm APPLY_IVORY_CREATIVE_PACKAGE
 *
 * Optional:
 *   --sheet /absolute/path/to/03_a_clean_studio_style_character_model_sheet_collage.png
 */
import { readFileSync, existsSync } from "fs";
import { createHash } from "crypto";
import { prisma } from "../src/lib/db";
import {
  applyIvoryCreativePackage,
  IVORY_CREATIVE_PACKAGE,
  MISSING_PRIVATE_STARTER_ZIP,
  previewIvoryCreativePackage,
} from "../src/features/animation-studio/ivory-creative-package";
import {
  prepareCharacterVisualCanon,
  VISUAL_CANON_CONFIRM,
  VISUAL_CANON_FILE,
  VISUAL_CANON_SHA256,
} from "../src/features/animation-studio/character-canon";
import { storeUploadedAsset } from "../src/features/animation-studio/catalog";
import { FIRST_IVORY_SHOT, IVORY_PILOT_PROMPT } from "../src/features/animation-studio/pilot";

function arg(name: string) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : "";
}

async function main() {
  if (arg("--confirm") !== "APPLY_IVORY_CREATIVE_PACKAGE") {
    throw new Error("Pass --confirm APPLY_IVORY_CREATIVE_PACKAGE");
  }
  const series = await prisma.animSeries.findFirst({ where: { slug: "ivory" } });
  if (!series) throw new Error("ivory series missing");
  const owner = await prisma.staffUser.findFirst({ where: { role: "owner", active: true } });
  if (!owner) throw new Error("owner staff missing");

  const preview = await previewIvoryCreativePackage(series.id, { cityScope: owner.cityScope });
  console.log(JSON.stringify({
    phase: "preview",
    currentTitle: preview.currentTitleEn,
    willUpdateTitle: preview.willUpdateSeriesTitle,
    willUpdateBible: preview.willUpdateBible,
    episodeUpdates: preview.updatesEpisodeCount,
    missingPrivateZip: preview.missingPrivateZip,
  }, null, 2));

  const applied = await applyIvoryCreativePackage({
    seriesId: series.id,
    staffId: owner.id,
    staff: { cityScope: owner.cityScope },
    importBlackEnvelopeDraft: true,
    recordAlbertDesignLock: true,
  });
  await prisma.staffAuditLog.create({
    data: {
      staffId: owner.id,
      staffEmail: owner.email,
      staffName: owner.name,
      role: owner.role,
      action: "animation.ivory.albert_design_lock",
      entityType: "animation_series",
      entityId: series.id,
      summary: `${IVORY_CREATIVE_PACKAGE.albertDesignLock.label}; sheet ${IVORY_CREATIVE_PACKAGE.albertDesignLock.sheetFile}`,
    },
  });

  console.log(JSON.stringify({
    phase: "applied",
    blackEnvelopeDraftId: applied.blackEnvelopeDraftId,
    albertDesignLock: applied.albertDesignLock,
  }, null, 2));

  const sheetPath = arg("--sheet");
  let canonId = "";
  let sheetAssetId = "";
  if (sheetPath) {
    if (!existsSync(sheetPath)) throw new Error(`sheet missing: ${sheetPath}`);
    const bytes = readFileSync(sheetPath);
    const sha = createHash("sha256").update(bytes).digest("hex");
    if (sha !== VISUAL_CANON_SHA256) {
      throw new Error(`sheet sha mismatch: got ${sha}, expected ${VISUAL_CANON_SHA256}`);
    }
    const asset = await storeUploadedAsset({
      seriesId: series.id,
      kind: "reference",
      mimeType: "image/png",
      bytes,
      source: "upload",
    });
    sheetAssetId = asset.id;
    const canon = await prepareCharacterVisualCanon({
      seriesId: series.id,
      sourceAssetId: asset.id,
      staffId: owner.id,
      staff: { cityScope: owner.cityScope },
      confirm: VISUAL_CANON_CONFIRM,
      sourceFileName: VISUAL_CANON_FILE,
    });
    canonId = canon.id;
  }

  console.log(JSON.stringify({
    phase: "trial_card_no_paid_submit",
    modelId: FIRST_IVORY_SHOT.modelId,
    resolution: FIRST_IVORY_SHOT.resolution,
    durationSec: FIRST_IVORY_SHOT.durationSec,
    aspectRatio: FIRST_IVORY_SHOT.aspectRatio,
    estimatedUsd: Number(FIRST_IVORY_SHOT.estimatedCostMicros) / 1_000_000,
    maxUsd: Number(FIRST_IVORY_SHOT.maxCostMicros) / 1_000_000,
    prompt: IVORY_PILOT_PROMPT,
    sheetAssetId,
    canonId,
    stillNeeded: [
      "Owner approve Ivory hero reference for media use",
      "Confirm fal key connection check on production",
      "Separate explicit paid authorization for one Wan 480p trial",
      `Provide private ${MISSING_PRIVATE_STARTER_ZIP} for storyboard/animatic/shop plates`,
    ],
  }, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

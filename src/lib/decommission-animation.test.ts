import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

const root = process.cwd();

function read(rel: string) {
  return readFileSync(join(root, rel), "utf8");
}

describe("Animation Studio decommission", () => {
  it("removes studio runtime while keeping Ivory assistant and archive schema", () => {
    assert.equal(existsSync(join(root, "src/features/animation-studio")), false);
    assert.equal(existsSync(join(root, "src/app/admin/animation")), false);
    assert.equal(existsSync(join(root, "src/app/[locale]/series")), false);
    assert.equal(existsSync(join(root, "src/app/video-sitemap.xml/route.ts")), false);

    assert.equal(existsSync(join(root, "src/features/ivory/converse.ts")), true);
    assert.equal(existsSync(join(root, "src/app/admin/ivory/page.tsx")), true);
    assert.equal(existsSync(join(root, "src/components/ivory")), true);

    const schema = read("prisma/schema.prisma");
    assert.match(schema, /model AnimSeries /);
    assert.match(schema, /model IvoryConversation /);
    // Phase 03: a schema deletion would become a production migration during
    // `npm run build`. Keep the archive models until backup AND isolated restore
    // (including private media) have been verified and separately approved.
    const archivedModels = [...schema.matchAll(/^model (Anim\w+)\s*\{/gm)]
      .map((match) => match[1]).sort();
    assert.deepEqual(archivedModels, [
      "AnimAnimationClip",
      "AnimApproval",
      "AnimAsset",
      "AnimBudgetReservation",
      "AnimBudgetWindow",
      "AnimCharacter",
      "AnimCharacterReference",
      "AnimComposeLock",
      "AnimCreativeImport",
      "AnimCreativeRevision",
      "AnimDialogueCue",
      "AnimEpisode",
      "AnimEpisodePart",
      "AnimEpisodeProduction",
      "AnimEpisodeVersion",
      "AnimJob",
      "AnimJobEvent",
      "AnimMediaRequest",
      "AnimMockSubmission",
      "AnimModelComparison",
      "AnimPilotPermit",
      "AnimPrivateImageImport",
      "AnimPrivateImageItem",
      "AnimProductionPackageImport",
      "AnimProviderAssetGrant",
      "AnimProviderSecret",
      "AnimScene",
      "AnimScriptVersion",
      "AnimSeason",
      "AnimSeries",
      "AnimShot",
      "AnimShotCast",
      "AnimStudioSetting",
      "AnimSubtitleCue",
      "AnimTimeline",
      "AnimVisualCanon",
      "AnimVisualReview",
      "AnimVoiceProfile",
      "AnimVoiceTake",
      "AnimWebhookEvent",
    ]);

    const nav = read("src/components/admin/admin-nav-groups.ts");
    assert.match(nav, /\/admin\/ivory/);
    assert.doesNotMatch(nav, /\/admin\/animation/);

    const sitemap = read("src/app/sitemap.ts");
    assert.doesNotMatch(sitemap, /\/series/);
    assert.match(sitemap, /\/journal/);

    const robots = read("src/app/robots.txt/route.ts");
    assert.match(robots, /sitemap\.xml/);
    assert.doesNotMatch(robots, /video-sitemap/);
  });

  it("keeps original Ivory marketing source data in the private archive only", () => {
    const archive = "archive/marketing/ivory/private";
    const traits = JSON.parse(read(`${archive}/CHARACTER_VISUAL_TRAITS.json`)) as {
      ivory: { immutable: string };
      mochi: { relativeScale: string };
    };
    const pack = JSON.parse(read(`${archive}/IVORY_CREATIVE_PACKAGE.json`)) as {
      titleEn: string;
      albertDesignLock: { sheetSha256: string };
      episodes: unknown[];
    };
    const lock = JSON.parse(read(`${archive}/sheet-03-design-lock.json`)) as {
      sheetSha256: string;
      sheetFile: string;
    };
    const sheet = readFileSync(join(root, `${archive}/03_a_clean_studio_style_character_model_sheet_collage.png`));
    const inventory = readFileSync(join(root, `${archive}/ivory-s01e01-v17-source-inventory.json`));

    assert.equal(traits.ivory.immutable, "Green cactus, straw hat with pink flower, pink scarf, brown apron, terracotta pot");
    assert.equal(traits.mochi.relativeScale, "0.72");
    assert.equal(pack.titleEn, "IVORY — After Hours");
    assert.equal(pack.episodes.length, 20);
    assert.equal(pack.albertDesignLock.sheetSha256, "29824c7173b3fe4a581a74bfbb3ba94be4741b71acdaa406ead68dd7925aadd3");
    assert.equal(lock.sheetFile, "03_a_clean_studio_style_character_model_sheet_collage.png");
    assert.equal(lock.sheetSha256, pack.albertDesignLock.sheetSha256);
    assert.equal(createHash("sha256").update(sheet).digest("hex"), lock.sheetSha256);
    assert.equal(inventory.length, 5015);
    assert.match(inventory.toString("utf8"), /"schema": "ivory-s01e01-v17-source-inventory"/);

    assert.equal(existsSync(join(root, "src/features/ivory/search.ts")), true);
    assert.equal(existsSync(join(root, "src/features/animation-studio")), false);
    assert.doesNotMatch(read("src/features/ivory/reply.ts"), /archive\/marketing\/ivory/);
  });
});

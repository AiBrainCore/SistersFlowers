import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { en } from "@/i18n/admin/en";
import { vi } from "@/i18n/admin/vi";
import { ru } from "@/i18n/admin/ru";
import { ko } from "@/i18n/admin/ko";
import { zh } from "@/i18n/admin/zh";
import { EPISODE_STAGES, humanStatusFromEpisodeRow } from "./episode-progress";
import { IVORY_CREATIVE_PACKAGE } from "./ivory-creative-package";

describe("AS-13 studio UX helpers", () => {
  it("keeps Ivory first-shot helper copy in all five admin locales", () => {
    for (const dict of [en, vi, ru, ko, zh]) {
      const animation = dict.animation as Record<string, string>;
      assert.equal(typeof animation.prepareIvoryHero, "string");
      assert.equal(typeof animation.prepareIvoryHeroHint, "string");
      assert.equal(typeof animation.pilotHeroPrepared, "string");
      assert.equal(typeof animation.pilotReasonHeroImageMissing, "string");
      assert.ok(animation.prepareIvoryHero.length > 0);
    }
  });

  it("defines seven guided production stages", () => {
    assert.equal(EPISODE_STAGES.length, 7);
    assert.deepEqual(
      EPISODE_STAGES.map((stage) => stage.id),
      ["story", "scenes", "visuals", "animation", "voices", "final", "publish"],
    );
  });

  it("maps episode rows to human statuses without inventing progress", () => {
    assert.equal(
      humanStatusFromEpisodeRow({ currentScriptVersion: 0, productions: [], scripts: [] }),
      "planned",
    );
    assert.equal(
      humanStatusFromEpisodeRow({
        currentScriptVersion: 1,
        productions: [],
        scripts: [{ status: "draft" }],
      }),
      "working_draft",
    );
    assert.equal(
      humanStatusFromEpisodeRow({
        currentScriptVersion: 1,
        productions: [{ status: "awaiting_storyboard" }],
        scripts: [{ status: "approved" }],
      }),
      "in_production",
    );
    assert.equal(
      humanStatusFromEpisodeRow({
        currentScriptVersion: 1,
        productions: [{ status: "completed" }],
        scripts: [{ status: "approved" }],
      }),
      "completed",
    );
  });

  it("keeps the reviewed IVORY creative titles as a draft package", () => {
    assert.equal(IVORY_CREATIVE_PACKAGE.titleEn, "IVORY — After Hours");
    assert.equal(IVORY_CREATIVE_PACKAGE.subtitleEn, "The secret life of Sisters Flowers");
    assert.equal(IVORY_CREATIVE_PACKAGE.taglineEn, "When the shop closes, life begins.");
    assert.equal(IVORY_CREATIVE_PACKAGE.episodes.length, 20);
    assert.equal(IVORY_CREATIVE_PACKAGE.episodes[0]?.titleEn, "The Black Envelope");
    assert.equal(IVORY_CREATIVE_PACKAGE.episodes[19]?.titleEn, "Love Hurts");
    assert.equal(
      IVORY_CREATIVE_PACKAGE.albertDesignLock.sheetSha256,
      "29824c7173b3fe4a581a74bfbb3ba94be4741b71acdaa406ead68dd7925aadd3",
    );
  });

  it("ships AS-13 creative labels in all five admin locales", () => {
    const required = [
      "studioTagline",
      "openSeries",
      "continueCreating",
      "tabEpisodes",
      "tabCharacters",
      "tabStory",
      "tabLibrary",
      "stageStory",
      "stagePublish",
      "creativePackageApply",
      "initializeSeriesTemplate",
      "aiConnections",
      "storyAndWorld",
      "visualLibrary",
      "createAnimation",
      "testScene",
      "productionActivity",
    ] as const;
    for (const locale of [en, vi, ru, ko, zh]) {
      for (const key of required) {
        assert.equal(typeof locale.animation[key], "string");
        assert.ok(locale.animation[key].length > 0, key);
      }
    }
  });
});

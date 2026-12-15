import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { mkdtemp } from "fs/promises";
import { tmpdir } from "os";
import path from "path";

const testUrl = process.env.ANIMATION_STUDIO_TEST_DATABASE_URL;
if (testUrl) {
  process.env.DATABASE_URL = testUrl;
  process.env.DIRECT_URL = testUrl;
}

describe("AS-12 pilot preparation", { skip: !testUrl }, () => {
  before(async () => {
    process.env.DATABASE_URL = testUrl;
    process.env.DIRECT_URL = testUrl;
    process.env.ANIMATION_STUDIO_STORAGE_DIR = await mkdtemp(path.join(tmpdir(), "sf-anim-as12-"));
    const { prisma } = await import("@/lib/db");
    await prisma.animStudioSetting.upsert({
      where: { id: "default" },
      update: { enabled: true, paidGenerationEnabled: false, paidMediaEnabled: false, publishingEnabled: false },
      create: { id: "default", enabled: true },
    });
  });

  after(async () => {
    const { prisma } = await import("@/lib/db");
    await prisma.$disconnect();
  });

  it("prepares a draft pilot without enabling paid generation", async () => {
    const { prisma } = await import("@/lib/db");
    const sharp = (await import("sharp")).default;
    const { storeUploadedAsset } = await import("./catalog");
    const pilot = await import("./pilot");
    const series = await prisma.animSeries.create({
      data: {
        slug: `as12-${Date.now()}`,
        titleEn: "Synthetic",
        titleVi: "Synthetic",
        titleRu: "Synthetic",
        titleKo: "Synthetic",
        titleZh: "Synthetic",
      },
    });
    const png = await sharp({
      create: { width: 32, height: 48, channels: 3, background: { r: 194, g: 71, b: 18 } },
    }).png().toBuffer();
    const asset = await storeUploadedAsset({
      seriesId: series.id,
      kind: "reference",
      mimeType: "image/png",
      bytes: png,
      source: "upload",
    });
    await prisma.animAsset.update({ where: { id: asset.id }, data: { approved: true } });
    await prisma.animCharacterReference.create({
      data: {
        seriesId: series.id,
        characterKey: "ivory",
        assetId: asset.id,
        view: "hero",
        status: "approved",
        sha256: asset.sha256,
      },
    });

    const prepared = await pilot.prepareIvoryPilot({ seriesId: series.id, staffId: "owner" });
    assert.equal(prepared.permit.status, "draft");
    assert.equal(prepared.permit.maxCostMicros, BigInt(1000000));
    assert.equal(prepared.preview.paid, false);
    assert.equal(prepared.preview.capActive, false);
    assert.equal(prepared.preview.referenceReady, true);
    assert.equal(prepared.preview.estimatedCostMicros, 525000);
    assert.equal(prepared.comparison.status, "draft");
    const settings = await prisma.animStudioSetting.findUniqueOrThrow({ where: { id: "default" } });
    assert.equal(settings.paidGenerationEnabled, false);
    assert.equal(settings.paidMediaEnabled, false);
    assert.equal(settings.publishingEnabled, false);
    assert.equal(await prisma.animMediaRequest.count({ where: { seriesId: series.id } }), 0);

    await assert.rejects(
      () => pilot.requireApprovedPilotPermit({
        seriesId: series.id,
        modelId: "wan-2.2-turbo-image-to-video",
        resolution: "480p",
        referenceAssetId: asset.id,
        referenceSha256: asset.sha256,
        estimatedCostMicros: BigInt(50000),
      }),
      (error: unknown) => error instanceof Error && "code" in error && (error as { code?: string }).code === "pilot_permit_required",
    );
  });

  it("limits private reference delivery and revokes the grant after the fetch window", async () => {
    const { prisma } = await import("@/lib/db");
    const sharp = (await import("sharp")).default;
    const { storeUploadedAsset } = await import("./catalog");
    const delivery = await import("./provider-assets");
    const previousOrigin = process.env.ANIMATION_PROVIDER_ASSET_ORIGIN;
    const previousSecret = process.env.ANIMATION_PROVIDER_ASSET_SECRET;
    process.env.ANIMATION_PROVIDER_ASSET_ORIGIN = "https://assets.example.test";
    process.env.ANIMATION_PROVIDER_ASSET_SECRET = "as12-test-secret";
    try {
      const series = await prisma.animSeries.create({
        data: {
          slug: `as12-grant-${Date.now()}`,
          titleEn: "Synthetic",
          titleVi: "Synthetic",
          titleRu: "Synthetic",
          titleKo: "Synthetic",
          titleZh: "Synthetic",
        },
      });
      const png = await sharp({
        create: { width: 24, height: 24, channels: 3, background: { r: 20, g: 20, b: 20 } },
      }).png().toBuffer();
      const asset = await storeUploadedAsset({
        seriesId: series.id,
        kind: "reference",
        mimeType: "image/png",
        bytes: png,
        source: "upload",
      });
      await prisma.animAsset.update({ where: { id: asset.id }, data: { approved: true } });
      const url = await delivery.issueProviderAssetUrl({
        assetId: asset.id,
        requestId: `req-${Date.now()}`,
        seriesId: series.id,
        expectedSha256: asset.sha256,
      });
      const token = url.split("/api/animation/provider-assets/")[1] || "";
      await delivery.readProviderAssetDelivery(token);
      await delivery.readProviderAssetDelivery(token);
      await delivery.readProviderAssetDelivery(token);
      await assert.rejects(() => delivery.readProviderAssetDelivery(token));
    } finally {
      process.env.ANIMATION_PROVIDER_ASSET_ORIGIN = previousOrigin;
      process.env.ANIMATION_PROVIDER_ASSET_SECRET = previousSecret;
    }
  });

  it("rejects paid drafts for models whose price is not verified", async () => {
    const { prisma } = await import("@/lib/db");
    const sharp = (await import("sharp")).default;
    const { storeUploadedAsset } = await import("./catalog");
    const media = await import("./media-generation");
    const series = await prisma.animSeries.create({
      data: {
        slug: `as12-kling-${Date.now()}`,
        titleEn: "Synthetic",
        titleVi: "Synthetic",
        titleRu: "Synthetic",
        titleKo: "Synthetic",
        titleZh: "Synthetic",
      },
    });
    const season = await prisma.animSeason.create({
      data: { seriesId: series.id, number: 1, titleEn: "S1", titleVi: "S1" },
    });
    const episode = await prisma.animEpisode.create({
      data: { seasonId: season.id, number: 1, slug: "e1", titleEn: "E1", titleVi: "E1" },
    });
    const png = await sharp({
      create: { width: 24, height: 24, channels: 3, background: { r: 10, g: 10, b: 10 } },
    }).png().toBuffer();
    const asset = await storeUploadedAsset({
      seriesId: series.id,
      kind: "reference",
      mimeType: "image/png",
      bytes: png,
      source: "upload",
    });
    await prisma.animAsset.update({ where: { id: asset.id }, data: { approved: true } });
    await assert.rejects(
      () => media.createMediaGeneration({
        seriesId: series.id,
        episodeId: episode.id,
        shotKey: "kling-paid",
        modelId: "kling-2.5-turbo-pro-image-to-video",
        prompt: "Synthetic paid",
        referenceAssetId: asset.id,
        durationSec: 5,
        aspectRatio: "9:16",
        resolution: "720p",
        idempotencyKey: `kling-${Date.now()}`,
        staffId: "staff-a",
        paid: true,
      }),
      (error: unknown) => error instanceof Error && "code" in error && (error as { code?: string }).code === "pricing_unverified",
    );
  });
});

import { prisma } from "@/lib/db";
import { AnimationStudioError } from "./errors";
import { storeUploadedAsset } from "./catalog";
import { finalizePaidMediaGeneration } from "./media-generation";
import { mediaCapability } from "./media-capabilities";
import { FIRST_IVORY_SHOT } from "./pilot";
import { downloadFalResult } from "./providers/fal";
import { falQueueUrls, readFalMediaResult } from "./providers/fal-result";
import { requireAnimationStudioEnabled } from "./settings";

/**
 * Reconcile an already-completed fal generation into private studio storage.
 * Does not submit a new paid request.
 *
 * Prefer finishing the existing AnimMediaRequest/AnimJob row when present.
 * Otherwise download the completed result once and store it as a private render.
 */
export async function reconcileFalMediaRequest(input: {
  seriesId: string;
  requestId: string;
  modelId?: string;
  endpoint?: string;
  staffId: string;
  episodeId?: string;
}) {
  await requireAnimationStudioEnabled();
  const modelId = input.modelId || FIRST_IVORY_SHOT.modelId;
  const capability = mediaCapability(modelId);
  if (!capability || capability.family === "mock") throw new AnimationStudioError("unknown_model");
  const endpoint = input.endpoint || capability.endpoint;
  const urls = falQueueUrls(endpoint, input.requestId);

  const job = await prisma.animJob.findFirst({
    where: { provider: "fal", providerJobId: input.requestId },
    orderBy: { createdAt: "desc" },
  });
  if (job) {
    const media = await prisma.animMediaRequest.findFirst({
      where: { jobId: job.id },
    });
    if (media) {
      if (media.status === "succeeded" && media.outputAssetId) {
        if (input.episodeId) {
          await prisma.animEpisode.update({
            where: { id: input.episodeId },
            data: { masterVideoAssetId: media.outputAssetId, publishStatus: "ready" },
          });
        }
        return {
          reused: true,
          mediaRequestId: media.id,
          assetId: media.outputAssetId,
          statusUrls: urls,
        };
      }
      const finished = await finalizePaidMediaGeneration({ requestId: media.id });
      if (input.episodeId && finished.outputAssetId) {
        await prisma.animEpisode.update({
          where: { id: input.episodeId },
          data: { masterVideoAssetId: finished.outputAssetId, publishStatus: "ready" },
        });
      }
      return {
        reused: false,
        mediaRequestId: finished.id,
        assetId: finished.outputAssetId || "",
        statusUrls: urls,
      };
    }
  }

  const verified = await readFalMediaResult({
    modelId,
    requestId: input.requestId,
    endpoint,
    fallbackCostMicros: capability.estimateMicros({
      durationSec: FIRST_IVORY_SHOT.durationSec,
      resolution: FIRST_IVORY_SHOT.resolution,
    }),
  });

  const file = await downloadFalResult(verified.resultUrl);
  const asset = await storeUploadedAsset({
    seriesId: input.seriesId,
    episodeId: input.episodeId,
    kind: "render",
    mimeType: file.mimeType || "video/mp4",
    bytes: file.bytes,
    source: "fal_reconcile",
    storageKey: `private/${input.seriesId}/fal-reconcile/${input.requestId}.mp4`,
  });

  if (input.episodeId) {
    await prisma.animEpisode.update({
      where: { id: input.episodeId },
      data: {
        masterVideoAssetId: asset.id,
        publishStatus: "ready",
      },
    });
  }

  return {
    reused: false,
    mediaRequestId: "",
    assetId: asset.id,
    resultUrl: verified.resultUrl,
    costMicros: verified.costMicros.toString(),
    costSource: verified.costSource,
    statusUrls: urls,
  };
}

/** Canonical queue URLs for Wan 2.2 Turbo (full endpoint path). */
export function ivoryPilotFalQueueUrls(requestId: string) {
  return falQueueUrls("fal-ai/wan/v2.2-a14b/image-to-video/turbo", requestId);
}

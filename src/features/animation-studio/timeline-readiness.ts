import { prisma } from "@/lib/db";
import { AnimationStudioError } from "./errors";
import { readPrivateObject } from "./storage";
import { loadApprovedTimeline } from "./timeline";

export type MissingMedia = {
  code: "missing_approved_media";
  missing: string[];
};

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const VIDEO_TYPES = new Set(["video/mp4"]);
const AUDIO_TYPES = new Set(["audio/wav", "audio/mpeg"]);

async function assetReady(assetId: string, episodeId: string, seriesId: string) {
  const asset = await prisma.animAsset.findUnique({ where: { id: assetId } });
  if (!asset) return { asset: null, reason: `missing_asset:${assetId}` };
  if (!asset.approved) return { asset, reason: `unapproved_asset:${assetId}` };
  if (asset.visibility !== "private") return { asset, reason: `asset_not_private:${assetId}` };
  if (asset.episodeId && asset.episodeId !== episodeId) return { asset, reason: `asset_scope:${assetId}` };
  if (asset.seriesId && asset.seriesId !== seriesId) return { asset, reason: `asset_scope:${assetId}` };
  try {
    await readPrivateObject(asset.storageKey);
  } catch {
    return { asset, reason: `missing_file:${assetId}` };
  }
  return { asset, reason: null };
}

export async function inspectTimelineReadiness(episodeId: string): Promise<MissingMedia | { ready: true; timelineId: string }> {
  const episode = await prisma.animEpisode.findUnique({
    where: { id: episodeId },
    include: { season: true, scripts: { where: { status: "approved" }, take: 1 } },
  });
  if (!episode) throw new AnimationStudioError("not_found");

  const missing: string[] = [];
  if (!episode.scripts.length) missing.push("approved_script");

  const timeline = await loadApprovedTimeline(episodeId);
  if (!timeline) {
    missing.push("approved_timeline");
    return { code: "missing_approved_media", missing };
  }

  let subtitleCount = 0;
  let vietnameseDialogue = 0;
  for (const scene of timeline.scenes) {
    for (const shot of scene.shots) {
      subtitleCount += shot.subtitles.filter((cue) => cue.language === "en").length;
      vietnameseDialogue += shot.dialogue.filter((cue) => cue.language === "vi").length;
      if (!shot.assetId) {
        missing.push(`shot_asset:scene${scene.sortOrder}:shot${shot.sortOrder}`);
        continue;
      }
      const checked = await assetReady(shot.assetId, episode.id, episode.season.seriesId);
      if (checked.reason) missing.push(checked.reason);
      else if (checked.asset && !IMAGE_TYPES.has(checked.asset.mimeType) && !VIDEO_TYPES.has(checked.asset.mimeType)) {
        missing.push(`shot_media_type:${shot.assetId}`);
      }
      for (const cue of shot.dialogue) {
        if (!cue.audioAssetId) continue;
        const audio = await assetReady(cue.audioAssetId, episode.id, episode.season.seriesId);
        if (audio.reason) missing.push(audio.reason);
        else if (audio.asset && !AUDIO_TYPES.has(audio.asset.mimeType)) missing.push(`audio_type:${cue.audioAssetId}`);
      }
    }
  }

  if (!timeline.audioAssetId) missing.push("vietnamese_audio");
  else {
    const audio = await assetReady(timeline.audioAssetId, episode.id, episode.season.seriesId);
    if (audio.reason) missing.push(audio.reason);
    else if (audio.asset && !AUDIO_TYPES.has(audio.asset.mimeType)) missing.push("vietnamese_audio_type");
  }

  if (timeline.logoAssetId) {
    const logo = await assetReady(timeline.logoAssetId, episode.id, episode.season.seriesId);
    if (logo.reason) missing.push(logo.reason);
    else if (logo.asset && !IMAGE_TYPES.has(logo.asset.mimeType)) missing.push("logo_type");
  }

  if (subtitleCount < 1) missing.push("english_subtitles");
  if (vietnameseDialogue < 1) missing.push("vietnamese_dialogue");

  if (missing.length) return { code: "missing_approved_media", missing };
  return { ready: true, timelineId: timeline.id };
}

export async function assertTimelineReady(episodeId: string) {
  const result = await inspectTimelineReadiness(episodeId);
  if ("missing" in result) {
    throw new AnimationStudioError("missing_approved_media", result.missing.join(",").slice(0, 240));
  }
  return result;
}

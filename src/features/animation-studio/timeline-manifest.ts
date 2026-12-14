import { createHash } from "crypto";
import { prisma } from "@/lib/db";
import { AnimationStudioError } from "./errors";
import { loadApprovedTimeline } from "./timeline";
import { inspectTimelineReadiness } from "./timeline-readiness";

export type ManifestAsset = {
  id: string;
  sha256: string;
  role: string;
  approved: boolean;
};

export type ComposeManifest = {
  timelineId: string;
  revision: number;
  timelineApprovedAt: string | null;
  scriptId: string;
  scriptVersion: number;
  scriptApprovedAt: string | null;
  scriptSha256: string;
  assets: ManifestAsset[];
};

export function hashManifest(manifest: ComposeManifest) {
  return createHash("sha256").update(JSON.stringify(manifest)).digest("hex");
}

function approvalStamp(value: Date | null | undefined) {
  return value ? value.toISOString() : null;
}

export async function buildComposeManifest(episodeId: string): Promise<ComposeManifest | null> {
  const readiness = await inspectTimelineReadiness(episodeId);
  if (!("ready" in readiness)) return null;

  const timeline = await loadApprovedTimeline(episodeId);
  if (!timeline || timeline.id !== readiness.timelineId) return null;
  const script = await prisma.animScriptVersion.findFirst({
    where: { episodeId, status: "approved" },
    orderBy: { version: "desc" },
  });
  if (!script) return null;

  const assets: ManifestAsset[] = [];
  const add = async (assetId: string | null | undefined, role: string) => {
    if (!assetId) return;
    const asset = await prisma.animAsset.findUnique({ where: { id: assetId } });
    if (!asset) throw new AnimationStudioError("missing_approved_media", `missing_asset:${assetId}`);
    assets.push({ id: asset.id, sha256: asset.sha256, role, approved: asset.approved });
  };

  for (const scene of timeline.scenes) {
    for (const shot of scene.shots) {
      await add(shot.assetId, `shot:${scene.sortOrder}:${shot.sortOrder}`);
      for (const cue of shot.dialogue) {
        await add(cue.audioAssetId, `voice:${scene.sortOrder}:${shot.sortOrder}:${cue.startMs}`);
      }
    }
  }
  await add(timeline.audioAssetId, "master-audio");
  await add(timeline.logoAssetId, "logo");
  assets.sort((a, b) => `${a.role}:${a.id}`.localeCompare(`${b.role}:${b.id}`));

  return {
    timelineId: timeline.id,
    revision: timeline.revision,
    timelineApprovedAt: approvalStamp(timeline.approvedAt),
    scriptId: script.id,
    scriptVersion: script.version,
    scriptApprovedAt: approvalStamp(script.approvedAt),
    scriptSha256: createHash("sha256").update(script.body).digest("hex"),
    assets,
  };
}

export async function assertManifestCurrent(episodeId: string, pinned: ComposeManifest) {
  const timeline = await prisma.animTimeline.findUnique({ where: { id: pinned.timelineId } });
  if (!timeline || timeline.episodeId !== episodeId || timeline.status !== "approved") {
    throw new AnimationStudioError("timeline_snapshot_changed");
  }
  if (approvalStamp(timeline.approvedAt) !== pinned.timelineApprovedAt || timeline.revision !== pinned.revision) {
    throw new AnimationStudioError("timeline_snapshot_changed");
  }
  const approved = await loadApprovedTimeline(episodeId);
  if (!approved || approved.id !== pinned.timelineId) {
    throw new AnimationStudioError("timeline_snapshot_changed");
  }

  const script = await prisma.animScriptVersion.findUnique({ where: { id: pinned.scriptId } });
  if (!script || script.status !== "approved" || script.episodeId !== episodeId) {
    throw new AnimationStudioError("timeline_snapshot_changed");
  }
  const bodyHash = createHash("sha256").update(script.body).digest("hex");
  if (bodyHash !== pinned.scriptSha256 || approvalStamp(script.approvedAt) !== pinned.scriptApprovedAt) {
    throw new AnimationStudioError("timeline_snapshot_changed");
  }
  const currentScript = await prisma.animScriptVersion.findFirst({
    where: { episodeId, status: "approved" },
    orderBy: { version: "desc" },
  });
  if (!currentScript || currentScript.id !== pinned.scriptId) {
    throw new AnimationStudioError("timeline_snapshot_changed");
  }

  for (const pinnedAsset of pinned.assets) {
    const asset = await prisma.animAsset.findUnique({ where: { id: pinnedAsset.id } });
    if (!asset || !asset.approved || asset.sha256 !== pinnedAsset.sha256 || asset.visibility !== "private") {
      throw new AnimationStudioError("timeline_snapshot_changed");
    }
  }
}

export function parseManifest(raw: string): ComposeManifest | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as ComposeManifest;
    if (!parsed?.timelineId || !Array.isArray(parsed.assets)) return null;
    return parsed;
  } catch {
    return null;
  }
}

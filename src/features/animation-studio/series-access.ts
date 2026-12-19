import { prisma } from "@/lib/db";
import { isCityScope } from "@/lib/staff-roles";
import { AnimationStudioError } from "./errors";

export type StaffAccess = {
  cityScope: string;
};

export function seriesVisibleToCity(seriesCity: string, staffCity: string): boolean {
  if (!isCityScope(staffCity)) return false;
  if (staffCity === "both") return true;
  return seriesCity === "both" || seriesCity === staffCity;
}

export function assertSameSeries(claimedSeriesId: string | undefined, actualSeriesId: string) {
  if (claimedSeriesId && claimedSeriesId !== actualSeriesId) {
    throw new AnimationStudioError("not_found");
  }
}

export async function requireSeriesAccess(seriesId: string, staff?: StaffAccess) {
  const series = await prisma.animSeries.findUnique({ where: { id: seriesId } });
  if (!series) throw new AnimationStudioError("not_found");
  if (staff && !seriesVisibleToCity(series.cityScope, staff.cityScope)) {
    throw new AnimationStudioError("not_found");
  }
  return series;
}

export async function requireEpisodeInSeries(episodeId: string, seriesId: string) {
  const episode = await prisma.animEpisode.findUnique({
    where: { id: episodeId },
    include: { season: true },
  });
  if (!episode || episode.season.seriesId !== seriesId) throw new AnimationStudioError("not_found");
  return episode;
}

export async function requireSeriesCharacter(seriesId: string, characterKey: string) {
  const character = await prisma.animCharacter.findUnique({
    where: { seriesId_key: { seriesId, key: characterKey } },
  });
  if (!character) throw new AnimationStudioError("unknown_character");
  return character;
}

export async function requirePrivateSeriesAsset(assetId: string, seriesId: string) {
  const asset = await prisma.animAsset.findUnique({ where: { id: assetId } });
  if (!asset || asset.seriesId !== seriesId || asset.visibility !== "private") {
    throw new AnimationStudioError("missing_asset");
  }
  return asset;
}

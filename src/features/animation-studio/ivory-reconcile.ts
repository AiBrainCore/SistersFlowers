import { prisma } from "@/lib/db";
import { AnimationStudioError } from "./errors";
import { requireAnimationStudioEnabled } from "./settings";

export const COOKIE_RENAME_CONFIRMATION = "RENAME_OLIVER_TO_COOKIE";

export type IvoryReconciliationPreview = {
  seriesId: string | null;
  cookiePresent: boolean;
  oliverPresent: boolean;
  renameBlocked: boolean;
  oliverCharacterId: string | null;
  linkedAssetCount: number;
  genericEpisodeTitles: Array<{ number: number; titleEn: string }>;
  approvedTitlesAvailable: false;
  bibleAvailable: false;
  note: string;
};

/**
 * Report continuity differences for owner review.
 * This function never writes character names or episode titles.
 */
export async function previewIvoryReconciliation(): Promise<IvoryReconciliationPreview> {
  await requireAnimationStudioEnabled();
  const series = await prisma.animSeries.findUnique({
    where: { slug: "ivory" },
    include: {
      characters: true,
      seasons: { include: { episodes: { orderBy: { number: "asc" } } } },
    },
  });
  if (!series) {
    return {
      seriesId: null,
      cookiePresent: false,
      oliverPresent: false,
      renameBlocked: false,
      oliverCharacterId: null,
      linkedAssetCount: 0,
      genericEpisodeTitles: [],
      approvedTitlesAvailable: false,
      bibleAvailable: false,
      note: "IVORY has not been seeded.",
    };
  }
  const cookie = series.characters.find((row) => row.key === "cookie");
  const oliver = series.characters.find((row) => row.key === "oliver");
  const linkedAssetCount = oliver
    ? await prisma.animAsset.count({ where: { characterId: oliver.id } })
    : 0;
  const episodes = series.seasons.flatMap((season) => season.episodes);
  const genericEpisodeTitles = episodes
    .filter((episode) => /^Episode \d+$/.test(episode.titleEn))
    .map((episode) => ({ number: episode.number, titleEn: episode.titleEn }));
  return {
    seriesId: series.id,
    cookiePresent: Boolean(cookie),
    oliverPresent: Boolean(oliver),
    renameBlocked: Boolean(cookie && oliver),
    oliverCharacterId: oliver?.id ?? null,
    linkedAssetCount,
    genericEpisodeTitles,
    approvedTitlesAvailable: false,
    bibleAvailable: false,
    note: "Cookie is the canonical olive-tree name. An existing Oliver row stays unchanged until an owner confirms the preview. The character id, linked assets, and script history stay in place.",
  };
}

/**
 * Restore Cookie on an existing Oliver row only after an owner confirms the preview.
 * The character id is preserved so assets and history stay attached.
 */
export async function applyIvoryCharacterReconciliation(input: {
  confirmation: string;
  staffId: string;
}) {
  await requireAnimationStudioEnabled();
  if (input.confirmation !== COOKIE_RENAME_CONFIRMATION) {
    throw new AnimationStudioError("reconciliation_unconfirmed");
  }
  const preview = await previewIvoryReconciliation();
  if (!preview.seriesId || !preview.oliverPresent) {
    throw new AnimationStudioError("reconciliation_not_needed");
  }
  if (preview.renameBlocked) throw new AnimationStudioError("reconciliation_conflict");

  const oliver = await prisma.animCharacter.findFirst({
    where: { seriesId: preview.seriesId, key: "oliver" },
  });
  if (!oliver) throw new AnimationStudioError("reconciliation_not_needed");

  const duplicate = await prisma.animCharacter.findFirst({
    where: { seriesId: preview.seriesId, key: "cookie" },
  });
  if (duplicate) throw new AnimationStudioError("reconciliation_conflict");

  return prisma.animCharacter.update({
    where: { id: oliver.id },
    data: {
      key: "cookie",
      nameEn: "Cookie",
      nameVi: "Cookie",
      nameRu: "Cookie",
      nameKo: "Cookie",
      nameZh: "Cookie",
    },
  });
}

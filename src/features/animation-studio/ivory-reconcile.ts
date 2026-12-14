import { prisma } from "@/lib/db";
import { AnimationStudioError } from "./errors";
import { requireAnimationStudioEnabled } from "./settings";

export const OLIVER_RENAME_CONFIRMATION = "RENAME_COOKIE_TO_OLIVER";

export type IvoryReconciliationPreview = {
  seriesId: string | null;
  cookiePresent: boolean;
  oliverPresent: boolean;
  renameBlocked: boolean;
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
      genericEpisodeTitles: [],
      approvedTitlesAvailable: false,
      bibleAvailable: false,
      note: "IVORY has not been seeded.",
    };
  }
  const cookie = series.characters.find((row) => row.key === "cookie");
  const oliver = series.characters.find((row) => row.key === "oliver");
  const episodes = series.seasons.flatMap((season) => season.episodes);
  const genericEpisodeTitles = episodes
    .filter((episode) => /^Episode \d+$/.test(episode.titleEn))
    .map((episode) => ({ number: episode.number, titleEn: episode.titleEn }));
  return {
    seriesId: series.id,
    cookiePresent: Boolean(cookie),
    oliverPresent: Boolean(oliver),
    renameBlocked: Boolean(cookie && oliver),
    genericEpisodeTitles,
    approvedTitlesAvailable: false,
    bibleAvailable: false,
    note: "Approved episode titles and the series bible are not in this repository. Titles stay unchanged until an owner supplies that list.",
  };
}

/**
 * Apply the Cookie → Oliver rename only after an owner confirms the preview.
 * Existing records are left alone unless the confirmation token matches.
 */
export async function applyIvoryCharacterReconciliation(input: {
  confirmation: string;
  staffId: string;
}) {
  await requireAnimationStudioEnabled();
  if (input.confirmation !== OLIVER_RENAME_CONFIRMATION) {
    throw new AnimationStudioError("reconciliation_unconfirmed");
  }
  const preview = await previewIvoryReconciliation();
  if (!preview.seriesId || !preview.cookiePresent) {
    throw new AnimationStudioError("reconciliation_not_needed");
  }
  if (preview.renameBlocked) throw new AnimationStudioError("reconciliation_conflict");

  const cookie = await prisma.animCharacter.findFirst({
    where: { seriesId: preview.seriesId, key: "cookie" },
  });
  if (!cookie) throw new AnimationStudioError("reconciliation_not_needed");

  return prisma.animCharacter.update({
    where: { id: cookie.id },
    data: {
      key: "oliver",
      nameEn: "Oliver",
      nameVi: "Oliver",
      nameRu: "Oliver",
      nameKo: "Oliver",
      nameZh: "Oliver",
    },
  });
}

import { prisma } from "@/lib/db";

/**
 * Explicit IVORY seed. Never called from prisma seed or production build.
 * Creates series structure and character names only. No scripts, images, or approved assets.
 * New seeds use Oliver, the approved olive-tree name. Existing rows are not rewritten here.
 */
export async function seedIvorySeries() {
  const existing = await prisma.animSeries.findUnique({ where: { slug: "ivory" } });
  if (existing) return existing;

  const series = await prisma.animSeries.create({
    data: {
      slug: "ivory",
      titleEn: "IVORY",
      titleVi: "IVORY",
      titleRu: "IVORY",
      titleKo: "IVORY",
      titleZh: "IVORY",
      synopsisEn: "Family comedy series. Scripts and reference art are supplied separately.",
      synopsisVi: "Loạt phim hài gia đình. Kịch bản và ảnh tham chiếu được cung cấp riêng.",
      synopsisRu: "Семейная комедия. Сценарии и референсы передаются отдельно.",
      synopsisKo: "가족 코미디 시리즈. 대본과 참고 이미지는 별도로 제공됩니다.",
      synopsisZh: "家庭喜剧系列。剧本和参考图另行提供。",
      bibleNotes: "",
      status: "draft",
    },
  });

  const characters = [
    ["ivory", "Ivory", "Ivory", "Ivory", "Ivory", "Ivory", "Female elegant cactus"],
    ["mochi", "Mochi", "Mochi", "Mochi", "Mochi", "Mochi", "Hungry cream and brown cat with an orange bow"],
    ["rosie", "Rosie", "Rosie", "Rosie", "Rosie", "Rosie", "Rose diva"],
    ["romeo", "Romeo", "Romeo", "Romeo", "Romeo", "Romeo", "Red heart balloon"],
    ["oliver", "Oliver", "Oliver", "Oliver", "Oliver", "Oliver", "Olive tree with glasses and a vest"],
  ] as const;

  for (const [key, nameEn, nameVi, nameRu, nameKo, nameZh, roleNote] of characters) {
    await prisma.animCharacter.create({
      data: { seriesId: series.id, key, nameEn, nameVi, nameRu, nameKo, nameZh, roleNote },
    });
  }

  const season = await prisma.animSeason.create({
    data: {
      seriesId: series.id,
      number: 1,
      titleEn: "Season 1",
      titleVi: "Mùa 1",
      titleRu: "Сезон 1",
      titleKo: "시즌 1",
      titleZh: "第 1 季",
      episodeTarget: 20,
    },
  });

  for (let number = 1; number <= 20; number += 1) {
    const label = String(number).padStart(2, "0");
    await prisma.animEpisode.create({
      data: {
        seasonId: season.id,
        number,
        slug: `episode-${label}`,
        titleEn: `Episode ${label}`,
        titleVi: `Tập ${label}`,
        titleRu: `Серия ${label}`,
        titleKo: `${label}화`,
        titleZh: `第 ${label} 集`,
        durationTargetSec: 40,
        status: "draft",
      },
    });
  }

  return series;
}

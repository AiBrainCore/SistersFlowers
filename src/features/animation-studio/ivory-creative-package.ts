import { prisma } from "@/lib/db";
import { CHARACTER_VISUAL_TRAITS } from "./character-canon";
import { AnimationStudioError } from "./errors";
import { requireSeriesAccess, type StaffAccess } from "./series-access";
import { requireAnimationStudioEnabled } from "./settings";
import { prepareBlackEnvelopeDraft } from "./episode-draft";

/** Creative package for IVORY. Titles and drafts stay unapproved until the owner applies them. */
export const IVORY_CREATIVE_PACKAGE = {
  slug: "ivory",
  titleEn: "IVORY — After Hours",
  titleVi: "IVORY — After Hours",
  titleRu: "IVORY — After Hours",
  titleKo: "IVORY — After Hours",
  titleZh: "IVORY — After Hours",
  subtitleEn: "The secret life of Sisters Flowers",
  subtitleVi: "Bí mật đời sống của Sisters Flowers",
  subtitleRu: "Тайная жизнь Sisters Flowers",
  subtitleKo: "Sisters Flowers의 비밀 생활",
  subtitleZh: "Sisters Flowers 的秘密生活",
  taglineEn: "When the shop closes, life begins.",
  taglineVi: "Khi tiệm đóng cửa, cuộc sống mới bắt đầu.",
  taglineRu: "Когда магазин закрывается, начинается жизнь.",
  taglineKo: "가게가 문을 닫으면 삶이 시작됩니다.",
  taglineZh: "店门关上后，生活才开始。",
  genres: ["Comedy", "Mystery", "Family"],
  durationLabel: "30–45 sec",
  season1ArcEn: "The Secret Admirer",
  season1ArcVi: "Người hâm mộ bí ẩn",
  season1ArcRu: "Тайный поклонник",
  season1ArcKo: "비밀 팬",
  season1ArcZh: "秘密仰慕者",
  worldRulesEn: [
    "The Sisters Flowers shop comes alive only after people leave.",
    "Dialogue is Vietnamese with English subtitles.",
    "Episodes are short vertical films (about 30–45 seconds).",
    "Characters keep a fixed visual identity from owner-selected sheet 03.",
    "Mochi has two costumes: daily (orange bow) and ninja (black with red ribbons).",
  ],
  albertDesignLock: {
    label: "Albert creative design lock — sheet 03",
    sheetFile: "03_a_clean_studio_style_character_model_sheet_collage.png",
    sheetSha256: "29824c7173b3fe4a581a74bfbb3ba94be4741b71acdaa406ead68dd7925aadd3",
    note: "All five character designs are final. Do not propose redesigns or alternatives.",
  },
  episodes: [
    { number: 1, titleEn: "The Black Envelope", titleVi: "Phong bì đen", titleRu: "Чёрный конверт", titleKo: "검은 봉투", titleZh: "黑色信封" },
    { number: 2, titleEn: "Midnight Delivery", titleVi: "Giao hàng nửa đêm", titleRu: "Полночная доставка", titleKo: "자정 배달", titleZh: "午夜配送" },
    { number: 3, titleEn: "Detective Mochi", titleVi: "Thám tử Mochi", titleRu: "Детектив Мочи", titleKo: "탐정 모치", titleZh: "侦探 Mochi" },
    { number: 4, titleEn: "The Forbidden Drawer", titleVi: "Ngăn kéo cấm", titleRu: "Запретный ящик", titleKo: "금지된 서랍", titleZh: "禁忌抽屉" },
    { number: 5, titleEn: "Rosie's Secret", titleVi: "Bí mật của Rosie", titleRu: "Секрет Рози", titleKo: "로지의 비밀", titleZh: "Rosie 的秘密" },
    { number: 6, titleEn: "The Midnight Call", titleVi: "Cuộc gọi nửa đêm", titleRu: "Полночный звонок", titleKo: "자정 전화", titleZh: "午夜来电" },
    { number: 7, titleEn: "Romeo Arrives", titleVi: "Romeo xuất hiện", titleRu: "Прибытие Ромео", titleKo: "로미오 등장", titleZh: "Romeo 到来" },
    { number: 8, titleEn: "Love Goes Pop", titleVi: "Tình yêu nổ bùng", titleRu: "Любовь лопается", titleKo: "사랑이 터지다", titleZh: "爱情破泡" },
    { number: 9, titleEn: "Cookie's Alibi", titleVi: "Bằng chứng ngoại phạm của Cookie", titleRu: "Алиби Куки", titleKo: "쿠키의 알리바이", titleZh: "Cookie 的不在场证明" },
    { number: 10, titleEn: "The Secret Club", titleVi: "Câu lạc bộ bí mật", titleRu: "Тайный клуб", titleKo: "비밀 클럽", titleZh: "秘密俱乐部" },
    { number: 11, titleEn: "Undercover Mochi", titleVi: "Mochi cải trang", titleRu: "Мочи под прикрытием", titleKo: "위장 모치", titleZh: "卧底 Mochi" },
    { number: 12, titleEn: "The Wrong Suspect", titleVi: "Nghi phạm sai", titleRu: "Не тот подозреваемый", titleKo: "잘못된 용의자", titleZh: "错误嫌犯" },
    { number: 13, titleEn: "Dinner for Two", titleVi: "Bữa tối cho hai người", titleRu: "Ужин на двоих", titleKo: "둘만의 저녁", titleZh: "双人晚餐" },
    { number: 14, titleEn: "The Frozen Date", titleVi: "Buổi hẹn đông cứng", titleRu: "Замёрзшее свидание", titleKo: "얼어붙은 데이트", titleZh: "冰冻约会" },
    { number: 15, titleEn: "The Great Escape", titleVi: "Cuộc đào thoát lớn", titleRu: "Большой побег", titleKo: "대탈출", titleZh: "大逃亡" },
    { number: 16, titleEn: "Romeo Returns", titleVi: "Romeo trở lại", titleRu: "Возвращение Ромео", titleKo: "로미오의 귀환", titleZh: "Romeo 归来" },
    { number: 17, titleEn: "Double Trouble", titleVi: "Rắc rối nhân đôi", titleRu: "Двойные неприятности", titleKo: "이중 소동", titleZh: "双重麻烦" },
    { number: 18, titleEn: "Behind the Mirror", titleVi: "Phía sau tấm gương", titleRu: "За зеркалом", titleKo: "거울 뒤", titleZh: "镜子背后" },
    { number: 19, titleEn: "The Mastermind", titleVi: "Kẻ chủ mưu", titleRu: "Организатор", titleKo: "주모자", titleZh: "幕后黑手" },
    { number: 20, titleEn: "Love Hurts", titleVi: "Tình yêu đau", titleRu: "Любовь ранит", titleKo: "사랑은 아프다", titleZh: "爱会受伤" },
  ],
} as const;

export const MISSING_PRIVATE_STARTER_ZIP = "IVORY_S01E01_Production_Starter_v1.zip";

function isGenericEpisodeTitle(title: string, number: number) {
  const padded = String(number).padStart(2, "0");
  return (
    title === `Episode ${padded}`
    || title === `Episode ${number}`
    || title === `Tập ${padded}`
    || title === `第 ${padded} 集`
  );
}

function buildIvoryBibleNotes(existing: string) {
  const packageBlock = [
    "# IVORY — After Hours (creative package)",
    `Subtitle: ${IVORY_CREATIVE_PACKAGE.subtitleEn}`,
    `Tagline: ${IVORY_CREATIVE_PACKAGE.taglineEn}`,
    `Season 1 arc: ${IVORY_CREATIVE_PACKAGE.season1ArcEn}`,
    `Genres: ${IVORY_CREATIVE_PACKAGE.genres.join(", ")}`,
    `Duration: ${IVORY_CREATIVE_PACKAGE.durationLabel}`,
    "",
    "## World rules",
    ...IVORY_CREATIVE_PACKAGE.worldRulesEn.map((rule) => `- ${rule}`),
    "",
    "## Character visual lock",
    `${IVORY_CREATIVE_PACKAGE.albertDesignLock.label}`,
    `Sheet: ${IVORY_CREATIVE_PACKAGE.albertDesignLock.sheetFile}`,
    `SHA-256: ${IVORY_CREATIVE_PACKAGE.albertDesignLock.sheetSha256}`,
    IVORY_CREATIVE_PACKAGE.albertDesignLock.note,
    "",
    "## Cast",
    ...Object.entries(CHARACTER_VISUAL_TRAITS).map(([key, traits]) => (
      `- ${key}: ${traits.character}. Immutable: ${traits.immutable}. Scale ${traits.relativeScale}.`
    )),
  ].join("\n");

  const trimmed = existing.trim();
  if (!trimmed) return packageBlock.slice(0, 8000);
  if (trimmed.includes(IVORY_CREATIVE_PACKAGE.albertDesignLock.sheetSha256)) {
    return trimmed.slice(0, 8000);
  }
  // Preserve any longer owner notes that already exist; append package once.
  return `${trimmed}\n\n---\n${packageBlock}`.slice(0, 8000);
}

function characterNotes(key: keyof typeof CHARACTER_VISUAL_TRAITS) {
  const traits = CHARACTER_VISUAL_TRAITS[key];
  return [
    `Gender: ${traits.gender}`,
    `Character: ${traits.character}`,
    `Colors: ${traits.colors}`,
    `Proportions: ${traits.proportions}`,
    `Clothing: ${traits.clothing}`,
    `Accessories: ${traits.accessories}`,
    `Immutable: ${traits.immutable}`,
    `Relative scale: ${traits.relativeScale}`,
    `Visual lock: ${IVORY_CREATIVE_PACKAGE.albertDesignLock.sheetFile}`,
  ].join("\n");
}

export async function previewIvoryCreativePackage(seriesId: string, staff?: StaffAccess) {
  await requireAnimationStudioEnabled();
  await requireSeriesAccess(seriesId, staff);
  const series = await prisma.animSeries.findUnique({
    where: { id: seriesId },
    include: {
      characters: { orderBy: { key: "asc" } },
      seasons: {
        orderBy: { number: "asc" },
        include: { episodes: { orderBy: { number: "asc" } } },
      },
    },
  });
  if (!series || series.slug !== IVORY_CREATIVE_PACKAGE.slug) {
    throw new AnimationStudioError("not_ivory_series");
  }
  const season = series.seasons[0];
  const episodeChanges = (season?.episodes || []).map((episode) => {
    const planned = IVORY_CREATIVE_PACKAGE.episodes.find((row) => row.number === episode.number);
    return {
      episodeId: episode.id,
      number: episode.number,
      currentTitleEn: episode.titleEn,
      plannedTitleEn: planned?.titleEn || episode.titleEn,
      willUpdate: Boolean(planned && isGenericEpisodeTitle(episode.titleEn, episode.number)),
    };
  });
  const characterUpdates = series.characters
    .filter((row) => row.key in CHARACTER_VISUAL_TRAITS)
    .map((row) => ({
      key: row.key,
      willFillNotes: !row.consistencyNotes || row.consistencyNotes.length < 40,
    }));
  return {
    package: IVORY_CREATIVE_PACKAGE,
    seriesId: series.id,
    currentTitleEn: series.titleEn,
    willUpdateSeriesTitle: series.titleEn !== IVORY_CREATIVE_PACKAGE.titleEn,
    willUpdateBible: !series.bibleNotes.includes(IVORY_CREATIVE_PACKAGE.albertDesignLock.sheetSha256),
    seasonArc: IVORY_CREATIVE_PACKAGE.season1ArcEn,
    episodeChanges,
    updatesEpisodeCount: episodeChanges.filter((row) => row.willUpdate).length,
    characterUpdates,
    blackEnvelopeDraftReady: true,
    missingPrivateZip: MISSING_PRIVATE_STARTER_ZIP,
    notes: [
      "Episode titles stay planned until you apply this package.",
      "The Black Envelope script is imported as a draft and is not auto-approved.",
      "Albert design lock for sheet 03 is recorded; visual media approvals stay separate.",
      `Private starter zip still required for storyboard/animatic import: ${MISSING_PRIVATE_STARTER_ZIP}`,
    ],
  };
}

export async function applyIvoryCreativePackage(input: {
  seriesId: string;
  staffId: string;
  staff?: StaffAccess;
  importBlackEnvelopeDraft?: boolean;
  recordAlbertDesignLock?: boolean;
}) {
  const preview = await previewIvoryCreativePackage(input.seriesId, input.staff);
  const updated = await prisma.$transaction(async (tx) => {
    const series = await tx.animSeries.findUniqueOrThrow({ where: { id: input.seriesId } });
    await tx.animSeries.update({
      where: { id: input.seriesId },
      data: {
        titleEn: IVORY_CREATIVE_PACKAGE.titleEn,
        titleVi: IVORY_CREATIVE_PACKAGE.titleVi,
        titleRu: IVORY_CREATIVE_PACKAGE.titleRu,
        titleKo: IVORY_CREATIVE_PACKAGE.titleKo,
        titleZh: IVORY_CREATIVE_PACKAGE.titleZh,
        synopsisEn: `${IVORY_CREATIVE_PACKAGE.subtitleEn} ${IVORY_CREATIVE_PACKAGE.taglineEn}`,
        synopsisVi: `${IVORY_CREATIVE_PACKAGE.subtitleVi} ${IVORY_CREATIVE_PACKAGE.taglineVi}`,
        synopsisRu: `${IVORY_CREATIVE_PACKAGE.subtitleRu} ${IVORY_CREATIVE_PACKAGE.taglineRu}`,
        synopsisKo: `${IVORY_CREATIVE_PACKAGE.subtitleKo} ${IVORY_CREATIVE_PACKAGE.taglineKo}`,
        synopsisZh: `${IVORY_CREATIVE_PACKAGE.subtitleZh} ${IVORY_CREATIVE_PACKAGE.taglineZh}`,
        bibleNotes: buildIvoryBibleNotes(series.bibleNotes || ""),
      },
    });

    for (const key of Object.keys(CHARACTER_VISUAL_TRAITS) as Array<keyof typeof CHARACTER_VISUAL_TRAITS>) {
      const character = await tx.animCharacter.findUnique({
        where: { seriesId_key: { seriesId: input.seriesId, key } },
      });
      if (!character) continue;
      const notes = characterNotes(key);
      const traits = CHARACTER_VISUAL_TRAITS[key];
      await tx.animCharacter.update({
        where: { id: character.id },
        data: {
          roleNote: character.roleNote?.trim()
            ? character.roleNote
            : `${traits.character}. ${traits.immutable}`,
          consistencyNotes: character.consistencyNotes.includes(IVORY_CREATIVE_PACKAGE.albertDesignLock.sheetFile)
            ? character.consistencyNotes
            : notes,
        },
      });
    }

    const season = await tx.animSeason.findFirst({
      where: { seriesId: input.seriesId, number: 1 },
      include: { episodes: true },
    });
    if (season) {
      await tx.animSeason.update({
        where: { id: season.id },
        data: {
          titleEn: `Season 1 · ${IVORY_CREATIVE_PACKAGE.season1ArcEn}`,
          titleVi: `Mùa 1 · ${IVORY_CREATIVE_PACKAGE.season1ArcVi}`,
          titleRu: `Сезон 1 · ${IVORY_CREATIVE_PACKAGE.season1ArcRu}`,
          titleKo: `시즌 1 · ${IVORY_CREATIVE_PACKAGE.season1ArcKo}`,
          titleZh: `第 1 季 · ${IVORY_CREATIVE_PACKAGE.season1ArcZh}`,
        },
      });
      for (const episode of season.episodes) {
        const planned = IVORY_CREATIVE_PACKAGE.episodes.find((row) => row.number === episode.number);
        if (!planned || !isGenericEpisodeTitle(episode.titleEn, episode.number)) continue;
        await tx.animEpisode.update({
          where: { id: episode.id },
          data: {
            titleEn: planned.titleEn,
            titleVi: planned.titleVi,
            titleRu: planned.titleRu,
            titleKo: planned.titleKo,
            titleZh: planned.titleZh,
          },
        });
      }
    }
    return season?.episodes.find((row) => row.number === 1)?.id || "";
  });

  let draftId = "";
  if (input.importBlackEnvelopeDraft !== false && updated) {
    const draft = await prepareBlackEnvelopeDraft({
      seriesId: input.seriesId,
      episodeId: updated,
      staffId: input.staffId,
      staff: input.staff,
    });
    draftId = draft.id;
  }

  return {
    preview,
    blackEnvelopeDraftId: draftId,
    albertDesignLock: input.recordAlbertDesignLock !== false
      ? IVORY_CREATIVE_PACKAGE.albertDesignLock
      : null,
  };
}

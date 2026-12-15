import inventoryJson from "../../../content/animation/ivory/ivory-s01e01-v17-source-inventory.json";

export type IvoryV17Scene = {
  sceneNumber: number;
  startMs: number;
  durationMs: number;
  url: string;
  filename: string;
};

export const IVORY_V17_INVENTORY = inventoryJson as {
  seriesSlug: string;
  seasonNumber: number;
  episodeNumber: number;
  episodeSlug: string;
  versionNumber: number;
  versionLabel: string;
  primaryLocale: string;
  durationTargetSec: number;
  compose: {
    endpoint: string;
    requestId: string;
    masterUrl: string;
    thumbnailUrl: string;
    filename: string;
  };
  soundtrack: {
    originalMp3: { url: string; filename: string; musicRequestId: string; model: string };
    normalizedWav: {
      url: string;
      filename: string;
      normalizeRequestId: string;
      expectedByteSize: number;
    };
  };
  scenes: IvoryV17Scene[];
  characters: string[];
  publishing: {
    website: string;
    social: {
      captionVi: string | null;
      hashtags: string[] | null;
      proposedPremiereAt: string | null;
      pinnedCommentVi: string | null;
      status: string;
    };
  };
};

export const IVORY_V17_STORAGE = {
  master: `private/animation/series/ivory/seasons/season-01/episodes/s01e01/masters/${IVORY_V17_INVENTORY.compose.filename}`,
  thumbnail: "private/animation/series/ivory/seasons/season-01/episodes/s01e01/posters/ivory-s01e01-v17-first-frame.jpg",
  originalMp3: `private/animation/series/ivory/seasons/season-01/episodes/s01e01/audio/${IVORY_V17_INVENTORY.soundtrack.originalMp3.filename}`,
  normalizedWav: `private/animation/series/ivory/seasons/season-01/episodes/s01e01/audio/${IVORY_V17_INVENTORY.soundtrack.normalizedWav.filename}`,
  scene: (sceneNumber: number, filename: string) =>
    `private/animation/series/ivory/seasons/season-01/episodes/s01e01/scenes/${String(sceneNumber).padStart(2, "0")}-${filename}`,
} as const;

export const IVORY_V17_TITLES = {
  en: "The Black Envelope",
  vi: "Phong bì đen",
  ru: "Чёрный конверт",
  ko: "검은 봉투",
  zh: "黑色信封",
} as const;

export const IVORY_V17_SEASON_TITLES = {
  en: "The Secret Admirer",
  vi: "Người hâm mộ bí mật",
  ru: "Тайный поклонник",
  ko: "비밀 팬",
  zh: "秘密倾慕者",
} as const;

import type { Locale } from "@/i18n/config";

// Content-versioned paths prevent a client cache from retaining the old matte.
export const IVORY_GREETING_POSTER = "/brand/ivory-avatar-poster-ba5b3197.webp";
export const IVORY_GREETING_ANIMATION = "/brand/ivory-avatar-loop-5ded8928.webp";
export const IVORY_GREETING_DURATION_MS = 4494;
export const IVORY_GREETING_PIXELS = 112;

/** Motion is disabled for users who prefer less movement or save data, and never
 * requested by a background/hidden page. Server rendering always uses the poster. */
export function canPlayIvoryGreeting(input: {
  reduceMotion: boolean;
  saveData?: boolean;
  visible: boolean;
}): boolean {
  return input.visible && !input.reduceMotion && !input.saveData;
}

export const ivoryGreetingControls = {
  vi: { play: "Phát hoạt ảnh Ivory", pause: "Tạm dừng hoạt ảnh Ivory" },
  en: { play: "Play Ivory animation", pause: "Pause Ivory animation" },
  ru: { play: "Воспроизвести анимацию Ivory", pause: "Приостановить анимацию Ivory" },
  ko: { play: "Ivory 애니메이션 재생", pause: "Ivory 애니메이션 일시 정지" },
  zh: { play: "播放 Ivory 动画", pause: "暂停 Ivory 动画" },
} satisfies Record<Locale, { play: string; pause: string }>;

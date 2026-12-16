import type { Locale } from "@/i18n/config";

/** Sisters Flowers — Da Nang Attraction listing on TripAdvisor. */
export const TRIPADVISOR_LOCATION_ID = "34874944";

/** Widget generator `uniq` — keep in sync with the embed container id. */
export const TRIPADVISOR_WIDGET_UNIQ = "382";

/** Canonical Sisters Flowers Da Nang listing (always HTTPS). */
export const TRIPADVISOR_ATTRACTION_URL =
  "https://www.tripadvisor.com/Attraction_Review-g298085-d34874944-Reviews-Sisters_Flowers-Da_Nang.html";

/** Print / scan QR asset — encodes {@link TRIPADVISOR_ATTRACTION_URL}. */
export const TRIPADVISOR_QR_SRC = "/brand/tripadvisor-sf-qr.png";

/**
 * TripAdvisor widget `lang` codes (ISO 639-1 + region).
 * Matches our five storefront locales so chrome like “reviews” follows the UI.
 */
export const tripAdvisorLangByLocale: Record<Locale, string> = {
  vi: "vi_VN",
  en: "en_US",
  ru: "ru_RU",
  ko: "ko_KR",
  zh: "zh_CN",
};

export function tripAdvisorWidgetEmbedSrc(locale: Locale): string {
  const lang = tripAdvisorLangByLocale[locale];
  const params = new URLSearchParams({
    uniq: TRIPADVISOR_WIDGET_UNIQ,
    locationId: TRIPADVISOR_LOCATION_ID,
    lang,
    border: "true",
    shadow: "true",
    backgroundColor: "white",
    display_version: "2",
  });
  // WidgetEmbed avoids jscache `document.write`, which breaks after React hydrate.
  return `https://www.tripadvisor.com/WidgetEmbed-cdsratingsonlynarrow?${params.toString()}`;
}

/**
 * TripAdvisor’s injected badge links the owl logo to tripadvisor.com home.
 * Force every tripadvisor.com anchor inside the widget to our listing.
 */
export function rewriteTripAdvisorWidgetLinks(root: ParentNode): void {
  root.querySelectorAll("a[href]").forEach((node) => {
    const a = node as HTMLAnchorElement;
    const href = a.getAttribute("href") || "";
    if (!/tripadvisor\.com/i.test(href)) return;
    a.setAttribute("href", TRIPADVISOR_ATTRACTION_URL);
    a.setAttribute("target", "_blank");
    a.setAttribute("rel", "noopener noreferrer");
    a.removeAttribute("onclick");
  });
}

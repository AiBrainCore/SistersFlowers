import { formatVnd } from "@/data/products";
import type { Locale } from "@/i18n/config";
import { isLocale } from "@/i18n/config";
import { getCityBySlug } from "@/lib/locations";
import { listPublishedProducts } from "@/lib/products";
import { pickLocaleText } from "@/lib/locale-text";
import { getDeliveryEngineSettings } from "@/lib/delivery-engine/settings";
import { PUBLIC_SITE_ORIGIN } from "@/lib/seo";
import { ivoryCityName, ivoryCopy } from "./copy";
import {
  detectIvoryIntent,
  ivorySearchQuery,
  parseIvoryBudget,
} from "./intent";
import type { IvoryCity, IvoryProductHit } from "./types";

function localeOf(value: string): Locale {
  return isLocale(value) ? value : "vi";
}

function fill(template: string, vars: Record<string, string>) {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? "");
}

export async function searchIvoryProducts(input: {
  locale: Locale;
  city: IvoryCity;
  text: string;
  absoluteLinks?: boolean;
}): Promise<IvoryProductHit[]> {
  const city = await getCityBySlug(input.city);
  const budget = parseIvoryBudget(input.text);
  const q = ivorySearchQuery(input.text);
  const load = (query?: string) =>
    listPublishedProducts({
      cityId: city?.id,
      citySlug: input.city,
      q: query || undefined,
      maxPrice: budget,
      sort: "featured",
    });
  let products = await load(q || undefined);
  if (products.length === 0 && q) products = await load();
  const pool = products.filter((product) => product.published !== false && product.price > 0);
  const limited = (budget ? pool.filter((product) => product.price <= budget) : pool).slice(0, 3);
  return limited.map((product) => ({
    slug: product.slug,
    name: pickLocaleText(product.names, input.locale),
    priceVnd: product.price,
    url: input.absoluteLinks
      ? `${PUBLIC_SITE_ORIGIN}/${input.locale}/shop/${product.slug}`
      : `/${input.locale}/shop/${product.slug}`,
  }));
}

export async function buildIvoryReply(input: {
  locale: string;
  city: IvoryCity;
  text: string;
  absoluteLinks?: boolean;
}): Promise<{ intent: ReturnType<typeof detectIvoryIntent>; body: string; handoff: boolean }> {
  const locale = localeOf(input.locale);
  const copy = ivoryCopy[locale];
  const cityName = ivoryCityName(locale, input.city);
  const intent = detectIvoryIntent(input.text);

  if (intent === "handoff") {
    return { intent, body: copy.handoff, handoff: true };
  }
  if (intent === "greeting") {
    return { intent, body: copy.greeting, handoff: false };
  }
  if (intent === "delivery") {
    const settings = await getDeliveryEngineSettings();
    const km = String(Math.round(settings.baseDistanceMeters / 1000));
    const body = fill(copy.delivery, {
      city: cityName,
      km,
      base: formatVnd(settings.baseFeeVnd, locale),
      extra: formatVnd(settings.additionalKmFeeVnd, locale),
      freeFrom: formatVnd(settings.freeDeliveryThresholdVnd, locale),
    });
    return { intent, body, handoff: false };
  }
  if (intent === "catalog") {
    const hits = await searchIvoryProducts({
      locale,
      city: input.city,
      text: input.text,
      absoluteLinks: input.absoluteLinks,
    });
    if (hits.length === 0) {
      return {
        intent,
        body: fill(copy.catalogEmpty, { city: cityName }),
        handoff: false,
      };
    }
    const lines = hits.map(
      (hit) => `• ${hit.name} — ${formatVnd(hit.priceVnd, locale)}\n${hit.url}`,
    );
    return {
      intent,
      body: `${fill(copy.catalogIntro, { city: cityName })}\n${lines.join("\n")}`,
      handoff: false,
    };
  }
  return { intent, body: copy.unknown, handoff: false };
}

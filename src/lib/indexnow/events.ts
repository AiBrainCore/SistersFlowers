import { isPublicWorkshopStatus } from "@/lib/workshops/types";
import {
  journalUrls,
  localeUrls,
  productUrls,
  shopHubListingUrls,
  shopListingUrls,
  workshopUrls,
} from "@/lib/indexnow/urls";

export function productChangeUrls(input: {
  kind: "create" | "update" | "delete" | "price";
  slug: string;
  previousSlug?: string | null;
  published: boolean;
  previouslyPublished?: boolean;
}): string[] {
  const wasPublic = Boolean(input.previouslyPublished);
  const isPublic = input.published;
  if (input.kind === "delete") {
    if (!wasPublic && !isPublic) return [];
    return [...productUrls(input.slug), ...shopListingUrls()];
  }
  if (input.kind === "price") {
    if (!isPublic) return [];
    return [...productUrls(input.slug), ...shopHubListingUrls()];
  }
  if (!isPublic && !wasPublic) return [];

  const urls: string[] = [];
  if (isPublic) urls.push(...productUrls(input.slug), ...shopListingUrls());
  if (!isPublic && wasPublic) {
    urls.push(...productUrls(input.previousSlug || input.slug), ...shopListingUrls());
  }
  if (
    input.previousSlug &&
    input.previousSlug !== input.slug &&
    (wasPublic || isPublic)
  ) {
    urls.push(...productUrls(input.previousSlug));
  }
  return urls;
}

export function journalChangeUrls(input: {
  kind: "save" | "delete";
  slug: string;
  previousSlug?: string | null;
  published: boolean;
  previouslyPublished?: boolean;
}): string[] {
  const wasPublic = Boolean(input.previouslyPublished);
  if (input.kind === "delete") {
    if (!wasPublic && !input.published) return [];
    return [...journalUrls(input.slug), ...localeUrls("/journal")];
  }
  if (!input.published && !wasPublic) return [];
  const urls: string[] = [];
  if (input.published) urls.push(...journalUrls(input.slug), ...localeUrls("/journal"));
  if (!input.published && wasPublic) {
    urls.push(
      ...journalUrls(input.previousSlug || input.slug),
      ...localeUrls("/journal"),
    );
  }
  if (
    input.previousSlug &&
    input.previousSlug !== input.slug &&
    (wasPublic || input.published)
  ) {
    urls.push(...journalUrls(input.previousSlug));
  }
  return urls;
}

export function workshopChangeUrls(input: {
  kind: "save" | "delete";
  slug: string;
  previousSlug?: string | null;
  status: string;
  previousStatus?: string | null;
}): string[] {
  const nowPublic = isPublicWorkshopStatus(input.status);
  const wasPublic = input.previousStatus
    ? isPublicWorkshopStatus(input.previousStatus)
    : false;
  if (input.kind === "delete") {
    if (!wasPublic && !nowPublic) return [];
    return [...workshopUrls(input.slug), ...localeUrls("/workshops")];
  }
  if (!nowPublic && !wasPublic) return [];
  const urls: string[] = [];
  if (nowPublic) urls.push(...workshopUrls(input.slug), ...localeUrls("/workshops"));
  if (!nowPublic && wasPublic) {
    urls.push(
      ...workshopUrls(input.previousSlug || input.slug),
      ...localeUrls("/workshops"),
    );
  }
  if (
    input.previousSlug &&
    input.previousSlug !== input.slug &&
    (wasPublic || nowPublic)
  ) {
    urls.push(...workshopUrls(input.previousSlug));
  }
  return urls;
}

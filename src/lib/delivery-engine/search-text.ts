export const AUTOCOMPLETE_MIN_CHARS = 5;
export const AUTOCOMPLETE_DEBOUNCE_MS = 800;

/** Collapse spaces and drop punctuation-only edits before deciding to search. */
export function normalizeSearchText(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

export function meaningfulSearchLength(value: string) {
  return normalizeSearchText(value).replace(/[^\p{L}\p{N}]/gu, "").length;
}

export function shouldSearchAddress(value: string) {
  return meaningfulSearchLength(value) >= AUTOCOMPLETE_MIN_CHARS;
}

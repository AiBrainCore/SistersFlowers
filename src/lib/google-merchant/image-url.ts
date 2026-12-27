const SIGNED_PARAMS = new Set([
  "token",
  "signature",
  "sig",
  "expires",
  "x-amz-signature",
  "x-amz-credential",
  "x-amz-expires",
  "x-goog-signature",
  "x-goog-credential",
  "x-goog-expires",
]);

/** Static checks only; never changes product identifiers or image files. */
export function merchantImageUrlIssue(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return "invalid_url";
  }
  if (url.protocol !== "https:") return "not_https";
  if (url.username || url.password) return "credentials_in_url";
  const host = url.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host === "[::1]" ||
    /^(127\.|10\.|0\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(
      host,
    )
  ) {
    return "non_public_host";
  }
  if (/^\/(?:(?:vi|en|ru|ko|zh)\/)?https?:/i.test(url.pathname)) {
    return "doubled_origin";
  }
  if (
    /\/storage\/v1\/object\/(?:sign|authenticated)\//i.test(url.pathname) ||
    [...url.searchParams.keys()].some((key) =>
      SIGNED_PARAMS.has(key.toLowerCase()),
    )
  ) {
    return "signed_or_private_url";
  }
  return null;
}

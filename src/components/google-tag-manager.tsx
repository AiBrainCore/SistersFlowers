import { GTM_ID, gtmBootstrapScript, isGtmEnabled } from "@/lib/gtm";

/** Consent defaults are installed before any Google network request.
 * GTM loads at idle only after valid analytics consent.
 * No noscript iframe: it bypasses JavaScript-based consent.
 */
export function GoogleTagManagerHead() {
  if (!isGtmEnabled()) return null;
  return <script dangerouslySetInnerHTML={{ __html: gtmBootstrapScript(GTM_ID) }} />;
}

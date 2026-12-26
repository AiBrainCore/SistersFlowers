import { GTM_ID, gtmBootstrapScript, isGtmEnabled } from "@/lib/gtm";

/**
 * GTM is deferred until idle/load so it does not compete with LCP on Slow 4G.
 * The inline bootstrap still exposes dataLayer + the GTM id for install checks;
 * the network fetch of gtm.js is delayed on purpose for PageSpeed.
 *
 * Place `<GoogleTagManagerHead />` inside root `<head>` and
 * `<GoogleTagManagerBody />` at the start of `<body>`.
 */
export function GoogleTagManagerHead() {
  if (!isGtmEnabled()) return null;

  return (
    <script
      dangerouslySetInnerHTML={{
        __html: gtmBootstrapScript(GTM_ID),
      }}
    />
  );
}

export function GoogleTagManagerBody() {
  if (!isGtmEnabled()) return null;

  return (
    <noscript>
      <iframe
        src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
        height={0}
        width={0}
        style={{ display: "none", visibility: "hidden" }}
        title="Google Tag Manager"
      />
    </noscript>
  );
}

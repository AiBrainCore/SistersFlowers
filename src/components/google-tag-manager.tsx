import { GTM_ID, isGtmEnabled } from "@/lib/gtm";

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
        __html: `
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
(function(w,d,s,l,i){
  w[l]=w[l]||[];
  w[l].push({'gtm.start': new Date().getTime(),event:'gtm.js'});
  function load(){
    var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';
    j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;
    f.parentNode.insertBefore(j,f);
  }
  if (w.requestIdleCallback) {
    w.requestIdleCallback(load, { timeout: 4500 });
  } else {
    w.addEventListener('load', function () { setTimeout(load, 2500); });
  }
})(window,document,'script','dataLayer','${GTM_ID}');
`,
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

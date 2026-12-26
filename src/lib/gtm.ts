/**
 * Google Tag Manager container for Sisters Flowers.
 * Set NEXT_PUBLIC_GTM_ID="" to disable (e.g. local). Unset → default container.
 */
const raw = process.env.NEXT_PUBLIC_GTM_ID;

export const GTM_ID =
  raw === undefined ? "GTM-W8CLFD5Z" : raw.trim();

export function isGtmEnabled() {
  return Boolean(GTM_ID);
}

/** Separate from the session cookie: opt-in for a dedicated staff browser. */
export const INTERNAL_ANALYTICS_COOKIE = "sf_internal_analytics";
export const INTERNAL_ANALYTICS_MAX_AGE = 60 * 60 * 24 * 365;

export function isAdminAnalyticsPath(pathname: string | null | undefined) {
  return pathname === "/admin" || Boolean(pathname?.startsWith("/admin/"));
}

export function excludeAnalyticsOnRequest(input: {
  pathname?: string | null;
  hasStaffSession: boolean;
  internalDevice?: string;
}) {
  return (
    isAdminAnalyticsPath(input.pathname) ||
    input.hasStaffSession ||
    input.internalDevice === "1"
  );
}

export function excludeAnalyticsInBrowser(pathname: string, cookieHeader: string) {
  return (
    isAdminAnalyticsPath(pathname) ||
    cookieHeader.split(";").some((part) => {
      const cookie = part.trim();
      return cookie === "sf_staff=1" || cookie === `${INTERNAL_ANALYTICS_COOKIE}=1`;
    })
  );
}

/** An early guard and another check immediately before the deferred download. */
export function gtmBootstrapScript(id: string) {
  return `
(function(w,d,s,l,i){
  function excluded(){
    var p=w.location.pathname;
    return p==='/admin'||p.indexOf('/admin/')===0||d.cookie.split(';').some(function(part){
      var cookie=part.trim();
      return cookie==='sf_staff=1'||cookie==='${INTERNAL_ANALYTICS_COOKIE}=1';
    });
  }
  if(excluded())return;
  w[l]=w[l]||[];
  w.gtag=function(){w[l].push(arguments);};
  w.gtag('js', new Date());
  w[l].push({'gtm.start': new Date().getTime(),event:'gtm.js'});
  function load(){
    if(excluded())return;
    var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';
    j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;
    f.parentNode.insertBefore(j,f);
  }
  if (w.requestIdleCallback) {
    w.requestIdleCallback(load, { timeout: 4500 });
  } else {
    w.addEventListener('load', function () { setTimeout(load, 2500); });
  }
})(window,document,'script','dataLayer',${JSON.stringify(id)});
`;
}

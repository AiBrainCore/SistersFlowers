import { CONSENT_COOKIE, CONSENT_EVENT, CONSENT_MAX_AGE } from "@/lib/cookie-consent";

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
  function isAdminPath(path){
    return path==='/admin'||path.indexOf('/admin/')===0;
  }
  function excluded(){
    return isAdminPath(w.location.pathname)||d.cookie.split(';').some(function(part){
      var cookie=part.trim();
      return cookie==='sf_staff=1'||cookie==='${INTERNAL_ANALYTICS_COOKIE}=1';
    });
  }
  function reloadForInternalNavigation(url){
    var target;
    try { target=new URL(url,w.location.href); } catch (_) { return false; }
    return target.origin===w.location.origin&&(excluded()||isAdminPath(target.pathname));
  }
  if(w.history&&!w.__sfAnalyticsNavigationGuard){
    ['pushState','replaceState'].forEach(function(method){
      var original=w.history[method];
      if(typeof original!=='function')return;
      w.history[method]=function(state,title,url){
        if(url!=null&&reloadForInternalNavigation(url)){
          w.location.assign(new URL(url,w.location.href).href);
          return;
        }
        return original.apply(this,arguments);
      };
    });
    w.addEventListener('popstate',function(event){
      if(!excluded())return;
      if(event&&event.stopImmediatePropagation)event.stopImmediatePropagation();
      w.location.reload();
    },true);
    w.__sfAnalyticsNavigationGuard=true;
  }
  if(excluded())return;
  function choice(){
    var name='${CONSENT_COOKIE}=';
    var part=d.cookie.split(';').map(function(p){return p.trim();}).find(function(p){return p.indexOf(name)===0;});
    var match=part&&/^v1\\.([01])\\.([01])\\.(\\d{1,12})$/.exec(part.slice(name.length));
    var at=match&&Number(match[3])*1000, now=Date.now();
    if(!match||!Number.isSafeInteger(at)||at>now+60000||now-at>=${CONSENT_MAX_AGE}*1000)return {analytics:false,advertising:false};
    return {analytics:match[1]==='1',advertising:match[2]==='1'};
  }
  function settings(c){
    return {analytics_storage:c.analytics?'granted':'denied',
      ad_storage:c.advertising?'granted':'denied',
      ad_user_data:c.advertising?'granted':'denied',
      ad_personalization:c.advertising?'granted':'denied'};
  }
  w[l]=w[l]||[];
  w.gtag=function(){w[l].push(arguments);};
  w.gtag('consent','default',settings({analytics:false,advertising:false}));
  w.gtag('set','ads_data_redaction',true);
  w.gtag('set','url_passthrough',false);
  var applied=choice(),loaded=false,scheduled=false,initialized=false;
  w.gtag('consent','update',settings(applied));
  function load(){
    scheduled=false;
    // Current published container only has GA4 destinations. Advertising-only
    // preference must not start GA4. Any future custom marketing tags must be
    // gated on ad consent in GTM, not just rely on Google defaults.
    if(excluded()||loaded||!choice().analytics)return;
    loaded=true;
    var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';
    j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;
    f.parentNode.insertBefore(j,f);
  }
  function schedule(){
    if(scheduled||loaded||excluded()||!choice().analytics)return;
    scheduled=true;
    if(!initialized){
      initialized=true;
      w.gtag('js',new Date());
      w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});
    }
    if(w.requestIdleCallback)w.requestIdleCallback(load,{timeout:4500});
    else if(d.readyState==='complete')w.setTimeout(load,0);
    else w.addEventListener('load',function(){w.setTimeout(load,2500);},{once:true});
  }
  function sync(event){
    if(excluded())return;
    var next=choice();
    if(next.analytics===applied.analytics&&next.advertising===applied.advertising)return;
    var revoked=(applied.analytics&&!next.analytics)||(applied.advertising&&!next.advertising);
    applied=next;
    w.gtag('consent','update',settings(next));
    // Google tags already present cannot be fully unloaded. Reload on withdrawal
    // after the denied signal so the next document contains no disallowed tags.
    if(revoked&&initialized&&event&&event.type==='focus'){w.location.reload();return;}
    schedule();
  }
  w.addEventListener('${CONSENT_EVENT}',sync);
  w.addEventListener('focus',sync);
  schedule();
})(window,document,'script','dataLayer',${JSON.stringify(id)});
`;
}

/** Zalo mobile share links used by the official share button SDK. */
export function zaloBillShareHref(userAgent: string, billUrl: string) {
  const encoded = encodeURIComponent(billUrl);
  const ua = userAgent || "";
  if (/android/i.test(ua)) {
    return `intent://zaloapp.com/#Intent;action=android.intent.action.SEND;type=text/plain;S.android.intent.extra.SUBJECT=;S.android.intent.extra.TEXT=${encoded};B.hidePostFeed=false;B.backToSource=true;end`;
  }
  if (/iphone|ipad|ipod/i.test(ua)) {
    return `zaloshareext://shareext?url=${encoded}&type=8&version=1`;
  }
  return `https://zalo.me/share?url=${encoded}`;
}

export function zaloShareOpensApp(href: string) {
  return href.startsWith("intent:") || href.startsWith("zaloshareext:");
}

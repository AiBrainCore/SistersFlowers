"use client";

import { zaloBillShareHref, zaloShareOpensApp } from "@/lib/payments/zalo-share";

export function AdminZaloShareButton({ billUrl }: { billUrl: string }) {
  const fallback = `https://zalo.me/share?url=${encodeURIComponent(billUrl)}`;

  return (
    <a
      className="admin-btn admin-btn-sm"
      href={fallback}
      onClick={(event) => {
        const href = zaloBillShareHref(navigator.userAgent, billUrl);
        if (!zaloShareOpensApp(href)) return;
        event.preventDefault();
        window.location.href = href;
      }}
    >
      Zalo
    </a>
  );
}

import { locales } from "@/i18n/config";
import { PUBLIC_SITE_ORIGIN } from "@/lib/seo";

export const dynamic = "force-dynamic";

/**
 * Explicit text robots.txt.
 * Content-Signal is emitted as plain text (not via Next.js MetadataRoute.Robots).
 * Do not add a separate Googlebot Allow:/ group — it would override * Disallows.
 * Sitemap always points at the public origin (never localhost).
 */
export function GET() {
  const privatePaths = [
    "/account",
    "/checkout",
    "/unsubscribe",
  ];

  // Legacy home URLs now 308 directly to their locale home. Crawlers must
  // be allowed to visit them to discover the redirect.
  const localeDisallows = locales.flatMap((locale) =>
    privatePaths.map((path) => `Disallow: /${locale}${path}`),
  );

  const body = `# Sisters Flowers
User-agent: *
Allow: /

Disallow: /admin
Disallow: /api
Disallow: /voucher
${localeDisallows.join("\n")}

# Public content usage permissions
Content-Signal: search=yes, ai-input=yes, ai-train=yes

Sitemap: ${PUBLIC_SITE_ORIGIN}/sitemap.xml
`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}

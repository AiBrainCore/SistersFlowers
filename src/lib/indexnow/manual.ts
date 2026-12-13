import { locales } from "@/i18n/config";
import { prisma } from "@/lib/db";
import { isPublicWorkshopStatus } from "@/lib/workshops/types";
import { normalizeIndexNowUrls } from "@/lib/indexnow/urls";

/** Manual submissions may include only currently public indexable URLs. */
export async function filterManualIndexNowUrls(input: string[]) {
  const urls = normalizeIndexNowUrls(input);
  const allowed: string[] = [];

  for (const url of urls) {
    const path = new URL(url).pathname;
    const locale = locales.find(
      (item) => path === `/${item}` || path.startsWith(`/${item}/`),
    );
    if (!locale) continue;
    const rest = path.slice(locale.length + 1);
    const product = /^\/shop\/([^/]+)$/.exec(rest);
    if (product) {
      const row = await prisma.product.findUnique({
        where: { slug: decodeURIComponent(product[1]) },
        select: { published: true },
      });
      if (row?.published) allowed.push(url);
      continue;
    }
    const journal = /^\/journal\/([^/]+)$/.exec(rest);
    if (journal) {
      const row = await prisma.journalPost.findUnique({
        where: { slug: decodeURIComponent(journal[1]) },
        select: { published: true },
      });
      if (row?.published) allowed.push(url);
      continue;
    }
    const workshop = /^\/workshops\/([^/]+)$/.exec(rest);
    if (workshop) {
      const row = await prisma.workshop.findUnique({
        where: { slug: decodeURIComponent(workshop[1]) },
        select: { status: true },
      });
      if (row && isPublicWorkshopStatus(row.status)) allowed.push(url);
      continue;
    }
    allowed.push(url);
  }

  return allowed;
}

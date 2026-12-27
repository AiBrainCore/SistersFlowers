import type { Prisma, PrismaClient } from "@prisma/client";
import type { InvoiceLine } from "./tax";
import { PRODUCT_SIZES } from "@/lib/product-sizes";

type Db = Prisma.TransactionClient | PrismaClient;

export type NamedOrderItem = {
  slug: string;
  name: string;
  nameVi?: string | null;
  kind?: string | null;
  size?: string | null;
};

const clean = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;

export function vietnameseWorkshopName(title: unknown, packageName: unknown): string | null {
  const vi = (value: unknown) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? clean((value as Record<string, unknown>).vi)
      : null;
  const a = vi(title);
  const b = vi(packageName);
  return a && b ? `${a} · ${b}` : null;
}

function withVietnameseSize(name: string | null, size?: string | null): string | null {
  if (!name) return null;
  if (!size) return name;
  const label = size === "grand" ? "Grand / XL" : PRODUCT_SIZES.find((s) => s.id === size)?.labelVi;
  return label ? `${name} · ${label}` : null;
}

/**
 * Resolve invoice names without changing stored orders.
 * Saved snapshots always win. Legacy items use catalog identifiers only.
 */
export async function resolveVietnameseItemNames<T extends NamedOrderItem>(
  db: Db,
  items: T[],
): Promise<Array<T & { nameVi: string | null }>> {
  const missing = items.filter((item) => !clean(item.nameVi));
  if (!missing.length) return items.map((item) => ({ ...item, nameVi: clean(item.nameVi) }));

  const productItems = missing.filter((i) => !i.kind || i.kind === "product");
  const addonItems = missing.filter((i) => i.kind === "addon" || i.kind === "partner");
  const workshopItems = missing.filter((i) => i.kind === "workshop");
  const studioItems = missing.filter((i) => i.kind === "studio");

  const productKeys = [...new Set(productItems.map((i) => i.slug))];
  const studioNames = [...new Set(studioItems.map((i) => i.name.trim()).filter(Boolean))];

  const products = productKeys.length || studioNames.length
    ? await db.product.findMany({
        where: {
          OR: [
            ...(productKeys.length ? [{ slug: { in: productKeys } }, { id: { in: productKeys } }, { sku: { in: productKeys } }] : []),
            ...(studioNames.length ? [{ sku: { in: studioNames } }] : []),
          ],
        },
        select: { id: true, slug: true, sku: true, nameVi: true },
      })
    : [];
  const addons = addonItems.length
    ? await db.addon.findMany({
        where: { slug: { in: addonItems.map((i) => i.slug) } },
        select: { slug: true, nameVi: true },
      })
    : [];

  const workshopSlugs = workshopItems.flatMap((i) => {
    const parts = i.slug.split(":");
    return parts.length === 3 && parts[0] === "workshop" ? [parts[1]] : [];
  });
  const workshops = workshopSlugs.length
    ? await db.workshop.findMany({
        where: { slug: { in: workshopSlugs } },
        select: { slug: true, title: true, packages: { select: { slug: true, name: true } } },
      })
    : [];

  return items.map((item) => {
    const saved = clean(item.nameVi);
    if (saved) return { ...item, nameVi: saved };
    let nameVi: string | null = null;
    if (!item.kind || item.kind === "product") {
      // The checkout stores the catalog slug. ID and SKU support older records.
      const bySlug = products.find((p) => p.slug === item.slug);
      if (bySlug) {
        nameVi = withVietnameseSize(clean(bySlug.nameVi), item.size);
      } else {
        const matches = products.filter((p) => p.id === item.slug || p.sku === item.slug);
        if (matches.length === 1) nameVi = withVietnameseSize(clean(matches[0].nameVi), item.size);
      }
    } else if (item.kind === "addon" || item.kind === "partner") {
      nameVi = clean(addons.find((a) => a.slug === item.slug)?.nameVi);
    } else if (item.kind === "workshop") {
      const [prefix, workshopSlug, packageSlug, ...rest] = item.slug.split(":");
      if (prefix === "workshop" && !rest.length) {
        const workshop = workshops.find((w) => w.slug === workshopSlug);
        const pkg = workshop?.packages.find((p) => p.slug === packageSlug);
        if (workshop && pkg) nameVi = vietnameseWorkshopName(workshop.title, pkg.name);
      }
    } else if (item.kind === "studio") {
      // Staff-created custom lines are linked only when the entry is an exact catalog SKU.
      const text = item.name.trim();
      const matches = products.filter((p) => p.sku === text);
      if (matches.length === 1) nameVi = clean(matches[0].nameVi);
    }
    return { ...item, nameVi };
  });
}

type CorrectionOrderItem = NamedOrderItem & { kind: string; price?: number; qty?: number };

function lineMatchesItem(line: InvoiceLine, item: CorrectionOrderItem): boolean {
  if (line.slug !== item.slug) return false;
  if (line.category === "partner") return item.kind === "partner";
  if (item.kind === "partner" || line.category === "delivery") return false;
  return true;
}

function frozenVietnameseName(line: InvoiceLine): string | null {
  if (line.category === "delivery" && line.slug === "delivery" && line.name === "Phí giao hàng") {
    return line.name;
  }
  return line.nameLanguage === "vi" && !line.nameNeedsReview ? clean(line.name) : null;
}

/** Pair original invoice lines with order items, preserving duplicate products and sizes. */
function pairLines(originalLines: InvoiceLine[], items: CorrectionOrderItem[]) {
  const used = new Set<number>();
  return originalLines.map((line, index) => {
    if (line.category === "delivery") return -1;
    const exact = (item: CorrectionOrderItem) =>
      lineMatchesItem(line, item) &&
      (item.price === undefined || item.price === line.unitPrice) &&
      (item.qty === undefined || item.qty === line.quantity);
    if (index < items.length && !used.has(index) && exact(items[index])) {
      used.add(index);
      return index;
    }
    const sameValues = items.findIndex((item, i) => !used.has(i) && exact(item));
    if (sameValues >= 0) {
      used.add(sameValues);
      return sameValues;
    }
    if (index < items.length && !used.has(index) && lineMatchesItem(line, items[index])) {
      used.add(index);
      return index;
    }
    const found = items.findIndex((item, i) => !used.has(i) && lineMatchesItem(line, item));
    if (found >= 0) used.add(found);
    return found;
  });
}

export async function resolveCorrectionNames<T extends CorrectionOrderItem>(
  db: Db,
  items: T[],
  originalLines: InvoiceLine[],
) {
  const resolved = await resolveVietnameseItemNames(db, items);
  const pairs = pairLines(originalLines, items);
  const originalNames: Array<string | null> = [];

  for (let i = 0; i < originalLines.length; i++) {
    const line = originalLines[i];
    const frozen = frozenVietnameseName(line);
    if (frozen) {
      originalNames.push(frozen);
      continue;
    }
    const pair = pairs[i];
    if (pair >= 0) {
      originalNames.push(resolved[pair].nameVi);
      continue;
    }
    // The original item may no longer be present on the order. Use only its stored identifier.
    let name: string | null = null;
    if (line.category === "partner") {
      name = (await resolveVietnameseItemNames(db, [{ slug: line.slug, name: "", kind: "partner" }]))[0].nameVi;
    } else if (line.slug.startsWith("workshop:")) {
      name = (await resolveVietnameseItemNames(db, [{ slug: line.slug, name: "", kind: "workshop" }]))[0].nameVi;
    } else if (line.category === "product" && !line.slug.startsWith("studio-line-")) {
      const candidates = await resolveVietnameseItemNames(db, [
        { slug: line.slug, name: "", kind: "product" },
        { slug: line.slug, name: "", kind: "addon" },
      ]);
      const found = candidates.map((c) => c.nameVi).filter((n): n is string => Boolean(n));
      if (found.length === 1) name = found[0];
    }
    originalNames.push(name);
  }

  // Preserve Vietnamese names already recorded on the original invoice.
  const replacementItems = resolved.map((item) => ({ ...item }));
  pairs.forEach((pair, i) => {
    if (pair < 0) return;
    const frozen = frozenVietnameseName(originalLines[i]);
    // A current saved snapshot includes any later clarification of the order item.
    if (frozen && !clean(items[pair].nameVi)) replacementItems[pair].nameVi = frozen;
  });

  const missing = originalNames.length === 0 || originalNames.some((n) => !n);
  const adjustmentName = missing
    ? ""
    : `Điều chỉnh hóa đơn: ${[...new Set(originalNames)].join("; ")}`;

  return {
    replacementItems,
    adjustmentName: adjustmentName.length > 500
      ? "Điều chỉnh hóa đơn"
      : adjustmentName,
    adjustmentNeedsReview: missing,
  };
}

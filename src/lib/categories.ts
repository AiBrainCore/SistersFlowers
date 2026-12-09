import { unstable_cache } from "next/cache";
import { cache } from "react";
import { prisma } from "@/lib/db";
import {
  FEATURED_CATEGORY_SLUGS,
  type CategoryPublic,
} from "@/lib/category-constants";
import { SHOP_CATEGORIES_TAG } from "@/lib/shop-cache";

export type { CategoryPublic };
export { FEATURED_CATEGORY_SLUGS };

export const DEFAULT_CATEGORIES = [
  { slug: "christmas", nameEn: "Christmas", nameVi: "Giáng sinh", sortOrder: 0 },
  { slug: "birthday", nameEn: "Birthday", nameVi: "Sinh nhật", sortOrder: 1 },
  { slug: "romance", nameEn: "Romance", nameVi: "Lãng mạn", sortOrder: 2 },
  { slug: "anniversary", nameEn: "Anniversary", nameVi: "Kỷ niệm", sortOrder: 3 },
  { slug: "wedding", nameEn: "Wedding", nameVi: "Cưới hỏi", sortOrder: 4 },
  { slug: "graduation", nameEn: "Graduation", nameVi: "Tốt nghiệp", sortOrder: 5 },
  { slug: "congratulations", nameEn: "Congratulations", nameVi: "Chúc mừng", sortOrder: 6 },
  { slug: "condolences", nameEn: "Condolences", nameVi: "Chia buồn", sortOrder: 7 },
  { slug: "hotel", nameEn: "Hotel gifts", nameVi: "Khách sạn", sortOrder: 8 },
  { slug: "everyday", nameEn: "Everyday", nameVi: "Hàng ngày", sortOrder: 9 },
  { slug: "premium", nameEn: "Premium", nameVi: "Cao cấp", sortOrder: 10 },
] as const;

/** Heuristic keywords → category slug for seeding existing products */
const ASSIGN_RULES: { slug: string; needles: string[] }[] = [
  { slug: "graduation", needles: ["tot-nghiep", "tốt nghiệp", "graduation", "graduate"] },
  { slug: "wedding", needles: ["cuoi", "cưới", "cau-hon", "cầu hôn", "bridal", "wedding"] },
  { slug: "romance", needles: ["valentine", "hong-do", "hồng đỏ", "love", "romance", "tim"] },
  { slug: "birthday", needles: ["sinh nhật", "birthday", "party"] },
  {
    slug: "congratulations",
    needles: [
      "congratul",
      "chúc mừng",
      "chuc mung",
      "celebration",
      "tone-noi",
      "tot-nghiep",
    ],
  },
  {
    slug: "anniversary",
    needles: ["annivers", "kỷ niệm", "ky niem", "valentine", "cau-hon", "hong-do"],
  },
  { slug: "condolences", needles: ["tang", "chia buồn", "condolence", "funeral", "white"] },
  { slug: "hotel", needles: ["hotel", "khách sạn", "room"] },
  { slug: "premium", needles: ["grand", "premium", "sang", "luxury"] },
  {
    slug: "christmas",
    needles: [
      "christmas",
      "noel",
      "giáng sinh",
      "giang sinh",
      "pine",
      "thông",
      "thong",
      "ёлк",
      "ель",
      "트리",
      "圣诞",
    ],
  },
];

let defaultCategoriesEnsured = false;

/** Idempotent — once per process. Avoids upsert storms on every shop request. */
export async function ensureDefaultCategories() {
  if (defaultCategoriesEnsured) return;
  for (const cat of DEFAULT_CATEGORIES) {
    await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {
        nameEn: cat.nameEn,
        nameVi: cat.nameVi,
        sortOrder: cat.sortOrder,
        active: true,
      },
      create: { ...cat, active: true },
    });
  }
  defaultCategoriesEnsured = true;
}

async function listActiveCategoriesUncached(): Promise<CategoryPublic[]> {
  await ensureDefaultCategories();
  const rows = await prisma.category.findMany({
    where: { active: true },
    orderBy: [{ sortOrder: "asc" }, { nameEn: "asc" }],
    include: {
      _count: {
        select: {
          products: {
            where: { product: { published: true } },
          },
        },
      },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    nameEn: row.nameEn,
    nameVi: row.nameVi,
    sortOrder: row.sortOrder,
    productCount: row._count.products,
  }));
}

/** Request-deduped + 60s cross-request cache. */
export const listActiveCategories = cache(
  async (): Promise<CategoryPublic[]> =>
    unstable_cache(listActiveCategoriesUncached, ["active-categories-v1"], {
      revalidate: 60,
      tags: [SHOP_CATEGORIES_TAG],
    })(),
);

export async function listAllCategories() {
  await ensureDefaultCategories();
  return prisma.category.findMany({
    orderBy: [{ sortOrder: "asc" }, { nameEn: "asc" }],
  });
}

function productHaystack(product: {
  slug: string;
  nameEn: string;
  nameVi: string;
  tagEn: string;
  tagVi: string;
  blurbEn: string;
  blurbVi: string;
}) {
  return [
    product.slug,
    product.nameEn,
    product.nameVi,
    product.tagEn,
    product.tagVi,
    product.blurbEn,
    product.blurbVi,
  ]
    .join(" ")
    .toLowerCase();
}

let occasionLinksEnsured = false;

/** Idempotent: add missing occasion links once per process (keeps existing rows). */
export async function ensureOccasionCategoryLinks() {
  if (occasionLinksEnsured) return;
  await ensureDefaultCategories();

  const [products, categories] = await Promise.all([
    prisma.product.findMany({ where: { published: true } }),
    prisma.category.findMany({
      include: {
        _count: {
          select: {
            products: { where: { product: { published: true } } },
          },
        },
      },
    }),
  ]);
  const bySlug = new Map(categories.map((c) => [c.slug, c.id]));
  const countBySlug = new Map(
    categories.map((c) => [c.slug, c._count.products]),
  );

  const needsBackfill = ["congratulations", "anniversary", "everyday"].some(
    (slug) => (countBySlug.get(slug) ?? 0) === 0,
  );

  if (!needsBackfill) {
    occasionLinksEnsured = true;
    return;
  }

  const everydayId = bySlug.get("everyday");

  for (const product of products) {
    const haystack = productHaystack(product);
    const matched = new Set<string>();
    for (const rule of ASSIGN_RULES) {
      if (!rule.needles.some((n) => haystack.includes(n.toLowerCase()))) {
        continue;
      }
      const categoryId = bySlug.get(rule.slug);
      if (categoryId) matched.add(categoryId);
    }
    // Keep Everyday stocked so the 8th homepage occasion card can show.
    if (everydayId && (matched.size === 0 || (countBySlug.get("everyday") ?? 0) === 0)) {
      matched.add(everydayId);
    }
    for (const categoryId of matched) {
      await prisma.productCategory.upsert({
        where: {
          productId_categoryId: {
            productId: product.id,
            categoryId,
          },
        },
        create: { productId: product.id, categoryId },
        update: {},
      });
    }
  }
  occasionLinksEnsured = true;
}

export async function seedProductCategoriesIfEmpty() {
  await ensureDefaultCategories();
  const linkCount = await prisma.productCategory.count();
  if (linkCount > 0) {
    await ensureOccasionCategoryLinks();
    return;
  }

  const [products, categories] = await Promise.all([
    prisma.product.findMany(),
    prisma.category.findMany(),
  ]);
  const bySlug = new Map(categories.map((c) => [c.slug, c.id]));
  const everydayId = bySlug.get("everyday");

  for (const product of products) {
    const haystack = productHaystack(product);

    const matched = new Set<string>();
    for (const rule of ASSIGN_RULES) {
      if (rule.needles.some((n) => haystack.includes(n.toLowerCase()))) {
        const id = bySlug.get(rule.slug);
        if (id) matched.add(id);
      }
    }
    if (matched.size === 0 && everydayId) matched.add(everydayId);

    for (const categoryId of matched) {
      await prisma.productCategory.create({
        data: { productId: product.id, categoryId },
      });
    }
  }
}

import { spawnSync } from "node:child_process";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { products } from "../src/data/seed-products";
import { ensureOccasionCategoryLinks } from "../src/lib/categories";

const prisma = new PrismaClient();
const REPO_ROOT = process.cwd();

const DEFAULT_ZONES = [
  {
    nameEn: "Da Lat centre · Xuan Huong",
    nameVi: "Trung tâm Đà Lạt · Xuân Hương",
    km: 3,
    noteEn: "Lake, centre hotels, walking streets",
    noteVi: "Hồ, khách sạn trung tâm, phố đi bộ",
    sortOrder: 1,
  },
  {
    nameEn: "Central market area",
    nameVi: "Khu chợ Đà Lạt",
    km: 4,
    noteEn: "Near Cho Da Lat and nearby guesthouses",
    noteVi: "Gần chợ Đà Lạt và nhà nghỉ quanh đó",
    sortOrder: 2,
  },
  {
    nameEn: "Crazy House / centre south",
    nameVi: "Crazy House / phía nam trung tâm",
    km: 6,
    noteEn: "Popular hotel belt just outside the core",
    noteVi: "Khu khách sạn phổ biến sát trung tâm",
    sortOrder: 3,
  },
  {
    nameEn: "Valley of Love side",
    nameVi: "Hướng Thung lũng Tình Yêu",
    km: 8,
    noteEn: "Villas and stays toward the valley",
    noteVi: "Villa và homestay hướng thung lũng",
    sortOrder: 4,
  },
  {
    nameEn: "Tuyen Lam lake",
    nameVi: "Hồ Tuyền Lâm",
    km: 12,
    noteEn: "Resorts and dinner venues by the lake",
    noteVi: "Resort và tiệc quanh hồ",
    sortOrder: 5,
  },
  {
    nameEn: "Prenn / further outskirts",
    nameVi: "Prenn / ngoại ô xa hơn",
    km: 18,
    noteEn: "Longer road from the studio",
    noteVi: "Đường xa hơn từ studio",
    sortOrder: 6,
  },
  {
    nameEn: "Other / I am not sure",
    nameVi: "Khác / tôi chưa chắc",
    km: 99,
    quoteOnly: true,
    noteEn: "Leave your address — we confirm the fee",
    noteVi: "Để địa chỉ — chúng tôi xác nhận phí",
    sortOrder: 99,
  },
] as const;

async function main() {
  const productCount = await prisma.product.count();
  const importedCount = await prisma.product.count({
    where: { sourceKey: { not: null } },
  });
  // Never re-seed mock bouquets once a real catalog import exists.
  if (productCount === 0 && importedCount === 0) {
    for (const [index, product] of products.entries()) {
      await prisma.product.create({
        data: {
          slug: product.slug,
          sku: `SF-SEED-${String(index + 1).padStart(3, "0")}`,
          price: product.price,
          image: product.image,
          imageFallback: "",
          productType: "bouquet",
          accent: product.accent,
          nameEn: product.names.en,
          nameVi: product.names.vi,
          tagEn: product.tags.en,
          tagVi: product.tags.vi,
          blurbEn: product.blurb.en,
          blurbVi: product.blurb.vi,
          storyEn: product.story.en,
          storyVi: product.story.vi,
          published: true,
          sortOrder: index,
        },
      });
    }
    console.log(`Seeded ${products.length} products`);
  } else {
    console.log(`Skip products create: ${productCount} already exist`);
    // Refresh customer-facing copy + hero-critical images from seed
    let updated = 0;
    for (const product of products) {
      const result = await prisma.product.updateMany({
        where: { slug: product.slug },
        data: {
          image: product.image,
          accent: product.accent,
          nameEn: product.names.en,
          nameVi: product.names.vi,
          tagEn: product.tags.en,
          tagVi: product.tags.vi,
          blurbEn: product.blurb.en,
          blurbVi: product.blurb.vi,
          storyEn: product.story.en,
          storyVi: product.story.vi,
        },
      });
      updated += result.count;
    }
    console.log(`Refreshed copy for ${updated} products`);
  }

  await prisma.deliverySettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      studioName: "Da Lat",
      includedKm: 8,
      baseFee: 30000,
      midKm: 20,
      midFee: 60000,
      maxKm: 45,
      maxFee: 120000,
    },
  });

  const zoneCount = await prisma.deliveryZone.count();
  if (zoneCount === 0) {
    for (const zone of DEFAULT_ZONES) {
      await prisma.deliveryZone.create({
        data: {
          nameEn: zone.nameEn,
          nameVi: zone.nameVi,
          km: zone.km,
          quoteOnly: "quoteOnly" in zone ? Boolean(zone.quoteOnly) : false,
          noteEn: zone.noteEn,
          noteVi: zone.noteVi,
          sortOrder: zone.sortOrder,
          active: true,
        },
      });
    }
    console.log(`Seeded ${DEFAULT_ZONES.length} delivery zones`);
  } else {
    console.log(`Skip zones: ${zoneCount} already exist`);
  }

  // Multi-location network: City → Branch (idempotent)
  const cities = [
    {
      slug: "danang",
      nameEn: "Da Nang",
      nameVi: "Đà Nẵng",
      status: "open",
      sortOrder: 1,
      branch: {
        slug: "danang-studio",
        nameEn: "Sisters Flowers Da Nang",
        nameVi: "Sisters Flowers Đà Nẵng",
        status: "open",
        addressEn:
          "53 Lương Nhữ Hộc, Phường Hòa Cường, Thành phố Đà Nẵng, Việt Nam",
        addressVi:
          "53 Lương Nhữ Hộc, Phường Hòa Cường, Thành phố Đà Nẵng, Việt Nam",
      },
    },
    {
      slug: "dalat",
      nameEn: "Da Lat",
      nameVi: "Đà Lạt",
      status: "open",
      sortOrder: 2,
      branch: {
        slug: "dalat-studio",
        nameEn: "Sisters Flowers Da Lat",
        nameVi: "Sisters Flowers Đà Lạt",
        status: "open",
        addressEn: "27T Đường Thi Sách, Cam Ly - Đà Lạt, Lâm Đồng",
        addressVi: "27T Đường Thi Sách, Cam Ly - Đà Lạt, Lâm Đồng",
      },
    },
  ] as const;

  for (const city of cities) {
    const saved = await prisma.city.upsert({
      where: { slug: city.slug },
      update: {
        nameEn: city.nameEn,
        nameVi: city.nameVi,
        status: city.status,
        sortOrder: city.sortOrder,
      },
      create: {
        slug: city.slug,
        nameEn: city.nameEn,
        nameVi: city.nameVi,
        status: city.status,
        sortOrder: city.sortOrder,
      },
    });
    const existingBranch = await prisma.branch.findFirst({
      where: { cityId: saved.id, slug: city.branch.slug },
    });
    if (existingBranch) {
      await prisma.branch.update({
        where: { id: existingBranch.id },
        data: {
          nameEn: city.branch.nameEn,
          nameVi: city.branch.nameVi,
          status: city.branch.status,
          isPrimary: true,
          addressEn: city.branch.addressEn,
          addressVi: city.branch.addressVi,
        },
      });
    } else {
      await prisma.branch.create({
        data: {
          cityId: saved.id,
          slug: city.branch.slug,
          nameEn: city.branch.nameEn,
          nameVi: city.branch.nameVi,
          status: city.branch.status,
          isPrimary: true,
          addressEn: city.branch.addressEn,
          addressVi: city.branch.addressVi,
          sortOrder: 1,
        },
      });
    }
  }
  console.log(`Ensured ${cities.length} network cities`);

  await ensureOccasionCategoryLinks();
  console.log("Ensured occasion category links");

  // Bilingual Journal posts (covers under public/journal/covers).
  // Skip on local SQLite / missing URL so product seed still works offline.
  const dbUrl = process.env.DATABASE_URL || "";
  if (dbUrl.startsWith("postgres")) {
    const journal = spawnSync(
      process.execPath,
      [path.join(REPO_ROOT, "scripts", "seed-journal-v3.mjs")],
      { cwd: REPO_ROOT, stdio: "inherit", env: process.env },
    );
    if (journal.status !== 0) {
      throw new Error(`journal seed-v3 failed (exit ${journal.status})`);
    }
  } else {
    console.log("Skipped journal seed (DATABASE_URL is not Postgres)");
  }

  if (dbUrl.startsWith("postgres")) {
    const workshops = spawnSync(
      process.execPath,
      [path.join(REPO_ROOT, "scripts", "seed-workshop-christmas.mjs")],
      { cwd: REPO_ROOT, stdio: "inherit", env: process.env },
    );
    if (workshops.status !== 0) {
      throw new Error(`workshop christmas seed failed (exit ${workshops.status})`);
    }

    const pastStudio = spawnSync(
      process.execPath,
      [path.join(REPO_ROOT, "scripts", "seed-workshop-studio-past.mjs")],
      { cwd: REPO_ROOT, stdio: "inherit", env: process.env },
    );
    if (pastStudio.status !== 0) {
      throw new Error(
        `workshop past studio seed failed (exit ${pastStudio.status})`,
      );
    }

    // Repair accidental 4★ on SF-0018 (guest meant 5) + recompute denorm totals.
    const ratingFix = spawnSync(
      process.execPath,
      [path.join(REPO_ROOT, "scripts", "fix-sf0018-rating.mjs")],
      { cwd: REPO_ROOT, stdio: "inherit", env: process.env },
    );
    if (ratingFix.status !== 0) {
      throw new Error(`SF-0018 rating repair failed (exit ${ratingFix.status})`);
    }

    const christmasTrees = spawnSync(
      process.execPath,
      [path.join(REPO_ROOT, "scripts", "seed-christmas-trees.mjs")],
      { cwd: REPO_ROOT, stdio: "inherit", env: process.env },
    );
    if (christmasTrees.status !== 0) {
      throw new Error(
        `christmas trees seed failed (exit ${christmasTrees.status})`,
      );
    }
  } else {
    console.log("Skipped workshop seed (DATABASE_URL is not Postgres)");
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });

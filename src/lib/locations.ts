import { cookies, headers } from "next/headers";
import { prisma } from "@/lib/db";
import { STUDIO_CONTACTS as STUDIO_PINS } from "@/lib/studio-contacts";
export {
  STUDIO_CONTACTS,
  STUDIO_PHONE_DIGITS,
  STUDIO_PHONE_DISPLAY,
  STUDIO_PHONE_E164,
  studioMapsUrl,
  type StudioContact,
  type StudioPhone,
} from "@/lib/studio-contacts";
export {
  CITY_COOKIE,
  CITY_HEADER,
  CITY_QUERY_SLUGS,
  DEFAULT_CITY_SLUG,
  isCityQuerySlug,
} from "@/lib/city-slugs";
import {
  CITY_COOKIE,
  CITY_HEADER,
  DEFAULT_CITY_SLUG,
  isCityQuerySlug,
} from "@/lib/city-slugs";

export type CityStatus = "open" | "coming_soon" | "inactive";

export type BranchPublic = {
  id: string;
  slug: string;
  nameEn: string;
  nameVi: string;
  status: CityStatus;
  isPrimary: boolean;
  addressEn: string;
  addressVi: string;
};

export type CityPublic = {
  id: string;
  slug: string;
  nameEn: string;
  nameVi: string;
  status: CityStatus;
  sortOrder: number;
  acceptsOrders: boolean;
  branches: BranchPublic[];
  primaryBranch: BranchPublic | null;
};

const SEED_CITIES = [
  {
    slug: "danang",
    nameEn: "Da Nang",
    nameVi: "Đà Nẵng",
    status: "open" as const,
    sortOrder: 1,
    branch: {
      slug: "danang-studio",
      nameEn: "Sisters Flowers Da Nang",
      nameVi: "Sisters Flowers Đà Nẵng",
      status: "open" as const,
      isPrimary: true,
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
    status: "open" as const,
    sortOrder: 2,
    branch: {
      slug: "dalat-studio",
      nameEn: "Sisters Flowers Da Lat",
      nameVi: "Sisters Flowers Đà Lạt",
      status: "open" as const,
      isPrimary: true,
      addressEn: "27T Đường Thi Sách, Cam Ly - Đà Lạt, Lâm Đồng",
      addressVi: "27T Đường Thi Sách, Cam Ly - Đà Lạt, Lâm Đồng",
    },
  },
] as const;

function toStatus(value: string): CityStatus {
  if (value === "open" || value === "coming_soon" || value === "inactive") {
    return value;
  }
  return "coming_soon";
}

function mapCity(row: {
  id: string;
  slug: string;
  nameEn: string;
  nameVi: string;
  status: string;
  sortOrder: number;
  branches: {
    id: string;
    slug: string;
    nameEn: string;
    nameVi: string;
    status: string;
    isPrimary: boolean;
    addressEn: string;
    addressVi: string;
  }[];
}): CityPublic {
  const branches: BranchPublic[] = row.branches.map((b) => ({
    id: b.id,
    slug: b.slug,
    nameEn: b.nameEn,
    nameVi: b.nameVi,
    status: toStatus(b.status),
    isPrimary: b.isPrimary,
    addressEn: b.addressEn,
    addressVi: b.addressVi,
  }));
  const primary =
    branches.find((b) => b.isPrimary) ?? branches[0] ?? null;
  const status = toStatus(row.status);
  return {
    id: row.id,
    slug: row.slug,
    nameEn: row.nameEn,
    nameVi: row.nameVi,
    status,
    sortOrder: row.sortOrder,
    acceptsOrders: status === "open",
    branches,
    primaryBranch: primary,
  };
}

/** Seed once per process — previously upserted on every request and made city/lang switches feel stuck. */
let ensurePromise: Promise<void> | null = null;

async function seedNetworkLocations() {
  for (const city of SEED_CITIES) {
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

    const existing = await prisma.branch.findFirst({
      where: { cityId: saved.id, slug: city.branch.slug },
    });
    const studio = STUDIO_PINS.find((item) => item.slug === city.slug);
    if (existing) {
      await prisma.branch.update({
        where: { id: existing.id },
        data: {
          nameEn: city.branch.nameEn,
          nameVi: city.branch.nameVi,
          status: city.branch.status,
          isPrimary: city.branch.isPrimary,
          addressEn: city.branch.addressEn,
          addressVi: city.branch.addressVi,
          ...(existing.latitude == null && studio
            ? {
                latitude: studio.lat,
                longitude: studio.lng,
                coordinatesConfirmedAt: existing.coordinatesConfirmedAt ?? new Date(),
              }
            : {}),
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
          isPrimary: city.branch.isPrimary,
          addressEn: city.branch.addressEn,
          addressVi: city.branch.addressVi,
          latitude: studio?.lat,
          longitude: studio?.lng,
          coordinatesConfirmedAt: studio ? new Date() : undefined,
          sortOrder: 1,
        },
      });
    }
  }
}

export async function ensureNetworkLocations() {
  if (!ensurePromise) {
    ensurePromise = seedNetworkLocations().catch((error) => {
      ensurePromise = null;
      throw error;
    });
  }
  return ensurePromise;
}

const CITIES_TTL_MS = 60_000;
let citiesCache: { at: number; data: CityPublic[] } | null = null;

export async function listCities(): Promise<CityPublic[]> {
  const now = Date.now();
  if (citiesCache && now - citiesCache.at < CITIES_TTL_MS) {
    return citiesCache.data;
  }
  await ensureNetworkLocations();
  const rows = await prisma.city.findMany({
    where: { status: { not: "inactive" } },
    orderBy: { sortOrder: "asc" },
    include: {
      branches: { orderBy: { sortOrder: "asc" } },
    },
  });
  const data = rows.map(mapCity);
  citiesCache = { at: now, data };
  return data;
}

export async function getCityBySlug(
  slug: string,
): Promise<CityPublic | null> {
  const cached = citiesCache?.data.find((city) => city.slug === slug);
  if (cached) return cached;
  await ensureNetworkLocations();
  const row = await prisma.city.findUnique({
    where: { slug },
    include: { branches: { orderBy: { sortOrder: "asc" } } },
  });
  return row ? mapCity(row) : null;
}

export async function resolveActiveCity(
  preferredSlug?: string | null,
): Promise<CityPublic> {
  const cities = await listCities();
  const preferredDefault =
    cities.find((c) => c.slug === DEFAULT_CITY_SLUG && c.acceptsOrders) ??
    cities.find((c) => c.acceptsOrders) ??
    cities[0];
  if (!preferredDefault) {
    throw new Error("No Sisters Flowers cities configured");
  }
  if (!preferredSlug) return preferredDefault;
  const match = cities.find((c) => c.slug === preferredSlug);
  return match ?? preferredDefault;
}

export async function readCitySlugFromCookie(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(CITY_COOKIE)?.value ?? null;
}

export async function getActiveCity(): Promise<CityPublic> {
  const headerStore = await headers();
  const fromHeader = headerStore.get(CITY_HEADER)?.trim().toLowerCase() || null;
  const slug = isCityQuerySlug(fromHeader)
    ? fromHeader
    : await readCitySlugFromCookie();
  return resolveActiveCity(slug);
}

/**
 * Product IDs available in a city.
 * null = no blocks (all published).
 * Otherwise = published products minus those with available=false.
 * Rows with available=true (or price-only overrides) do not hide other products.
 */
export async function listAvailableProductIdsForCity(
  cityId: string,
): Promise<string[] | null> {
  const blocked = await prisma.productCityAvailability.findMany({
    where: { cityId, available: false },
    select: { productId: true },
  });
  if (blocked.length === 0) return null;

  const published = await prisma.product.findMany({
    where: { published: true },
    select: { id: true },
  });
  const blockedSet = new Set(blocked.map((r) => r.productId));
  return published.map((p) => p.id).filter((id) => !blockedSet.has(id));
}

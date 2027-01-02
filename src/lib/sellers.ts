import { prisma } from "@/lib/db";
import { sellerSlugMatchesCity } from "./checkout-context";

export type SellerSnapshot = {
  sellerId: string;
  slug: string;
  entityKind: string;
  legalNameVi: string;
  legalNameEn: string;
  taxCode: string;
  addressVi: string;
  addressEn: string;
  phoneDisplay: string;
  email: string;
  branchId: string | null;
  citySlug: string | null;
};

export type SellerRecord = {
  id: string;
  slug: string;
  entityKind: string;
  legalNameVi: string;
  legalNameEn: string;
  taxCode: string;
  addressVi: string;
  addressEn: string;
  phoneDisplay: string;
  email: string;
  verifiedAt: Date | null;
  active: boolean;
};

export function sellerIsReady(seller: SellerRecord | null | undefined) {
  if (!seller || !seller.active || !seller.verifiedAt) return false;
  return Boolean(
    seller.legalNameVi.trim() &&
      seller.taxCode.trim() &&
      seller.addressVi.trim(),
  );
}

export function snapshotSeller(
  seller: SellerRecord,
  branch: { id: string; citySlug: string | null },
): SellerSnapshot {
  return {
    sellerId: seller.id,
    slug: seller.slug,
    entityKind: seller.entityKind,
    legalNameVi: seller.legalNameVi,
    legalNameEn: seller.legalNameEn,
    taxCode: seller.taxCode,
    addressVi: seller.addressVi,
    addressEn: seller.addressEn,
    phoneDisplay: seller.phoneDisplay,
    email: seller.email,
    branchId: branch.id,
    citySlug: branch.citySlug,
  };
}

export function parseSellerSnapshot(raw: string | null | undefined): SellerSnapshot | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as SellerSnapshot;
    if (!value?.sellerId || !value.legalNameVi) return null;
    return value;
  } catch {
    return null;
  }
}

export function sellerDisplayName(snapshot: SellerSnapshot, locale: string) {
  if (locale === "vi") return snapshot.legalNameVi;
  return snapshot.legalNameEn || snapshot.legalNameVi;
}

/** Link known studios once. Does not rewrite historical orders or bank rows. */
export async function ensureSellerLinks() {
  const [danang, dalat] = await Promise.all([
    prisma.seller.findUnique({ where: { slug: "tnhh-da-nang" } }),
    prisma.seller.findUnique({ where: { slug: "hkd-da-lat" } }),
  ]);
  if (danang) {
    await prisma.branch.updateMany({
      where: { sellerId: null, city: { slug: "danang" } },
      data: { sellerId: danang.id },
    });
  }
  if (dalat) {
    await prisma.branch.updateMany({
      where: { sellerId: null, city: { slug: "dalat" } },
      data: { sellerId: dalat.id },
    });
  }
}

export async function sellerForCity(citySlug: string | null | undefined) {
  if (!citySlug) return null;
  await ensureSellerLinks();
  const branch = await prisma.branch.findFirst({
    where: { city: { slug: citySlug }, isPrimary: true },
    include: { seller: true, city: true },
  });
  if (!branch?.seller || !sellerSlugMatchesCity(citySlug, branch.seller.slug)) return null;
  return branch.seller;
}

export async function sellerAssignmentForBranch(branchId: string | null | undefined) {
  if (!branchId) return null;
  await ensureSellerLinks();
  const branch = await prisma.branch.findUnique({
    where: { id: branchId },
    include: { seller: true, city: true },
  });
  if (!branch?.seller || !sellerIsReady(branch.seller) ||
      !sellerSlugMatchesCity(branch.city.slug, branch.seller.slug)) return null;
  const snapshot = snapshotSeller(branch.seller, {
    id: branch.id,
    citySlug: branch.city.slug,
  });
  return {
    sellerId: branch.seller.id,
    sellerSnapshot: JSON.stringify(snapshot),
    snapshot,
  };
}

export async function sellerAssignmentForCity(citySlug: string | null | undefined) {
  if (!citySlug) return null;
  await ensureSellerLinks();
  const branch = await prisma.branch.findFirst({
    where: { city: { slug: citySlug }, isPrimary: true },
    select: { id: true },
  });
  return sellerAssignmentForBranch(branch?.id);
}

/** Hierarchical studio staff roles — higher includes lower. */
export const STAFF_ROLES = ["viewer", "florist", "manager", "owner"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const CITY_SCOPES = ["danang", "dalat", "both"] as const;
export type CityScope = (typeof CITY_SCOPES)[number];

export function isStaffRole(value: string): value is StaffRole {
  return (STAFF_ROLES as readonly string[]).includes(value);
}

export function isCityScope(value: string): value is CityScope {
  return (CITY_SCOPES as readonly string[]).includes(value);
}

export function roleRank(role: StaffRole): number {
  return STAFF_ROLES.indexOf(role);
}

/** True when `role` is at least as privileged as `min`. */
export function roleAtLeast(role: StaffRole, min: StaffRole): boolean {
  return roleRank(role) >= roleRank(min);
}

/**
 * Admin nav / route sections and the minimum role that may open them.
 * Owners see everything; florists work orders for their city.
 */
export const STAFF_SECTION_MIN_ROLE: Record<string, StaffRole> = {
  dashboard: "viewer",
  orders: "viewer",
  customers: "florist",
  inquiries: "florist",
  products: "manager",
  builder: "manager",
  cards: "manager",
  addons: "manager",
  vouchers: "manager",
  promotions: "manager",
  delivery: "manager",
  payments: "manager",
  reports: "manager",
  journal: "manager",
  workshops: "manager",
  shopping: "owner",
  staff: "owner",
  animation: "manager",
  /** B2B outreach contact book — owner only in V1. */
  b2bContacts: "owner",
};

/** Map admin path prefix → section key. */
export function staffSectionForPath(pathname: string): string | null {
  if (pathname === "/admin" || pathname === "/admin/") return "dashboard";
  if (pathname.startsWith("/admin/login")) return null;
  if (pathname.startsWith("/admin/studio-orders")) return "orders";
  if (pathname.startsWith("/admin/orders")) return "orders";
  if (pathname.startsWith("/admin/customers")) return "customers";
  if (pathname.startsWith("/admin/inquiries")) return "inquiries";
  if (pathname.startsWith("/admin/b2b-contacts")) return "b2bContacts";
  if (pathname.startsWith("/admin/products")) return "products";
  if (pathname.startsWith("/admin/builder")) return "builder";
  if (pathname.startsWith("/admin/cards")) return "cards";
  if (pathname.startsWith("/admin/addons")) return "addons";
  if (pathname.startsWith("/admin/vouchers")) return "vouchers";
  if (pathname.startsWith("/admin/promotions")) return "promotions";
  if (pathname.startsWith("/admin/delivery")) return "delivery";
  if (pathname.startsWith("/admin/payments")) return "payments";
  if (pathname.startsWith("/admin/reports")) return "reports";
  if (pathname.startsWith("/admin/journal")) return "journal";
  if (pathname.startsWith("/admin/workshops")) return "workshops";
  if (pathname.startsWith("/admin/shopping")) return "shopping";
  if (pathname.startsWith("/admin/seo")) return "shopping";
  if (pathname.startsWith("/admin/staff")) return "staff";
  if (pathname.startsWith("/admin/animation")) return "animation";
  return "dashboard";
}

export function canAccessSection(role: StaffRole, section: string): boolean {
  const min = STAFF_SECTION_MIN_ROLE[section] || "owner";
  return roleAtLeast(role, min);
}

export function canAccessPath(role: StaffRole, pathname: string): boolean {
  const section = staffSectionForPath(pathname);
  if (!section) return true;
  return canAccessSection(role, section);
}

/** Prisma `where` fragment so staff only see their city orders. */
export function orderWhereForCityScope(cityScope: CityScope) {
  if (cityScope === "both") return {};
  return {
    OR: [
      { branch: { is: { city: { slug: cityScope } } } },
      { zone: cityScope },
      { zone: `pickup:${cityScope}` },
      { zone: `studio:${cityScope}` },
    ],
  };
}

/** In-memory check matching `orderWhereForCityScope` for a loaded order. */
export function orderMatchesCityScope(
  cityScope: CityScope,
  order: {
    zone: string;
    branch?: { city?: { slug: string } | null } | null;
  },
): boolean {
  if (cityScope === "both") return true;
  const branchCity = order.branch?.city?.slug;
  if (branchCity === cityScope) return true;
  if (
    order.zone === cityScope ||
    order.zone === `pickup:${cityScope}` ||
    order.zone === `studio:${cityScope}`
  ) {
    return true;
  }
  return false;
}

export function inquiryWhereForCityScope(cityScope: CityScope) {
  if (cityScope === "both") return {};
  // Unscoped legacy inquiries stay visible so nothing is “lost”; city-tagged ones filter.
  return {
    OR: [{ citySlug: cityScope }, { citySlug: null }, { citySlug: "" }],
  };
}

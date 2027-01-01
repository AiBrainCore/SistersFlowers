import type { Prisma } from "@prisma/client";

/** Hierarchical studio staff roles — higher includes lower. */
export const STAFF_ROLES = ["viewer", "florist", "manager", "owner", "accountant"] as const;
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
  // Accountant is a separate read-only finance role, outside the operational hierarchy.
  if (role === "accountant") return -1;
  return STAFF_ROLES.indexOf(role);
}

/** True when `role` is at least as privileged as `min`. */
export function roleAtLeast(role: StaffRole, min: StaffRole): boolean {
  const rank = roleRank(role);
  const required = roleRank(min);
  if (rank < 0 || required < 0) return false;
  return rank >= required;
}

/**
 * Admin nav / route sections and the minimum role that may open them.
 * Florists work orders for their city; inquiries are manager+ (Da Lat policy).
 */
export const STAFF_SECTION_MIN_ROLE: Record<string, StaffRole> = {
  dashboard: "viewer",
  orders: "viewer",
  customers: "florist",
  inquiries: "manager",
  ivory: "manager",
  products: "manager",
  reviews: "manager",
  builder: "manager",
  addons: "manager",
  vouchers: "manager",
  promotions: "manager",
  delivery: "manager",
  payments: "manager",
  reports: "manager",
  invoices: "manager",
  journal: "manager",
  workshops: "manager",
  homepageHero: "owner",
  shopping: "owner",
  staff: "owner",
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
  if (pathname.startsWith("/admin/ivory")) return "ivory";
  if (pathname.startsWith("/admin/b2b-contacts")) return "b2bContacts";
  if (pathname.startsWith("/admin/products")) return "products";
  if (pathname.startsWith("/admin/reviews")) return "reviews";
  if (pathname.startsWith("/admin/builder")) return "builder";
  if (pathname === "/admin/cards" || pathname.startsWith("/admin/cards/")) return "retiredCards";
  if (pathname.startsWith("/admin/addons")) return "addons";
  if (pathname.startsWith("/admin/vouchers")) return "vouchers";
  if (pathname.startsWith("/admin/promotions")) return "promotions";
  if (pathname.startsWith("/admin/delivery")) return "delivery";
  if (pathname.startsWith("/admin/payments")) return "payments";
  if (pathname.startsWith("/admin/reports")) return "reports";
  if (pathname.startsWith("/admin/invoices")) return "invoices";
  if (pathname.startsWith("/admin/journal")) return "journal";
  if (pathname.startsWith("/admin/workshops")) return "workshops";
  if (pathname === "/admin/homepage-hero" || pathname.startsWith("/admin/homepage-hero/")) return "homepageHero";
  if (pathname.startsWith("/admin/shopping")) return "shopping";
  if (pathname.startsWith("/admin/seo")) return "shopping";
  if (pathname.startsWith("/admin/staff")) return "staff";
  return "dashboard";
}

export function canAccessSection(role: StaffRole, section: string): boolean {
  if (role === "accountant") return section === "invoices";
  const min = STAFF_SECTION_MIN_ROLE[section];
  if (!min) return false;
  return roleAtLeast(role, min);
}

export function canAccessPath(role: StaffRole, pathname: string): boolean {
  const section = staffSectionForPath(pathname);
  if (!section) return true;
  return canAccessSection(role, section);
}

/** Financial KPI / charts / reports — manager+ only. */
export function canSeeFinancialDashboard(role: StaffRole): boolean {
  return roleAtLeast(role, "manager");
}

/**
 * Canonical city for an order.
 * Prefer assigned branch city; zone/pickup/studio only when branch is absent.
 */
export function orderCitySlug(order: {
  zone?: string | null;
  branch?: { city?: { slug: string } | null } | null;
}): "danang" | "dalat" | null {
  const branchCity = order.branch?.city?.slug;
  if (branchCity === "danang" || branchCity === "dalat") return branchCity;
  const zone = (order.zone || "").trim();
  if (
    zone === "danang" ||
    zone === "pickup:danang" ||
    zone === "studio:danang"
  ) {
    return "danang";
  }
  if (
    zone === "dalat" ||
    zone === "pickup:dalat" ||
    zone === "studio:dalat"
  ) {
    return "dalat";
  }
  return null;
}

/**
 * Prisma `where` so staff only see their city orders.
 * Branch city wins when branch is set — avoids branch∪zone double-match.
 */
export function orderWhereForCityScope(
  cityScope: CityScope,
): Prisma.OrderWhereInput {
  if (cityScope === "both") return {};
  return {
    OR: [
      { branch: { is: { city: { slug: cityScope } } } },
      {
        AND: [
          { branchId: null },
          {
            OR: [
              { zone: cityScope },
              { zone: `pickup:${cityScope}` },
              { zone: `studio:${cityScope}` },
            ],
          },
        ],
      },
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
  return orderCitySlug(order) === cityScope;
}

/**
 * Inquiries for city-scoped staff: only that city.
 * Unscoped legacy rows stay visible to `both` / owner path only (empty filter).
 */
export function inquiryWhereForCityScope(cityScope: CityScope) {
  if (cityScope === "both") return {};
  return { citySlug: cityScope };
}

/**
 * Ivory chats follow the same city wall as inquiries.
 * A thread with no city yet stays visible to city-scoped managers so a
 * studio can still see it, but a waiting handoff without a city is owner-only.
 */
export function ivoryConversationWhereForCityScope(cityScope: CityScope) {
  if (cityScope === "both") return {};
  return {
    OR: [
      { citySlug: cityScope },
      { citySlug: null, status: { not: "waiting_staff" } },
    ],
  };
}

/**
 * Customers tied to at least one order in the staff city scope.
 * Network-wide customer browse remains owner/manager with `both`.
 */
export function customerWhereForCityScope(
  cityScope: CityScope,
): Prisma.CustomerWhereInput {
  if (cityScope === "both") return {};
  return {
    orders: {
      some: orderWhereForCityScope(cityScope),
    },
  };
}

export async function customerMatchesCityScope(
  cityScope: CityScope,
  customerId: string,
  countOrders: (where: Prisma.OrderWhereInput) => Promise<number>,
): Promise<boolean> {
  if (cityScope === "both") return true;
  const n = await countOrders({
    customerId,
    ...orderWhereForCityScope(cityScope),
  });
  return n > 0;
}

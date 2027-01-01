import { canAccessSection, type StaffRole } from "@/lib/staff-roles";
import type { AdminNavLabels } from "./admin-nav";

type NavLink = {
  href: string;
  key: keyof AdminNavLabels;
  section: string;
};

export type NavGroup = {
  key: string;
  labelKey: keyof AdminNavLabels;
  href?: string;
  section?: string;
  items: NavLink[];
};

export const NAV_GROUPS: NavGroup[] = [
  { key: "dashboard", labelKey: "dashboard", href: "/admin", section: "dashboard", items: [] },
  { key: "orders", labelKey: "orders", href: "/admin/orders", section: "orders", items: [
    { href: "/admin/inquiries", key: "inquiries", section: "inquiries" },
  ] },
  { key: "products", labelKey: "products", href: "/admin/products", section: "products", items: [
    { href: "/admin/builder", key: "builderSettings", section: "builder" },
    { href: "/admin/addons", key: "addonsMenu", section: "addons" },
  ] },
  { key: "customers", labelKey: "customers", href: "/admin/customers", section: "customers", items: [] },
  { key: "ivory", labelKey: "ivory", href: "/admin/ivory", section: "ivory", items: [] },
  { key: "marketing", labelKey: "groupMarketing", items: [
    { href: "/admin/shopping", key: "shoppingMenu", section: "shopping" },
    { href: "/admin/seo", key: "seoMenu", section: "shopping" },
    { href: "/admin/promotions", key: "promotions", section: "promotions" },
    { href: "/admin/vouchers", key: "vouchers", section: "vouchers" },
    { href: "/admin/b2b-contacts", key: "b2bContacts", section: "b2bContacts" },
  ] },
  { key: "finance", labelKey: "groupFinance", items: [
    { href: "/admin/payments", key: "payments", section: "payments" },
    { href: "/admin/invoices", key: "invoices", section: "invoices" },
    { href: "/admin/reports", key: "reports", section: "reports" },
  ] },
  { key: "delivery", labelKey: "delivery", href: "/admin/delivery", section: "delivery", items: [] },
  { key: "website", labelKey: "groupWebsite", items: [
    { href: "/admin/homepage-hero", key: "homepageHero", section: "homepageHero" },
    { href: "/admin/journal", key: "journal", section: "journal" },
  ] },
  { key: "reviews", labelKey: "reviews", href: "/admin/reviews", section: "reviews", items: [] },
  { key: "workshops", labelKey: "workshops", href: "/admin/workshops", section: "workshops", items: [] },
  { key: "staff", labelKey: "staff", href: "/admin/staff", section: "staff", items: [] },
];

export function visibleNavGroups(role: StaffRole) {
  return NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => canAccessSection(role, item.section)),
  })).filter((group) =>
    group.href ? canAccessSection(role, group.section!) : group.items.length > 0,
  );
}

export function linkActive(pathname: string, href: string) {
  if (href === "/admin") return pathname === "/admin";
  if (href === "/admin/orders" && pathname.startsWith("/admin/studio-orders")) return true;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function groupExpanded(
  overrides: Record<string, boolean>,
  key: string,
  active: boolean,
) {
  return overrides[key] ?? active;
}

export function hasMoreNavBelow(scrollHeight: number, clientHeight: number, scrollTop: number) {
  return scrollHeight - clientHeight - scrollTop > 2;
}

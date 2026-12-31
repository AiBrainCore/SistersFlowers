"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { logoutAction } from "@/app/admin/actions";
import { AdminLangSwitch } from "@/components/admin-lang-switch";
import {
  StaffPushToggle,
  type StaffPushLabels,
} from "@/components/admin/staff-push-toggle";
import type { AdminLocale } from "@/i18n/admin-dictionaries";
import {
  canAccessSection,
  type CityScope,
  type StaffRole,
} from "@/lib/staff-roles";

export type AdminNavLabels = {
  dashboard: string;
  products: string;
  reviews: string;
  addons: string;
  vouchers: string;
  promotions: string;
  delivery: string;
  payments: string;
  shopping: string;
  seo: string;
  reports: string;
  invoices: string;
  builder: string;
  cards: string;
  orders: string;
  studio: string;
  customers: string;
  inquiries: string;
  ivory: string;
  ivoryWaiting: string;
  b2bContacts: string;
  journal: string;
  workshops: string;
  homepageHero: string;
  staff: string;
  viewShop: string;
  logout: string;
  menu: string;
  menuOpen: string;
  menuClose: string;
  groupCatalog: string;
  groupSales: string;
  groupOps: string;
  groupContent: string;
  signedInAs: string;
  cityDaNang: string;
  cityDaLat: string;
  cityBoth: string;
  roleOwner: string;
  roleManager: string;
  roleFlorist: string;
  roleViewer: string;
  roleAccountant: string;
};

type NavLink = {
  href: string;
  key: keyof AdminNavLabels;
  section: string;
};

type NavGroup = {
  labelKey?: keyof AdminNavLabels;
  items: NavLink[];
};

const NAV_GROUPS: NavGroup[] = [
  {
    items: [{ href: "/admin", key: "dashboard", section: "dashboard" }],
  },
  {
    labelKey: "groupCatalog",
    items: [
      { href: "/admin/products", key: "products", section: "products" },
      { href: "/admin/reviews", key: "reviews", section: "reviews" },
      { href: "/admin/builder", key: "builder", section: "builder" },
      { href: "/admin/cards", key: "cards", section: "cards" },
      { href: "/admin/addons", key: "addons", section: "addons" },
      { href: "/admin/vouchers", key: "vouchers", section: "vouchers" },
      { href: "/admin/promotions", key: "promotions", section: "promotions" },
    ],
  },
  {
    labelKey: "groupSales",
    items: [
      { href: "/admin/orders", key: "orders", section: "orders" },
      { href: "/admin/customers", key: "customers", section: "customers" },
      { href: "/admin/inquiries", key: "inquiries", section: "inquiries" },
      { href: "/admin/ivory", key: "ivory", section: "ivory" },
      {
        href: "/admin/b2b-contacts",
        key: "b2bContacts",
        section: "b2bContacts",
      },
    ],
  },
  {
    labelKey: "groupOps",
    items: [
      { href: "/admin/delivery", key: "delivery", section: "delivery" },
      { href: "/admin/payments", key: "payments", section: "payments" },
      { href: "/admin/shopping", key: "shopping", section: "shopping" },
      { href: "/admin/seo", key: "seo", section: "shopping" },
      { href: "/admin/reports", key: "reports", section: "reports" },
      { href: "/admin/invoices", key: "invoices", section: "invoices" },
      { href: "/admin/staff", key: "staff", section: "staff" },
    ],
  },
  {
    labelKey: "groupContent",
    items: [
      { href: "/admin/homepage-hero", key: "homepageHero", section: "homepageHero" },
      { href: "/admin/journal", key: "journal", section: "journal" },
      { href: "/admin/workshops", key: "workshops", section: "workshops" },
    ],
  },
];

function linkActive(pathname: string, href: string) {
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function cityLabel(scope: CityScope, labels: AdminNavLabels) {
  if (scope === "danang") return labels.cityDaNang;
  if (scope === "dalat") return labels.cityDaLat;
  return labels.cityBoth;
}

function roleLabel(role: StaffRole, labels: AdminNavLabels) {
  if (role === "owner") return labels.roleOwner;
  if (role === "manager") return labels.roleManager;
  if (role === "florist") return labels.roleFlorist;
  if (role === "accountant") return labels.roleAccountant;
  return labels.roleViewer;
}

export function AdminNav({
  locale,
  labels,
  role,
  cityScope,
  staffName,
  push = null,
  ivoryUnread = 0,
}: {
  locale: AdminLocale;
  labels: AdminNavLabels;
  role: StaffRole;
  cityScope: CityScope;
  staffName: string;
  ivoryUnread?: number;
  push?: {
    initiallyEnabled: boolean;
    labels: StaffPushLabels;
  } | null;
}) {
  const pathname = usePathname() || "/admin";
  const [open, setOpen] = useState(false);
  /** Match admin.css drawer breakpoint so only one push toggle is mounted. */
  const [isMobileNav, setIsMobileNav] = useState(false);
  const panelId = useId();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 900px)");
    const sync = () => setIsMobileNav(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  const groups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => canAccessSection(role, item.section)),
  })).filter((group) => group.items.length > 0);

  const navLinks = (
    <nav className="admin-nav-links" aria-label={labels.menu}>
      {groups.map((group, groupIndex) => (
        <div
          key={group.labelKey ?? `top-${groupIndex}`}
          className="admin-nav-group"
        >
          {group.labelKey ? (
            <p className="admin-nav-group-label">{labels[group.labelKey]}</p>
          ) : null}
          {group.items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={
                linkActive(pathname, item.href)
                  ? "admin-nav-link on"
                  : "admin-nav-link"
              }
              onClick={() => setOpen(false)}
            >
              <span>{labels[item.key]}</span>
              {item.key === "ivory" && ivoryUnread > 0 ? (
                <span
                  className="admin-nav-badge"
                  aria-label={labels.ivoryWaiting.replace(
                    "{count}",
                    String(ivoryUnread),
                  )}
                  title={labels.ivoryWaiting.replace(
                    "{count}",
                    String(ivoryUnread),
                  )}
                >
                  {ivoryUnread > 99 ? "99+" : ivoryUnread}
                </span>
              ) : null}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );

  const identity = (
    <div className="admin-nav-identity">
      <p className="admin-nav-identity-line">
        <span className="admin-nav-identity-name">{staffName}</span>
        <span className="admin-nav-identity-meta">
          {roleLabel(role, labels)} · {cityLabel(cityScope, labels)}
        </span>
      </p>
    </div>
  );

  const pushBlock = push ? (
    <StaffPushToggle
      labels={push.labels}
      initiallyEnabled={push.initiallyEnabled}
    />
  ) : null;

  const foot = (opts: { includePush: boolean }) => (
    <div className="admin-nav-foot">
      {identity}
      {opts.includePush ? pushBlock : null}
      <a
        href={`/${locale}/shop`}
        className="admin-nav-shop"
        onClick={() => setOpen(false)}
      >
        {labels.viewShop}
      </a>
      <div className="admin-nav-tools">
        <AdminLangSwitch locale={locale} />
        <form action={logoutAction} className="admin-logout-form">
          <button type="submit" className="admin-btn secondary admin-logout">
            {labels.logout}
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <>
      <header className="admin-topbar">
        <Link
          href="/admin"
          className="admin-topbar-brand"
          aria-label="Sisters Flowers"
        >
          <Image
            src="/brand/mark-white.png"
            alt=""
            width={28}
            height={28}
            priority
          />
        </Link>
        <p className="admin-topbar-title">{labels.menu}</p>
        <button
          type="button"
          className="admin-topbar-menu"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? labels.menuClose : labels.menuOpen}
        </button>
      </header>

      <aside className="admin-nav admin-nav-desktop">
        <Link
          href="/admin"
          className="admin-nav-brand"
          aria-label="Sisters Flowers"
        >
          <Image
            src="/brand/mark-white.png"
            alt="Sisters Flowers"
            width={44}
            height={44}
            priority
          />
        </Link>
        {navLinks}
        {foot({ includePush: !isMobileNav })}
      </aside>

      <div
        className={open ? "admin-drawer-backdrop on" : "admin-drawer-backdrop"}
        aria-hidden={!open}
        onClick={() => setOpen(false)}
      />
      <aside
        id={panelId}
        className={open ? "admin-drawer on" : "admin-drawer"}
        aria-hidden={!open}
      >
        <div className="admin-drawer-head">
          <Link
            href="/admin"
            className="admin-nav-brand"
            aria-label="Sisters Flowers"
            onClick={() => setOpen(false)}
          >
            <Image
              src="/brand/mark-white.png"
              alt="Sisters Flowers"
              width={40}
              height={40}
              priority
            />
          </Link>
          <button
            type="button"
            className="admin-drawer-close"
            onClick={() => setOpen(false)}
          >
            {labels.menuClose}
          </button>
        </div>
        {navLinks}
        {foot({ includePush: isMobileNav })}
      </aside>
    </>
  );
}

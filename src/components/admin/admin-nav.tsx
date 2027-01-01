"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { logoutAction } from "@/app/admin/actions";
import { AdminLangSwitch } from "@/components/admin-lang-switch";
import {
  NAV_EXPANSION_KEY,
  navExpansionScope,
  readNavExpansion,
  writeNavExpansion,
} from "./admin-nav-expansion";
import { groupExpanded, hasMoreNavBelow, linkActive, visibleNavGroups } from "./admin-nav-groups";
import {
  StaffPushToggle,
  type StaffPushLabels,
} from "@/components/admin/staff-push-toggle";
import type { AdminLocale } from "@/i18n/admin-dictionaries";
import {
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
  builderSettings: string;
  addonsMenu: string;
  shoppingMenu: string;
  seoMenu: string;
  orders: string;
  studio: string;
  customers: string;
  inquiries: string;
  ivory: string;
  ivoryWaiting: string;
  ivoryWaitingOne: string;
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
  scrollMore: string;
  groupMarketing: string;
  groupFinance: string;
  groupWebsite: string;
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

function tabStorage(): Storage | null {
  try { return window.sessionStorage; } catch { return null; }
}

const EMPTY_EXPANSION: Record<string, boolean> = {};

export function AdminNav({
  locale,
  labels,
  role,
  cityScope,
  staffId,
  staffName,
  push = null,
  ivoryUnread = 0,
}: {
  locale: AdminLocale;
  labels: AdminNavLabels;
  role: StaffRole;
  cityScope: CityScope;
  staffId: string;
  staffName: string;
  ivoryUnread?: number;
  push?: {
    initiallyEnabled: boolean;
    labels: StaffPushLabels;
  } | null;
}) {
  const pathname = usePathname() || "/admin";
  const [openPath, setOpenPath] = useState<string | null>(null);
  const open = openPath === pathname;
  /** Match admin.css drawer breakpoint so only one push toggle is mounted. */
  const [isMobileNav, setIsMobileNav] = useState(false);
  const panelId = useId();
  const menuButton = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLElement>(null);
  const groups = useMemo(() => visibleNavGroups(role), [role]);
  const expandableKeys = useMemo(
    () => groups.filter((group) => group.items.length > 0).map((group) => group.key),
    [groups],
  );
  const scope = navExpansionScope(staffId, role, cityScope);
  const [expansion, setExpansion] = useState<{
    scope: string;
    values: Record<string, boolean>;
  }>({ scope: "", values: {} });
  const expandedValues = expansion.scope === scope ? expansion.values : EMPTY_EXPANSION;
  const [moreBelow, setMoreBelow] = useState({ desktop: false, mobile: false });
  const navRefs = useRef<{ desktop: HTMLElement | null; mobile: HTMLElement | null }>({
    desktop: null, mobile: null,
  });
  const closeMenu = () => setOpenPath(null);
  const toggleGroup = (key: string, value: boolean) => {
    if (!expandableKeys.includes(key)) return;
    const values = { ...expandedValues, [key]: !value };
    setExpansion({ scope, values });
    const storage = tabStorage();
    if (storage) writeNavExpansion(storage, scope, expandableKeys, values);
  };

  useEffect(() => {
    const storage = tabStorage();
    const values = storage ? readNavExpansion(storage, scope, expandableKeys) : {};
    // Restore after hydration: the initial render must match server markup.
    let active = true;
    queueMicrotask(() => {
      if (active) setExpansion({ scope, values });
    });
    return () => { active = false; };
  }, [scope, expandableKeys]);

  useEffect(() => {
    const update = () => {
      const needsHint = (nav: HTMLElement | null) =>
        !!nav && hasMoreNavBelow(nav.scrollHeight, nav.clientHeight, nav.scrollTop);
      const desktop = needsHint(navRefs.current.desktop);
      const mobile = needsHint(navRefs.current.mobile);
      setMoreBelow((current) =>
        current.desktop === desktop && current.mobile === mobile ? current : { desktop, mobile },
      );
    };
    const observer = new ResizeObserver(update);
    const navs = Object.values(navRefs.current);
    for (const nav of navs) {
      if (!nav) continue;
      observer.observe(nav);
      for (const group of nav.children) observer.observe(group);
      nav.addEventListener("scroll", update, { passive: true });
    }
    update();
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
      for (const nav of navs) nav?.removeEventListener("scroll", update);
    };
  }, [expandedValues, pathname, open, isMobileNav, role]);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 900px)");
    const sync = () => setIsMobileNav(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!open) return;
    drawer.current?.querySelector<HTMLButtonElement>(".admin-drawer-close")?.focus();
    const nav = navRefs.current.mobile;
    const activeLink = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && activeLink) {
      const bounds = nav.getBoundingClientRect();
      const active = activeLink.getBoundingClientRect();
      if (active.top < bounds.top) nav.scrollTop += active.top - bounds.top;
      else if (active.bottom > bounds.bottom) nav.scrollTop += active.bottom - bounds.bottom;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenPath(null);
        menuButton.current?.focus();
      }
      if (e.key !== "Tab" || !drawer.current) return;
      const focusable = Array.from(drawer.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), select:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )).filter((element) => element.getClientRects().length > 0);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  const navLinks = (instance: "desktop" | "mobile") => (
    <div className="admin-nav-scroll">
    <nav
      ref={(node) => { navRefs.current[instance] = node; }}
      className="admin-nav-links"
      aria-label={labels.menu}
    >
      {groups.map((group) => {
        const active = (group.href ? linkActive(pathname, group.href) : false)
          || group.items.some((item) => linkActive(pathname, item.href));
        const hasChildren = group.items.length > 0;
        const isExpanded = groupExpanded(expandedValues, group.key, active);
        const childId = `${panelId}-${instance}-${group.key}`;
        return (
        <div
          key={group.key}
          className={`admin-nav-group${active ? " active" : ""}`}
        >
          <div className="admin-nav-group-head">
            {group.href ? (
              <Link
                href={group.href}
                className={`admin-nav-link admin-nav-parent${active ? " on" : ""}`}
                aria-current={linkActive(pathname, group.href) ? "page" : undefined}
                onClick={closeMenu}
              >
                <span>{labels[group.labelKey]}</span>
                {group.key === "ivory" && ivoryUnread > 0 ? (
                  <span className="admin-nav-badge" aria-label={
                    (ivoryUnread === 1 ? labels.ivoryWaitingOne : labels.ivoryWaiting)
                      .replace("{count}", String(ivoryUnread))
                  }>
                    {ivoryUnread > 99 ? "99+" : ivoryUnread}
                  </span>
                ) : null}
              </Link>
            ) : (
              <button
                type="button"
                className={`admin-nav-link admin-nav-parent${active ? " on" : ""}`}
                aria-expanded={isExpanded}
                aria-controls={childId}
                onClick={() => toggleGroup(group.key, isExpanded)}
              >
                <span>{labels[group.labelKey]}</span>
                <span aria-hidden="true">{isExpanded ? "−" : "+"}</span>
              </button>
            )}
            {hasChildren && group.href ? (
              <button
                type="button"
                className="admin-nav-expand"
                aria-label={`${labels[group.labelKey]} — ${isExpanded ? labels.menuClose : labels.menuOpen}`}
                aria-expanded={isExpanded}
                aria-controls={childId}
                onClick={() => toggleGroup(group.key, isExpanded)}
              >
                <span aria-hidden="true">{isExpanded ? "−" : "+"}</span>
              </button>
            ) : null}
          </div>
          {hasChildren ? <div id={childId} className="admin-nav-children" hidden={!isExpanded}>
          {group.items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={
                linkActive(pathname, item.href)
                  ? "admin-nav-link on"
                  : "admin-nav-link"
              }
              aria-current={linkActive(pathname, item.href) ? "page" : undefined}
              onClick={closeMenu}
            >
              <span>{labels[item.key]}</span>
            </Link>
          ))}
          </div> : null}
        </div>
      ); })}
    </nav>
    {moreBelow[instance] ? (
      <div className="admin-nav-scroll-hint" aria-hidden="true">
        {labels.scrollMore} <span>↓</span>
      </div>
    ) : null}
    </div>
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
        onClick={closeMenu}
      >
        {labels.viewShop}
      </a>
      <div className="admin-nav-tools">
        <AdminLangSwitch locale={locale} />
        <form
          action={logoutAction}
          className="admin-logout-form"
          onSubmit={() => {
            try { tabStorage()?.removeItem(NAV_EXPANSION_KEY); } catch { /* unavailable */ }
          }}
        >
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
          ref={menuButton}
          type="button"
          className="admin-topbar-menu"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpenPath(open ? null : pathname)}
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
        {navLinks("desktop")}
        {foot({ includePush: !isMobileNav })}
      </aside>

      <div
        className={open ? "admin-drawer-backdrop on" : "admin-drawer-backdrop"}
        aria-hidden={!open}
        onClick={() => {
          closeMenu();
          menuButton.current?.focus();
        }}
      />
      <aside
        ref={drawer}
        id={panelId}
        className={open ? "admin-drawer on" : "admin-drawer"}
        aria-hidden={!open}
        inert={!open}
      >
        <div className="admin-drawer-head">
          <Link
            href="/admin"
            className="admin-nav-brand"
            aria-label="Sisters Flowers"
            onClick={closeMenu}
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
            onClick={() => {
              closeMenu();
              menuButton.current?.focus();
            }}
          >
            {labels.menuClose}
          </button>
        </div>
        {navLinks("mobile")}
        {foot({ includePush: isMobileNav })}
      </aside>
    </>
  );
}

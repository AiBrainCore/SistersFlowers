import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { after } from "next/server";
import { requireStaff } from "@/lib/admin-auth";
import {
  canAccessSection,
  type StaffRole,
} from "@/lib/staff-roles";
import { canEnableStaffPush } from "@/lib/staff-push";
import { getAdminT } from "@/lib/admin-locale";
import { AdminNav } from "@/components/admin/admin-nav";
import { AdminProductionSound } from "@/components/admin/admin-production-sound";
import { AdminCityBar } from "@/components/admin/admin-city-bar";
import { readAdminCityView } from "@/lib/admin-city-context";
import { prisma } from "@/lib/db";

function reportSlowAdminPage(started: number, section: string) {
  const durationMs = Date.now() - started;
  if (durationMs >= 2500) {
    // Only the route section and elapsed time; never log user or order data.
    console.info("[admin-page] slow response", JSON.stringify({
      section,
      durationMs,
    }));
  }
}

export async function AdminShell({
  children,
  title,
  /** Section key from staff-roles (products, shopping, …). */
  section,
  minRole,
  hideCityBar = false,
  actions,
}: {
  children: React.ReactNode;
  title: string;
  section?: string;
  minRole?: StaffRole;
  hideCityBar?: boolean;
  /** Primary page actions shown beside the shared city selector. */
  actions?: React.ReactNode;
}) {
  const requestHeaders = await headers();
  const started = Number(requestHeaders.get("x-admin-start-ms"));
  const sectionName = requestHeaders.get("x-pathname")?.split("/")[2] || "dashboard";
  if (Number.isFinite(started) && started > 0) {
    after(() => reportSlowAdminPage(started, sectionName));
  }
  const staff = await requireStaff(minRole ? { minRole } : undefined);
  if (section && !canAccessSection(staff.role, section)) {
    redirect("/admin?denied=1");
  }

  const [{ locale, t }, cityView] = await Promise.all([
    getAdminT(),
    readAdminCityView(staff.cityScope),
  ]);
  const showPush = canEnableStaffPush(staff.role);
  const showSound = canAccessSection(staff.role, "orders");
  const showCityBar = !hideCityBar && staff.cityScope === "both";
  const ivoryUnread = canAccessSection(staff.role, "ivory")
    ? await prisma.ivoryConversation.count({
        where: {
          status: "waiting_staff",
          ...(cityView === "all" ? {} : { citySlug: cityView }),
        },
      })
    : 0;
  // Skip DB push lookup — StaffPushToggle reads the live browser subscription.

  return (
    <div className="admin-shell">
      <AdminNav
        locale={locale}
        role={staff.role}
        cityScope={staff.cityScope}
        staffId={staff.id}
        staffName={staff.name}
        ivoryUnread={ivoryUnread}
        push={
          showPush
            ? {
                initiallyEnabled: false,
                labels: {
                  enable: t.push.enable,
                  enabled: t.push.enabled,
                  disable: t.push.disable,
                  unsupported: t.push.unsupported,
                  denied: t.push.denied,
                  iosHint: t.push.iosHint,
                  error: t.push.error,
                  missingKeys: t.push.missingKeys,
                  test: t.push.test,
                  testOk: t.push.testOk,
                  testNoDevice: t.push.testNoDevice,
                  testNoSubscribers: t.push.testNoSubscribers,
                  testSendFailed: t.push.testSendFailed,
                  testError: t.push.testError,
                  sessionExpired: t.push.sessionExpired,
                  reenableHint: t.push.reenableHint,
                },
              }
            : null
        }
        labels={{
          dashboard: t.nav.dashboard,
          products: t.nav.products,
          reviews: t.nav.reviews,
          addons: t.nav.addons,
          vouchers: t.nav.vouchers,
          promotions: t.nav.promotions,
          delivery: t.nav.delivery,
          payments: t.nav.payments,
          shopping: t.nav.shopping,
          seo: t.nav.seo,
          reports: t.nav.reports,
          invoices: t.nav.invoices,
          builder: t.nav.builder,
          builderSettings: t.nav.builderSettings,
          addonsMenu: t.nav.addonsMenu,
          shoppingMenu: t.nav.shoppingMenu,
          seoMenu: t.nav.seoMenu,
          orders: t.nav.orders,
          studio: t.nav.studio,
          customers: t.nav.customers,
          inquiries: t.nav.inquiries,
          ivory: t.nav.ivory,
          ivoryWaiting: t.nav.ivoryWaiting,
          ivoryWaitingOne: t.nav.ivoryWaitingOne,
          b2bContacts: t.nav.b2bContacts,
          journal: t.nav.journal,
          workshops: t.nav.workshops,
          homepageHero: t.nav.homepageHero,
          staff: t.nav.staff,
          viewShop: t.nav.viewShop,
          logout: t.nav.logout,
          menu: t.nav.menu,
          menuOpen: t.nav.menuOpen,
          menuClose: t.nav.menuClose,
          scrollMore: t.nav.scrollMore,
          groupMarketing: t.nav.groupMarketing,
          groupFinance: t.nav.groupFinance,
          groupWebsite: t.nav.groupWebsite,
          signedInAs: t.nav.signedInAs,
          cityDaNang: t.nav.cityDaNang,
          cityDaLat: t.nav.cityDaLat,
          cityBoth: t.nav.cityBoth,
          roleOwner: t.nav.roleOwner,
          roleManager: t.nav.roleManager,
          roleFlorist: t.nav.roleFlorist,
          roleViewer: t.nav.roleViewer,
          roleAccountant: t.nav.roleAccountant,
        }}
      />
      <main className="admin-main">
        <div className={`admin-page-head${actions ? " has-actions" : ""}`}>
          <h1 className="admin-page-title">{title}</h1>
          {actions || showCityBar || showSound ? (
            <div className="admin-page-toolbar">
              {showSound ? (
                <AdminProductionSound
                  labels={{
                    enableSound: t.orders.alertsSoundOff,
                    muteSound: t.orders.alertsSoundOn,
                    soundHint: t.orders.alertsSoundHint,
                  }}
                />
              ) : null}
              {actions ? <div className="admin-page-actions">{actions}</div> : null}
              {showCityBar ? (
                <AdminCityBar
                  view={cityView}
                  canSwitch
                  labels={{
                    all: t.nav.cityViewAll,
                    danang: t.nav.cityDaNang,
                    dalat: t.nav.cityDaLat,
                    group: t.nav.cityViewLabel,
                  }}
                />
              ) : null}
            </div>
          ) : null}
        </div>
        {children}
      </main>
    </div>
  );
}

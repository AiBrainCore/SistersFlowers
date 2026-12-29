import Link from "next/link";
import { AdminShell } from "@/app/admin/_shell";
import { StudioOrderForm } from "@/components/admin/studio-order-form";
import { requireStaff } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { getAdminT } from "@/lib/admin-locale";

export default async function AdminNewOrderPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await requireStaff({ minRole: "florist" });
  const { locale, t } = await getAdminT();
  const raw = await searchParams;
  const errorRaw = Array.isArray(raw.error) ? raw.error[0] : raw.error;
  const error =
    errorRaw === "1" ||
    errorRaw === "payment_required" ||
    errorRaw === "deposit_required" ||
    errorRaw === "deposit_permission" ||
    errorRaw === "quote_required" ||
    errorRaw === "source_required" ||
    (typeof errorRaw === "string" && errorRaw.startsWith("billing_")) ||
    (typeof errorRaw === "string" && errorRaw.startsWith("customer_"))
      ? errorRaw
      : undefined;
  const denied = raw.denied === "city";

  const branches = await prisma.branch.findMany({
    where: {
      status: "open",
      ...(staff.cityScope === "both"
        ? {}
        : { city: { slug: staff.cityScope } }),
    },
    include: { city: true },
    orderBy: [{ sortOrder: "asc" }, { nameEn: "asc" }],
  });

  const { savedBusinessBillingForStaff } = await import("@/lib/invoices/saved-billing");
  const savedBilling =
    staff.role === "owner" || staff.role === "manager"
      ? await savedBusinessBillingForStaff(staff)
      : [];

  return (
    <AdminShell title={t.orders.newOrder} section="orders" hideCityBar>
      {denied ? (
        <p className="admin-banner-err">{t.staff.denied}</p>
      ) : null}
      <p style={{ marginBottom: 16 }}>
        <Link href="/admin/orders" className="admin-btn secondary">
          ← {t.orders.title}
        </Link>
      </p>
      <StudioOrderForm
        locale={locale}
        t={t}
        error={error}
        savedBilling={savedBilling}
        branches={branches.map((b) => ({
          id: b.id,
          nameEn: b.city.nameEn,
          nameVi: b.city.nameVi,
          slug: b.slug,
          citySlug: b.city.slug,
        }))}
      />
    </AdminShell>
  );
}

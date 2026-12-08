import Link from "next/link";
import { AdminShell } from "@/app/admin/_shell";
import { StudioOrderForm } from "@/components/admin/studio-order-form";
import { requireStaff } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { getAdminT } from "@/lib/admin-locale";

export default async function AdminNewStudioOrderPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await requireStaff({ minRole: "florist" });
  const { locale, t } = await getAdminT();
  const raw = await searchParams;
  const error = raw.error === "1";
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

  return (
    <AdminShell title={t.studio.new} section="studio">
      <p style={{ maxWidth: 720, opacity: 0.8, marginTop: 0 }}>{t.studio.intro}</p>
      {denied ? (
        <p className="admin-banner-err">{t.staff.denied}</p>
      ) : null}
      <p style={{ marginBottom: 16 }}>
        <Link href="/admin/studio-orders" className="admin-btn secondary">
          ← {t.studio.list}
        </Link>
      </p>
      <StudioOrderForm
        locale={locale}
        t={t}
        error={error}
        branches={branches.map((b) => ({
          id: b.id,
          // City label only — “Sisters Flowers …” is redundant in admin.
          nameEn: b.city.nameEn,
          nameVi: b.city.nameVi,
          slug: b.slug,
        }))}
      />
    </AdminShell>
  );
}

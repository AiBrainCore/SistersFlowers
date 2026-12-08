import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { WorkshopForm } from "@/app/admin/workshops/workshop-form";
import { getAdminT } from "@/lib/admin-locale";
import { getWorkshopById } from "@/lib/workshops/db";

export default async function AdminWorkshopEditPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const [workshop, { t }] = await Promise.all([
    getWorkshopById(id),
    getAdminT(),
  ]);
  if (!workshop) notFound();

  return (
    <AdminShell title={t.workshops.editTitle} section="workshops">
      <p style={{ marginTop: 0, display: "flex", gap: 12, flexWrap: "wrap" }}>
        <Link href="/admin/workshops">{t.common.backToList}</Link>
        <Link href={`/admin/workshops/${id}/registrations`}>
          {t.workshops.registrations}
        </Link>
        <Link href={`/en/workshops/${workshop.slug}`} target="_blank">
          Preview EN
        </Link>
      </p>
      {sp.saved ? (
        <p style={{ color: "#2f6b3a", fontWeight: 600 }}>{t.common.saved}</p>
      ) : null}
      <WorkshopForm workshop={workshop} t={t} />
    </AdminShell>
  );
}

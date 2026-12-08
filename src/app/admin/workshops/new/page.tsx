import Link from "next/link";
import { AdminShell } from "@/app/admin/_shell";
import { WorkshopForm } from "@/app/admin/workshops/workshop-form";
import { getAdminT } from "@/lib/admin-locale";

export default async function AdminWorkshopNewPage() {
  const { t } = await getAdminT();
  return (
    <AdminShell title={t.workshops.newTitle} section="workshops">
      <p style={{ marginTop: 0 }}>
        <Link href="/admin/workshops">{t.common.backToList}</Link>
      </p>
      <WorkshopForm t={t} />
    </AdminShell>
  );
}

import Link from "next/link";
import { AdminShell } from "@/app/admin/_shell";
import { B2bImportForm } from "@/app/admin/b2b-contacts/import-form";
import { getAdminT } from "@/lib/admin-locale";
import { requireB2bOwner } from "@/lib/b2b/auth";

export default async function AdminB2bImportPage() {
  await requireB2bOwner();
  const { t } = await getAdminT();
  const b = t.b2bContacts;

  return (
    <AdminShell title={b.importCsv} section="b2bContacts">
      <p style={{ marginBottom: 16 }}>
        <Link href="/admin/b2b-contacts">{b.back}</Link>
      </p>
      <p style={{ fontSize: 14, opacity: 0.75, maxWidth: 720, lineHeight: 1.7 }}>
        {b.intro}
      </p>
      <B2bImportForm
        labels={{
          importPreview: b.importPreview,
          importConfirm: b.importConfirm,
          validRows: b.validRows,
          issueRows: b.issueRows,
          city: b.city,
          cityUnknown: b.cityUnknown,
          cityDanang: b.cityDanang,
          cityDalat: b.cityDalat,
        }}
      />
    </AdminShell>
  );
}

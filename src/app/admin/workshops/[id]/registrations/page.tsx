import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { getAdminT } from "@/lib/admin-locale";
import {
  getWorkshopById,
  listRegistrationsForWorkshop,
} from "@/lib/workshops/db";
import { pickLocalized } from "@/lib/workshops/types";

export default async function AdminWorkshopRegistrationsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [workshop, regs, { locale, t }] = await Promise.all([
    getWorkshopById(id),
    listRegistrationsForWorkshop(id),
    getAdminT(),
  ]);
  if (!workshop) notFound();

  return (
    <AdminShell title={`${t.workshops.registrations} · ${pickLocalized(workshop.title, locale)}`} section="workshops">
      <p style={{ marginTop: 0 }}>
        <Link href={`/admin/workshops/${id}`}>{t.common.backToList}</Link>
      </p>
      {regs.length === 0 ? (
        <div className="admin-card">No registrations yet.</div>
      ) : (
        <div className="admin-card" style={{ padding: 0, overflowX: "auto" }}>
          <table className="admin-table">
            <thead>
              <tr>
                <th>Ref</th>
                <th>Session</th>
                <th>Guest</th>
                <th>Seats</th>
                <th>Package</th>
                <th>Status</th>
                <th>Payment</th>
              </tr>
            </thead>
            <tbody>
              {regs.map((r) => (
                <tr key={r.id}>
                  <td>{r.reference}</td>
                  <td>{r.session.sessionDate.toISOString().slice(0, 10)}</td>
                  <td>
                    {r.customerName}
                    <div style={{ fontSize: 12, opacity: 0.65 }}>
                      {r.phone}
                      {r.email ? ` · ${r.email}` : ""}
                    </div>
                  </td>
                  <td>
                    {r.seats} ({r.adults}A+{r.children}C) · {r.trees} tree(s)
                  </td>
                  <td>{pickLocalized(r.package.name, locale)}</td>
                  <td>{r.status}</td>
                  <td>{r.paymentStatus}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminShell>
  );
}

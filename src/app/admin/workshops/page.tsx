import Link from "next/link";
import { AdminShell } from "@/app/admin/_shell";
import { deleteWorkshopAction } from "@/app/admin/workshops/actions";
import { getAdminT } from "@/lib/admin-locale";
import { listAllWorkshops } from "@/lib/workshops/db";
import { pickLocalized } from "@/lib/workshops/types";

export default async function AdminWorkshopsPage() {
  const [workshops, { locale, t }] = await Promise.all([
    listAllWorkshops(),
    getAdminT(),
  ]);

  return (
    <AdminShell title={t.workshops.title} section="workshops">
      <p style={{ fontSize: 14, opacity: 0.75, maxWidth: 720, marginTop: 0 }}>
        {t.workshops.intro}
      </p>
      <div style={{ marginBottom: 20, display: "flex", gap: 10, flexWrap: "wrap" }}>
        <Link href="/admin/workshops/new" className="admin-btn">
          {t.workshops.add}
        </Link>
      </div>

      {workshops.length === 0 ? (
        <div className="admin-card">{t.workshops.empty}</div>
      ) : (
        <div className="admin-card" style={{ padding: 0, overflowX: "auto" }}>
          <table className="admin-table">
            <thead>
              <tr>
                <th>{t.common.name}</th>
                <th>{t.common.status}</th>
                <th>{t.workshops.sessions}</th>
                <th>{t.workshops.registrations}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {workshops.map((w) => (
                <tr key={w.id}>
                  <td>
                    <strong>{pickLocalized(w.title, locale)}</strong>
                    <div style={{ opacity: 0.55, fontSize: 12 }}>{w.slug}</div>
                  </td>
                  <td>{w.status}</td>
                  <td>
                    {w.sessions
                      .map((s) => s.sessionDate.toISOString().slice(0, 10))
                      .join(", ") || "—"}
                  </td>
                  <td>{w._count.registrations}</td>
                  <td>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <Link
                        href={`/admin/workshops/${w.id}`}
                        className="admin-btn secondary"
                      >
                        {t.common.edit}
                      </Link>
                      <Link
                        href={`/admin/workshops/${w.id}/registrations`}
                        className="admin-btn secondary"
                      >
                        {t.workshops.registrations}
                      </Link>
                      <form action={deleteWorkshopAction}>
                        <input type="hidden" name="id" value={w.id} />
                        <button type="submit" className="admin-btn secondary">
                          {t.common.delete}
                        </button>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminShell>
  );
}

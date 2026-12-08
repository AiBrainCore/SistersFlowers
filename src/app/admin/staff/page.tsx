import { AdminShell } from "@/app/admin/_shell";
import {
  createStaffAction,
  updateStaffAction,
} from "@/app/admin/staff/actions";
import { requireStaff } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { getAdminT } from "@/lib/admin-locale";
import { CITY_SCOPES, STAFF_ROLES } from "@/lib/staff-roles";

export default async function AdminStaffPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string; denied?: string }>;
}) {
  await requireStaff({ minRole: "owner" });
  const { t } = await getAdminT();
  const { saved, error, denied } = await searchParams;
  const staff = await prisma.staffUser.findMany({
    orderBy: [{ role: "desc" }, { name: "asc" }],
  });

  return (
    <AdminShell title={t.staff.title} section="staff">
      <p style={{ maxWidth: 720, lineHeight: 1.55, opacity: 0.85, marginTop: 0 }}>
        {t.staff.intro}
      </p>

      {saved ? (
        <p className="admin-banner-ok">{t.common.saved}</p>
      ) : null}
      {denied ? (
        <p className="admin-banner-err">{t.staff.denied}</p>
      ) : null}
      {error === "exists" ? (
        <p className="admin-banner-err">{t.staff.errorExists}</p>
      ) : null}
      {error === "lastowner" ? (
        <p className="admin-banner-err">{t.staff.errorLastOwner}</p>
      ) : null}
      {error === "1" ? (
        <p className="admin-banner-err">{t.staff.errorGeneric}</p>
      ) : null}

      <div className="admin-card" style={{ marginBottom: 24 }}>
        <h2 style={{ fontFamily: "serif", marginTop: 0 }}>{t.staff.addTitle}</h2>
        <form action={createStaffAction} className="admin-grid-2">
          <label className="admin-field">
            <span>{t.staff.name}</span>
            <input name="name" required />
          </label>
          <label className="admin-field">
            <span>{t.staff.email}</span>
            <input name="email" type="email" required />
          </label>
          <label className="admin-field">
            <span>{t.staff.password}</span>
            <input name="password" type="password" minLength={8} required />
          </label>
          <label className="admin-field">
            <span>{t.staff.role}</span>
            <select name="role" defaultValue="florist">
              {STAFF_ROLES.map((r) => (
                <option key={r} value={r}>
                  {t.staff.roles[r]}
                </option>
              ))}
            </select>
          </label>
          <label className="admin-field">
            <span>{t.staff.cityScope}</span>
            <select name="cityScope" defaultValue="danang">
              {CITY_SCOPES.map((c) => (
                <option key={c} value={c}>
                  {t.staff.cities[c]}
                </option>
              ))}
            </select>
          </label>
          <div style={{ alignSelf: "end" }}>
            <button type="submit" className="admin-btn">
              {t.staff.create}
            </button>
          </div>
        </form>
        <p style={{ fontSize: 12, opacity: 0.65, marginBottom: 0 }}>
          {t.staff.passwordHint}
        </p>
      </div>

      <div className="admin-card">
        <h2 style={{ fontFamily: "serif", marginTop: 0 }}>{t.staff.listTitle}</h2>
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 20 }}>
          {staff.map((row) => (
            <li
              key={row.id}
              style={{
                borderTop: "1px solid rgba(26,23,20,0.08)",
                paddingTop: 16,
              }}
            >
              <form action={updateStaffAction} className="admin-grid-2">
                <input type="hidden" name="id" value={row.id} />
                <label className="admin-field">
                  <span>{t.staff.name}</span>
                  <input name="name" defaultValue={row.name} required />
                </label>
                <label className="admin-field">
                  <span>{t.staff.email}</span>
                  <input value={row.email} disabled readOnly />
                </label>
                <label className="admin-field">
                  <span>{t.staff.role}</span>
                  <select name="role" defaultValue={row.role}>
                    {STAFF_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {t.staff.roles[r]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="admin-field">
                  <span>{t.staff.cityScope}</span>
                  <select name="cityScope" defaultValue={row.cityScope}>
                    {CITY_SCOPES.map((c) => (
                      <option key={c} value={c}>
                        {t.staff.cities[c]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="admin-field">
                  <span>{t.staff.newPassword}</span>
                  <input
                    name="password"
                    type="password"
                    minLength={8}
                    placeholder={t.staff.newPasswordPlaceholder}
                  />
                </label>
                <label
                  className="admin-field"
                  style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
                >
                  <input
                    type="checkbox"
                    name="active"
                    defaultChecked={row.active}
                  />
                  <span>{t.staff.active}</span>
                </label>
                <div style={{ alignSelf: "end" }}>
                  <button type="submit" className="admin-btn secondary">
                    {t.common.update}
                  </button>
                </div>
              </form>
            </li>
          ))}
        </ul>
      </div>
    </AdminShell>
  );
}

import Link from "next/link";
import { AdminShell } from "@/app/admin/_shell";
import {
  createStaffAction,
  setStaffActiveAction,
  updateStaffAction,
} from "@/app/admin/staff/actions";
import { PasswordField } from "@/components/admin/password-field";
import { StaffDeleteButton } from "@/components/admin/staff-delete-button";
import { requireStaff } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { getAdminT } from "@/lib/admin-locale";
import {
  CITY_SCOPES,
  STAFF_ROLES,
  isCityScope,
  isStaffRole,
  type CityScope,
  type StaffRole,
} from "@/lib/staff-roles";

function roleLabel(
  role: string,
  labels: Record<StaffRole, string>,
) {
  return isStaffRole(role) ? labels[role] : role;
}

function cityLabel(
  scope: string,
  labels: Record<CityScope, string>,
) {
  return isCityScope(scope) ? labels[scope] : scope;
}

export default async function AdminStaffPage({
  searchParams,
}: {
  searchParams: Promise<{
    saved?: string;
    deleted?: string;
    error?: string;
    denied?: string;
    edit?: string;
  }>;
}) {
  const actor = await requireStaff({ minRole: "owner" });
  const { t } = await getAdminT();
  const { saved, deleted, error, denied, edit } = await searchParams;
  const staff = await prisma.staffUser.findMany({
    orderBy: [{ active: "desc" }, { role: "desc" }, { name: "asc" }],
  });
  const editing = edit ? staff.find((row) => row.id === edit) : null;

  return (
    <AdminShell title={t.staff.title} section="staff">
      <p className="admin-staff-intro">{t.staff.intro}</p>

      {saved ? <p className="admin-banner-ok">{t.common.saved}</p> : null}
      {deleted ? <p className="admin-banner-ok">{t.staff.deleted}</p> : null}
      {denied ? <p className="admin-banner-err">{t.staff.denied}</p> : null}
      {error === "exists" ? (
        <p className="admin-banner-err">{t.staff.errorExists}</p>
      ) : null}
      {error === "lastowner" ? (
        <p className="admin-banner-err">{t.staff.errorLastOwner}</p>
      ) : null}
      {error === "self" ? (
        <p className="admin-banner-err">{t.staff.errorSelf}</p>
      ) : null}
      {error === "1" ? (
        <p className="admin-banner-err">{t.staff.errorGeneric}</p>
      ) : null}

      <div className="admin-card admin-staff-add">
        <div className="admin-staff-card-head">
          <h2>{t.staff.addTitle}</h2>
          <p>{t.staff.passwordHint}</p>
        </div>
        <form action={createStaffAction} className="admin-staff-add-form">
          <label className="admin-field">
            <span>{t.staff.name}</span>
            <input name="name" required autoComplete="off" />
          </label>
          <label className="admin-field">
            <span>{t.staff.email}</span>
            <input name="email" type="email" required autoComplete="off" />
          </label>
          <PasswordField
            name="password"
            label={t.staff.password}
            required
            minLength={8}
            autoComplete="new-password"
          />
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
          <label className="admin-field">
            <span>{t.staff.notifyLocale}</span>
            <select name="notifyLocale" defaultValue="vi">
              <option value="vi">{t.staff.notifyLocales.vi}</option>
              <option value="en">{t.staff.notifyLocales.en}</option>
            </select>
          </label>
          <button type="submit" className="admin-btn admin-staff-add-btn">
            {t.staff.create}
          </button>
        </form>
      </div>

      {editing ? (
        <div className="admin-card admin-staff-edit">
          <div className="admin-staff-card-head">
            <h2>
              {t.common.edit}: {editing.name}
            </h2>
            <Link href="/admin/staff" className="admin-btn secondary admin-btn-sm">
              {t.common.backToList}
            </Link>
          </div>
          <form action={updateStaffAction} className="admin-staff-edit-form">
            <input type="hidden" name="id" value={editing.id} />
            <label className="admin-field">
              <span>{t.staff.name}</span>
              <input name="name" defaultValue={editing.name} required />
            </label>
            <label className="admin-field">
              <span>{t.staff.email}</span>
              <input value={editing.email} disabled readOnly />
            </label>
            <label className="admin-field">
              <span>{t.staff.role}</span>
              <select name="role" defaultValue={editing.role}>
                {STAFF_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {t.staff.roles[r]}
                  </option>
                ))}
              </select>
            </label>
            <label className="admin-field">
              <span>{t.staff.cityScope}</span>
              <select name="cityScope" defaultValue={editing.cityScope}>
                {CITY_SCOPES.map((c) => (
                  <option key={c} value={c}>
                    {t.staff.cities[c]}
                  </option>
                ))}
              </select>
            </label>
            <label className="admin-field">
              <span>{t.staff.notifyLocale}</span>
              <select
                name="notifyLocale"
                defaultValue={
                  editing.notifyLocale === "en" ? "en" : "vi"
                }
              >
                <option value="vi">{t.staff.notifyLocales.vi}</option>
                <option value="en">{t.staff.notifyLocales.en}</option>
              </select>
            </label>
            <PasswordField
              name="password"
              label={t.staff.newPassword}
              minLength={8}
              autoComplete="new-password"
              placeholder={t.staff.newPasswordPlaceholder}
            />
            <label className="admin-staff-active-check">
              <input
                type="checkbox"
                name="active"
                defaultChecked={editing.active}
              />
              <span>{t.staff.active}</span>
            </label>
            <button type="submit" className="admin-btn">
              {t.common.update}
            </button>
          </form>
        </div>
      ) : null}

      <div className="admin-card admin-staff-list-card">
        <div className="admin-staff-card-head">
          <h2>{t.staff.listTitle}</h2>
          <span className="admin-staff-count">
            {staff.length}
          </span>
        </div>
        <div className="admin-staff-table-wrap">
          <table className="admin-table admin-staff-table">
            <thead>
              <tr>
                <th>{t.staff.name}</th>
                <th>{t.staff.email}</th>
                <th>{t.staff.role}</th>
                <th>{t.staff.cityScope}</th>
                <th>{t.staff.status}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {staff.length === 0 ? (
                <tr>
                  <td colSpan={6} className="admin-staff-empty">
                    {t.staff.empty}
                  </td>
                </tr>
              ) : (
                staff.map((row) => {
                  const isSelf = row.id === actor.id;
                  const isEditing = editing?.id === row.id;
                  return (
                    <tr
                      key={row.id}
                      className={[
                        !row.active ? "is-inactive" : "",
                        isEditing ? "is-editing" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <td>
                        <strong>{row.name}</strong>
                        {isSelf ? (
                          <span className="admin-staff-you">{t.staff.you}</span>
                        ) : null}
                      </td>
                      <td className="admin-staff-mono">{row.email}</td>
                      <td>{roleLabel(row.role, t.staff.roles)}</td>
                      <td>{cityLabel(row.cityScope, t.staff.cities)}</td>
                      <td>
                        <form action={setStaffActiveAction} className="admin-staff-switch-form">
                          <input type="hidden" name="id" value={row.id} />
                          <input
                            type="hidden"
                            name="active"
                            value={row.active ? "0" : "1"}
                          />
                          <button
                            type="submit"
                            className={
                              row.active
                                ? "admin-switch on"
                                : "admin-switch"
                            }
                            aria-pressed={row.active}
                            title={
                              row.active
                                ? t.staff.active
                                : t.staff.inactive
                            }
                          >
                            <span className="admin-switch-track" aria-hidden>
                              <span className="admin-switch-knob" />
                            </span>
                            <span className="admin-switch-label">
                              {row.active ? t.staff.active : t.staff.inactive}
                            </span>
                          </button>
                        </form>
                      </td>
                      <td className="admin-staff-actions">
                        <Link
                          href={`/admin/staff?edit=${row.id}`}
                          className="admin-btn secondary admin-btn-sm"
                        >
                          {t.common.edit}
                        </Link>
                        {isSelf ? null : (
                          <StaffDeleteButton
                            id={row.id}
                            label={t.common.delete}
                            confirmMessage={t.staff.deleteConfirm.replace(
                              "{name}",
                              row.name,
                            )}
                          />
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AdminShell>
  );
}

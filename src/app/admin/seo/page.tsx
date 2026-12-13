import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import {
  processIndexNowAction,
  retryIndexNowAction,
  submitIndexNowGroupAction,
  submitIndexNowManualAction,
} from "@/app/admin/seo/actions";
import { prisma } from "@/lib/db";
import { getAdminT } from "@/lib/admin-locale";
import {
  indexNowCanSend,
  indexNowEnabled,
  indexNowKeyLocation,
} from "@/lib/indexnow/config";

export const dynamic = "force-dynamic";

export default async function AdminSeoPage() {
  await requireStaff({ minRole: "owner", pathname: "/admin/seo" });
  const { t } = await getAdminT();
  const rows = await prisma.indexNowSubmission.findMany({
    orderBy: { createdAt: "desc" },
    take: 40,
  });

  return (
    <AdminShell title={t.seo.title} section="shopping" minRole="owner">
      <div className="admin-card" style={{ display: "grid", gap: 10 }}>
        <p>
          {t.seo.enabled}: {indexNowEnabled() ? t.seo.yes : t.seo.no}
        </p>
        <p>
          {t.seo.canSend}: {indexNowCanSend() ? t.seo.yes : t.seo.no}
        </p>
        <p>
          {t.seo.keyFile}: {indexNowKeyLocation()}
        </p>
        <p>{t.seo.activationNote}</p>
      </div>

      <form action={submitIndexNowManualAction} className="admin-card" style={{ marginTop: 12 }}>
        <label>
          {t.seo.manualUrls}
          <textarea name="urls" rows={4} style={{ width: "100%", marginTop: 8 }} />
        </label>
        <button className="admin-btn" type="submit">
          {t.seo.submit}
        </button>
      </form>

      <form action={submitIndexNowGroupAction} className="admin-card" style={{ marginTop: 12 }}>
        <label>
          {t.seo.group}
          <select name="group" defaultValue="shop">
            <option value="home">home</option>
            <option value="shop">shop</option>
            <option value="delivery">delivery</option>
            <option value="contact">contact</option>
            <option value="journal">journal</option>
            <option value="workshops">workshops</option>
          </select>
        </label>
        <button className="admin-btn" type="submit">
          {t.seo.submitGroup}
        </button>
      </form>

      <form action={processIndexNowAction} style={{ marginTop: 12 }}>
        <button className="admin-btn" type="submit">
          {t.seo.process}
        </button>
      </form>

      <div className="admin-card" style={{ marginTop: 12 }}>
        <h2>{t.seo.recent}</h2>
        {rows.length === 0 ? <p>{t.seo.empty}</p> : null}
        <ul>
          {rows.map((row) => (
            <li key={row.id} style={{ marginBottom: 8 }}>
              <strong>{row.status}</strong> · {row.reason} · {row.attempts} ·{" "}
              {row.lastStatus ?? "—"} · {row.lastError || ""}
              {row.status === "failed" || row.status === "retry" ? (
                <form action={retryIndexNowAction} style={{ display: "inline" }}>
                  <input type="hidden" name="id" value={row.id} />
                  <button type="submit">{t.seo.retry}</button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </AdminShell>
  );
}

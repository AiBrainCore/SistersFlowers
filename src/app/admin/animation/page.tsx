import Link from "next/link";
import { AdminShell } from "@/app/admin/_shell";
import { getAdminT } from "@/lib/admin-locale";
import { requireStaff } from "@/lib/admin-auth";
import { canConfigureAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { listSeries } from "@/features/animation-studio/catalog";
import { localizedTitle } from "@/features/animation-studio/locale-text";
import { formatUsdMicros } from "@/features/animation-studio/money";
import { getStudioSettings } from "@/features/animation-studio/settings";
import { redirect } from "next/navigation";
import {
  createSeriesAction,
  seedIvoryAction,
  setStudioEnabledAction,
  updateBudgetAction,
} from "./actions";

export default async function AnimationStudioPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const { locale, t } = await getAdminT();
  const copy = t.animation;
  const settings = await getStudioSettings();
  const params = await searchParams;
  const canConfigure = canConfigureAnimationStudio(staff.role);
  const series = settings.enabled ? await listSeries() : [];

  return (
    <AdminShell title={copy.title} section="animation">
      <p className="admin-animation-intro">{copy.intro}</p>
      {params.error ? <p className="admin-animation-error">{copy.errorGeneric}: {params.error}</p> : null}

      <section className="admin-card admin-animation-stack">
        <p>
          {settings.enabled ? copy.enabledState : copy.disabledState}
        </p>
        <p>{copy.paidOff}</p>
        <p>{copy.publishingOff}</p>
        <p>{copy.outputSpec}</p>
        {canConfigure ? (
          <form action={setStudioEnabledAction}>
            <input type="hidden" name="enabled" value={settings.enabled ? "0" : "1"} />
            <button className="admin-btn" type="submit">
              {settings.enabled ? copy.disable : copy.enable}
            </button>
          </form>
        ) : null}
      </section>

      {settings.enabled && canConfigure ? (
        <section className="admin-card admin-animation-stack">
          <h2>{copy.budgetTitle}</h2>
          <p>{copy.limitsHint}</p>
          <form action={updateBudgetAction} className="admin-animation-grid">
            <label className="admin-field">
              <span>{copy.episodeLimit}</span>
              <input name="episodeLimit" defaultValue={formatUsdMicros(settings.episodeLimitMicros)} required />
            </label>
            <label className="admin-field">
              <span>{copy.dayLimit}</span>
              <input name="dayLimit" defaultValue={formatUsdMicros(settings.dayLimitMicros)} required />
            </label>
            <label className="admin-field">
              <span>{copy.monthLimit}</span>
              <input name="monthLimit" defaultValue={formatUsdMicros(settings.monthLimitMicros)} required />
            </label>
            <button className="admin-btn" type="submit">{copy.saveLimits}</button>
          </form>
        </section>
      ) : null}

      {settings.enabled ? (
        <>
          <section className="admin-card admin-animation-stack">
            <h2>{copy.seriesTitle}</h2>
            <p>
              <Link href="/admin/animation/jobs">{copy.jobs}</Link>
            </p>
            {series.length === 0 ? <p>{copy.emptySeries}</p> : null}
            <ul className="admin-animation-list">
              {series.map((row) => (
                <li key={row.id}>
                  <Link href={`/admin/animation/series/${row.id}`}>
                    {localizedTitle(locale, row)}
                  </Link>
                  <span> · {row.slug} · {row.status}</span>
                </li>
              ))}
            </ul>
            {canConfigure ? (
              <form action={seedIvoryAction}>
                <p>{copy.seedHint}</p>
                <button className="admin-btn secondary" type="submit">{copy.seedIvory}</button>
              </form>
            ) : null}
          </section>

          <section className="admin-card">
            <h2>{copy.createSeries}</h2>
            <form action={createSeriesAction} className="admin-animation-stack">
              <label className="admin-field">
                <span>{copy.slug}</span>
                <input name="slug" required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" />
              </label>
              {(["En", "Vi", "Ru", "Ko", "Zh"] as const).map((suffix) => (
                <label className="admin-field" key={`title${suffix}`}>
                  <span>{copy.titleLabel} {suffix.toUpperCase()}</span>
                  <input name={`title${suffix}`} required />
                </label>
              ))}
              {(["En", "Vi", "Ru", "Ko", "Zh"] as const).map((suffix) => (
                <label className="admin-field" key={`synopsis${suffix}`}>
                  <span>{copy.synopsis} {suffix.toUpperCase()}</span>
                  <input name={`synopsis${suffix}`} required />
                </label>
              ))}
              <label className="admin-field">
                <span>{copy.bibleNotes}</span>
                <textarea name="bibleNotes" />
              </label>
              <button className="admin-btn" type="submit">{copy.createSeries}</button>
            </form>
          </section>
        </>
      ) : (
        <p className="admin-card">{copy.disabled}</p>
      )}
    </AdminShell>
  );
}

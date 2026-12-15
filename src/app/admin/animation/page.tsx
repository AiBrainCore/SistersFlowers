import Link from "next/link";
import { AdminShell } from "@/app/admin/_shell";
import { getAdminT } from "@/lib/admin-locale";
import { requireStaff } from "@/lib/admin-auth";
import { canConfigureAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { localizedName, localizedTitle } from "@/features/animation-studio/locale-text";
import { getStudioSettings } from "@/features/animation-studio/settings";
import { listSeriesCards } from "@/features/animation-studio/studio-overview";
import { seriesVisibleToCity } from "@/features/animation-studio/series-access";
import { redirect } from "next/navigation";
import { seedIvoryAction } from "./actions";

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
  const series = settings.enabled
    ? (await listSeriesCards()).filter((row) => seriesVisibleToCity(row.cityScope, staff.cityScope))
    : [];

  return (
    <AdminShell title={copy.studioHome} section="animation">
      <p className="admin-animation-intro">{copy.intro}</p>
      {params.error ? <p className="admin-animation-error">{copy.errorGeneric}: {params.error}</p> : null}

      <nav className="admin-animation-hub" aria-label={copy.studioHome}>
        <Link href="/admin/animation/providers">{copy.providerSettings}</Link>
        {canConfigure ? <Link href="/admin/animation/settings/providers">{copy.providerKeySettings}</Link> : null}
        <Link href="/admin/animation/budget">{copy.budgetAnalytics}</Link>
        <Link href="/admin/animation/publishing">{copy.publishingCenter}</Link>
        <Link href="/admin/animation/advanced">{copy.advancedSettings}</Link>
        <Link href="/admin/animation/jobs">{copy.jobs}</Link>
        {canConfigure ? <Link href="/admin/animation/series/new">{copy.createSeriesWizard}</Link> : null}
      </nav>

      <section className="admin-card admin-animation-stack">
        <p>{settings.enabled ? copy.enabledState : copy.disabledState}</p>
        <p>{copy.settingEnabledHelp}</p>
        <p>{copy.paidOff}</p>
        <p>{copy.settingPaidHelp}</p>
        <p>{copy.publishingOff}</p>
        <p>{copy.settingPublishingHelp}</p>
      </section>

      {settings.enabled ? (
        <section className="admin-animation-stack">
          <h2>{copy.seriesTitle}</h2>
          {series.length === 0 ? <p className="admin-card">{copy.emptySeries}</p> : null}
          <div className="admin-animation-cards">
            {series.map((row) => {
              const episodes = row.seasons.reduce((sum, season) => sum + season._count.episodes, 0);
              const cover = row.coverId;
              return (
                <article key={row.id} className="admin-card admin-animation-stack">
                  {cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="admin-animation-cover" src={`/api/admin/animation/assets/${cover}`} alt="" />
                  ) : (
                    <p>{copy.noCover}</p>
                  )}
                  <h3>
                    <Link href={`/admin/animation/series/${row.id}`}>{localizedTitle(locale, row)}</Link>
                  </h3>
                  <p>{row.characters.map((character) => localizedName(locale, character)).join(" · ")}</p>
                  <p>{copy.characterCount}: {row.characters.length}</p>
                  <p>{copy.seasonCount}: {row.seasons.length}</p>
                  <p>{copy.episodeCount}: {episodes}</p>
                  <Link href={`/admin/animation/series/${row.id}/next-episode`}>{copy.nextEpisode}</Link>
                </article>
              );
            })}
          </div>
          {canConfigure ? (
            <form action={seedIvoryAction} className="admin-card admin-animation-stack">
              <p>{copy.seedHint}</p>
              <button className="admin-btn secondary" type="submit">{copy.seedIvory}</button>
            </form>
          ) : null}
        </section>
      ) : (
        <p className="admin-card">{copy.disabled}</p>
      )}
    </AdminShell>
  );
}

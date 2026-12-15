import Link from "next/link";
import { AdminShell } from "@/app/admin/_shell";
import { getAdminT } from "@/lib/admin-locale";
import { requireStaff } from "@/lib/admin-auth";
import { canConfigureAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { humanStatusFromEpisodeRow } from "@/features/animation-studio/episode-progress";
import { localizedTitle } from "@/features/animation-studio/locale-text";
import { getStudioSettings } from "@/features/animation-studio/settings";
import { listSeriesCards } from "@/features/animation-studio/studio-overview";
import { seriesVisibleToCity } from "@/features/animation-studio/series-access";
import { redirect } from "next/navigation";
import { seedIvoryAction } from "./actions";
import { StudioCmsNav } from "./studio-cms-nav";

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
    ? (await listSeriesCards())
      .filter((row) => seriesVisibleToCity(row.cityScope, staff.cityScope))
      .sort((a, b) => Number(b.slug === "ivory") - Number(a.slug === "ivory"))
    : [];
  const ivoryExists = series.some((row) => row.slug === "ivory");
  const totalEpisodes = series.reduce((sum, row) => sum + row.episodeCount, 0);
  const totalSeasons = series.reduce((sum, row) => sum + row.seasonCount, 0);

  return (
    <AdminShell title={copy.studioHome} section="animation">
      <StudioCmsNav copy={copy} active="series" />
      <header className="studio-home-header">
        <div>
          <p className="studio-home-tagline">{copy.studioTagline}</p>
          <p className="studio-home-summary">
            <strong>{copy.mySeries}</strong>
            {" "}
            {series.length} {copy.seriesCountLabel} · {totalSeasons} {copy.seasonCount.toLowerCase()} · {totalEpisodes} {copy.plannedEpisodesLabel}
          </p>
          <p className="studio-home-summary">{copy.cmsRoleHint}</p>
        </div>
        <div className="studio-home-actions">
          {canConfigure ? (
            <Link className="admin-btn" href="/admin/animation/series/new">+ {copy.createSeriesWizard}</Link>
          ) : null}
          {canConfigure ? (
            <Link className="admin-btn secondary" href="/admin/animation/publishing">{copy.navPublishing}</Link>
          ) : null}
          {canConfigure ? (
            <Link className="admin-btn secondary studio-settings-icon" href="/admin/animation/settings" aria-label={copy.studioSettings}>
              ⚙
            </Link>
          ) : null}
        </div>
      </header>

      {params.error ? <p className="admin-animation-error">{copy.errorGeneric}: {params.error}</p> : null}

      {!settings.enabled ? (
        <section className="admin-card admin-animation-stack">
          <p>{copy.disabledState}</p>
          <p>{copy.settingEnabledHelp}</p>
          {canConfigure ? <p><Link href="/admin/animation/settings">{copy.studioSettings}</Link></p> : null}
        </section>
      ) : (
        <>
          {series.length === 0 ? (
            <section className="admin-card admin-animation-stack">
              <p>{copy.emptySeries}</p>
              {canConfigure ? (
                <form action={seedIvoryAction} className="admin-animation-stack">
                  <p>{copy.seedHint}</p>
                  <button className="admin-btn secondary" type="submit">{copy.initializeSeriesTemplate}</button>
                </form>
              ) : null}
            </section>
          ) : (
            <section className="studio-catalog">
              {series.map((row) => {
                const title = localizedTitle(locale, row);
                const continueEpisode = row.continueEpisode;
                const isIvory = row.slug === "ivory";
                return (
                  <article key={row.id} className={`studio-series-card${isIvory ? " studio-series-card--featured" : ""}`}>
                    <div className="studio-series-cover">
                      {row.coverId ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={`/api/admin/animation/assets/${row.coverId}`} alt="" />
                      ) : (
                        <div className="studio-series-cover-empty">{copy.noCover}</div>
                      )}
                    </div>
                    <div className="studio-series-body">
                      <p className="studio-series-label">{copy.originalSeries}</p>
                      <h2>
                        <Link href={`/admin/animation/series/${row.id}`}>{title}</Link>
                      </h2>
                      <p className="studio-series-synopsis">{row.synopsisEn || copy.seriesWorkspaceHint}</p>
                      <p className="studio-series-meta">
                        {copy.seasonNumber} {row.seasonCount || 1} · {row.episodeCount} {copy.plannedEpisodesLabel} · {row.characters.length} {copy.characterCount.toLowerCase()}
                      </p>
                      <div className="studio-series-cta">
                        <Link className="admin-btn" href={`/admin/animation/series/${row.id}`}>{copy.openSeries}</Link>
                        {continueEpisode ? (
                          <Link className="admin-btn secondary" href={`/admin/animation/episodes/${continueEpisode.id}/produce`}>
                            {copy.continueCreating}
                          </Link>
                        ) : null}
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          )}

          {series.some((row) => row.continueEpisode) ? (
            <section className="studio-continue">
              <h2>{copy.continueWorking}</h2>
              <ul className="studio-continue-list">
                {series.filter((row) => row.continueEpisode).map((row) => {
                  const episode = row.continueEpisode!;
                  const status = humanStatusFromEpisodeRow({
                    currentScriptVersion: episode.currentScriptVersion,
                    productions: episode.productions,
                    scripts: [],
                  });
                  const statusLabel = status === "completed"
                    ? copy.statusCompleted
                    : status === "in_production"
                      ? copy.statusInProduction
                      : status === "working_draft" || status === "ready_for_review"
                        ? copy.statusWorkingDraft
                        : copy.statusPlanned;
                  return (
                    <li key={episode.id}>
                      <Link href={`/admin/animation/episodes/${episode.id}/produce`} className="studio-continue-item">
                        <span className="studio-continue-thumb" aria-hidden />
                        <span>
                          <strong>
                            S{String(row.seasons[0]?.number || 1).padStart(2, "0")}E{String(episode.number).padStart(2, "0")} — {localizedTitle(locale, episode)}
                          </strong>
                          <em>{statusLabel}</em>
                          <small>{copy.nextReviewScript}</small>
                        </span>
                        <span aria-hidden>›</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {canConfigure && !ivoryExists ? (
            <form action={seedIvoryAction} className="admin-card admin-animation-stack">
              <p>{copy.seedHint}</p>
              <button className="admin-btn secondary" type="submit">{copy.initializeSeriesTemplate}</button>
            </form>
          ) : null}
        </>
      )}
    </AdminShell>
  );
}

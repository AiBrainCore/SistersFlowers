import Link from "next/link";
import { AdminShell } from "@/app/admin/_shell";
import { getAdminT } from "@/lib/admin-locale";
import { requireStaff } from "@/lib/admin-auth";
import { canConfigureAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { localizedTitle } from "@/features/animation-studio/locale-text";
import { getStudioSettings } from "@/features/animation-studio/settings";
import { getStudioDashboard } from "@/features/animation-studio/studio-dashboard";
import { listSeriesCards } from "@/features/animation-studio/studio-overview";
import { seriesVisibleToCity } from "@/features/animation-studio/series-access";
import { redirect } from "next/navigation";
import { seedIvoryAction } from "./actions";
import { StudioCmsNav } from "./studio-cms-nav";

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatUsd(micros: bigint) {
  const dollars = Number(micros) / 1_000_000;
  return `$${dollars.toFixed(2)}`;
}

export default async function AnimationStudioPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; view?: string }>;
}) {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const { locale, t } = await getAdminT();
  const copy = t.animation;
  const settings = await getStudioSettings();
  const params = await searchParams;
  const canConfigure = canConfigureAnimationStudio(staff.role);
  const showSeriesOnly = params.view === "series";
  const series = settings.enabled
    ? (await listSeriesCards())
      .filter((row) => seriesVisibleToCity(row.cityScope, staff.cityScope))
      .sort((a, b) => Number(b.slug === "ivory") - Number(a.slug === "ivory"))
    : [];
  const ivoryExists = series.some((row) => row.slug === "ivory");
  const ivoryId = series.find((row) => row.slug === "ivory")?.id;
  const dashboard = settings.enabled ? await getStudioDashboard() : null;

  return (
    <AdminShell title={copy.studioHome} section="animation">
      <StudioCmsNav copy={copy} active={showSeriesOnly ? "series" : "dashboard"} seriesId={ivoryId} />
      <header className="studio-home-header">
        <div>
          <p className="studio-home-tagline">{copy.studioTaglineCms}</p>
          <p className="studio-home-summary">{copy.cmsRoleHint}</p>
        </div>
        <div className="studio-home-actions">
          {canConfigure ? (
            <Link className="admin-btn" href="/admin/animation/series/new">{copy.quickNewSeries}</Link>
          ) : null}
          {canConfigure && ivoryId ? (
            <Link className="admin-btn secondary" href={`/admin/animation/series/${ivoryId}/production-import`}>
              {copy.quickImportEpisode}
            </Link>
          ) : null}
          {canConfigure ? (
            <Link className="admin-btn secondary" href="/admin/animation/publishing">{copy.navPublishing}</Link>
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
          {!showSeriesOnly && dashboard ? (
            <section className="studio-dash-grid" aria-label={copy.navDashboard}>
              <article className="admin-card"><strong>{dashboard.seriesCount}</strong><span>{copy.dashSeries}</span></article>
              <article className="admin-card"><strong>{dashboard.seasonCount}</strong><span>{copy.dashSeasons}</span></article>
              <article className="admin-card"><strong>{dashboard.episodeCount}</strong><span>{copy.dashEpisodes}</span></article>
              <article className="admin-card"><strong>{dashboard.publishedEpisodes}</strong><span>{copy.dashPublished}</span></article>
              <article className="admin-card"><strong>{dashboard.readyEpisodes}</strong><span>{copy.dashReady}</span></article>
              <article className="admin-card"><strong>{dashboard.draftEpisodes}</strong><span>{copy.dashUnpublished}</span></article>
              <article className="admin-card"><strong>{dashboard.characterCount}</strong><span>{copy.dashCharacters}</span></article>
              <article className="admin-card"><strong>{formatBytes(dashboard.storageBytes)}</strong><span>{copy.dashStorage}</span></article>
              <article className="admin-card"><strong>{formatUsd(dashboard.productionSpendMicros)}</strong><span>{copy.dashSpend}</span></article>
            </section>
          ) : null}

          {!showSeriesOnly && dashboard ? (
            <section className="admin-card admin-animation-stack">
              <h2>{copy.quickActions}</h2>
              <div className="admin-animation-hub">
                <Link href="/admin/animation/series/new">{copy.quickNewSeries}</Link>
                {ivoryId ? <Link href={`/admin/animation/series/${ivoryId}/seasons`}>{copy.quickNewSeason}</Link> : null}
                {ivoryId ? <Link href={`/admin/animation/series/${ivoryId}/production-import`}>{copy.quickImportEpisode}</Link> : null}
                {ivoryId ? <Link href={`/admin/animation/series/${ivoryId}/library`}>{copy.quickUploadMedia}</Link> : null}
                <Link href="/admin/animation/characters">{copy.quickAddCharacter}</Link>
                <Link href="/admin/animation/publishing">{copy.quickPublishEpisode}</Link>
              </div>
            </section>
          ) : null}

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
              <h2 className="studio-section-title">{copy.navSeries}</h2>
              {series.map((row) => {
                const title = localizedTitle(locale, row);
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
                        <Link className="admin-btn secondary" href={`/admin/animation/series/${row.id}/production-import`}>
                          {copy.productionImport}
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          )}

          {!showSeriesOnly && dashboard?.recentPublished.length ? (
            <section className="admin-card admin-animation-stack">
              <h2>{copy.dashRecentPublished}</h2>
              <ul className="admin-animation-list">
                {dashboard.recentPublished.map((episode) => (
                  <li key={episode.id}>
                    <Link href={`/admin/animation/episodes/${episode.id}`}>
                      {episode.season.series.slug.toUpperCase()} S{String(episode.season.number).padStart(2, "0")}E{String(episode.number).padStart(2, "0")}
                      {" — "}
                      {localizedTitle(locale, episode)}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {!showSeriesOnly && dashboard?.recentImports.length ? (
            <section className="admin-card admin-animation-stack">
              <h2>{copy.dashRecentImports}</h2>
              <ul className="admin-animation-list">
                {dashboard.recentImports.map((row) => (
                  <li key={row.id}>
                    {row.status} · {row.packageKey.slice(0, 12)}…
                    {row.episodeId ? (
                      <>
                        {" · "}
                        <Link href={`/admin/animation/episodes/${row.episodeId}`}>{copy.openStep}</Link>
                      </>
                    ) : null}
                  </li>
                ))}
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

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canApproveAnimationStudio, canConfigureAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getSeries } from "@/features/animation-studio/catalog";
import { humanStatusFromEpisodeRow } from "@/features/animation-studio/episode-progress";
import { localizedName, localizedTitle } from "@/features/animation-studio/locale-text";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { previewIvoryCreativePackage } from "@/features/animation-studio/ivory-creative-package";
import { seriesVisibleToCity } from "@/features/animation-studio/series-access";
import { applyIvoryCreativePackageAction } from "../../actions";
import { StudioNav } from "../../studio-nav";
import { StudioCmsNav } from "../../studio-cms-nav";

function humanStatusLabel(
  copy: {
    statusCompleted: string;
    statusInProduction: string;
    statusWorkingDraft: string;
    statusReadyForReview: string;
    statusPlanned: string;
  },
  status: string,
) {
  if (status === "completed") return copy.statusCompleted;
  if (status === "in_production") return copy.statusInProduction;
  if (status === "working_draft") return copy.statusWorkingDraft;
  if (status === "ready_for_review") return copy.statusReadyForReview;
  return copy.statusPlanned;
}

export default async function AnimationSeriesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; tab?: string; applied?: string }>;
}) {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role)) redirect("/admin?denied=1");
  if (!(await isAnimationStudioEnabled())) redirect("/admin/animation");
  const { id } = await params;
  const series = await getSeries(id);
  if (!series || !seriesVisibleToCity(series.cityScope, staff.cityScope)) notFound();
  const { locale, t } = await getAdminT();
  const copy = t.animation;
  const query = await searchParams;
  const tab = query.tab === "characters" || query.tab === "story" || query.tab === "library"
    ? query.tab
    : "episodes";
  const canApprove = canApproveAnimationStudio(staff.role);
  const canConfigure = canConfigureAnimationStudio(staff.role);
  const cover = series.assets.find((asset) => asset.mimeType.startsWith("image/"));
  const packagePreview = series.slug === "ivory" && canConfigure
    ? await previewIvoryCreativePackage(series.id, { cityScope: staff.cityScope }).catch(() => null)
    : null;
  const seriesTitle = localizedTitle(locale, series);

  return (
    <AdminShell title={seriesTitle} section="animation">
      <StudioCmsNav
        copy={copy}
        active={tab === "characters" ? "characters" : tab === "library" ? "library" : tab === "story" ? "bible" : "series"}
        seriesId={series.id}
      />
      <StudioNav seriesId={series.id} seriesLabel={seriesTitle} copy={copy} active={tab} />
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}
      {query.applied ? <p className="admin-animation-ok">{copy.creativePackageApplied}</p> : null}

      <section className="studio-series-hero">
        <div className="studio-series-hero-media">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/admin/animation/assets/${cover.id}`} alt="" />
          ) : (
            <div className="studio-series-cover-empty">{copy.noCover}</div>
          )}
        </div>
        <div className="studio-series-hero-copy">
          <p className="studio-series-label">{copy.originalSeries}</p>
          <h1>{seriesTitle}</h1>
          <p>{series.synopsisEn || copy.seriesWorkspaceHint}</p>
          <p className="studio-series-meta">
            {copy.genreComedy} · {copy.genreMystery} · {copy.genreFamily} · {copy.durationShort}
          </p>
        </div>
      </section>

      {tab === "episodes" ? (
        <section className="studio-episodes">
          {series.seasons.map((season) => (
            <div key={season.id} className="studio-season-block">
              <div className="studio-season-head">
                <h2>{localizedTitle(locale, season) || `${copy.seasonNumber} ${season.number}`}</h2>
                <span>{season.episodes.length} {copy.episodeCount.toLowerCase()}</span>
              </div>
              <ul className="studio-episode-list">
                {season.episodes.map((episode) => {
                  const status = humanStatusFromEpisodeRow(episode);
                  const publishStatus = episode.publishStatus || "draft";
                  const partCount = episode.parts?.length || 0;
                  return (
                    <li key={episode.id}>
                      <Link href={`/admin/animation/episodes/${episode.id}`} className="studio-episode-row">
                        <span className="studio-episode-thumb" aria-hidden />
                        <span>
                          <strong>{String(episode.number).padStart(2, "0")}. {localizedTitle(locale, episode)}</strong>
                          <em>
                            {humanStatusLabel(copy, status)}
                            {" · "}
                            {publishStatus}
                            {" · "}
                            {episode.durationTargetSec}s
                            {partCount ? ` · ${partCount} ${copy.partsLabel}` : ""}
                          </em>
                        </span>
                        <span className="studio-episode-action">
                          {status === "planned" ? copy.openStep : copy.continueCreating} ›
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          {canConfigure ? (
            <p className="studio-secondary-link">
              <Link href={`/admin/animation/series/${series.id}/next-episode`}>{copy.continueProduction}</Link>
            </p>
          ) : null}
        </section>
      ) : null}

      {tab === "characters" ? (
        <section className="studio-characters admin-animation-stack">
          <p>{copy.characterLibraryHint}</p>
          <div className="studio-character-grid">
            {series.characters.map((character) => (
              <article key={character.id} className="studio-character-card">
                <div className="studio-character-portrait" aria-hidden>
                  {localizedName(locale, character).slice(0, 1)}
                </div>
                <h3>{localizedName(locale, character)}</h3>
                <p>{character.roleNote || character.key}</p>
              </article>
            ))}
          </div>
          <p className="studio-secondary-link">
            <Link href={`/admin/animation/series/${series.id}/canon`}>{copy.characterDesigns}</Link>
            {" · "}
            <Link href={`/admin/animation/series/${series.id}/references`}>{copy.visualLibrary}</Link>
          </p>
        </section>
      ) : null}

      {tab === "story" ? (
        <section className="admin-card admin-animation-stack">
          <h2>{copy.storyAndWorld}</h2>
          <p>{series.bibleNotes || copy.storyAndWorldHint}</p>
          <p className="studio-secondary-link">
            <Link href={`/admin/animation/series/${series.id}/bible`}>{copy.storyAndWorld}</Link>
            {" · "}
            <Link href={`/admin/animation/series/${series.id}/continuity`}>{copy.storyConsistency}</Link>
          </p>
          {packagePreview ? (
            <div className="admin-animation-stack studio-package-preview">
              <h3>{copy.creativePackageTitle}</h3>
              <p>{copy.creativePackageHint}</p>
              <p>{copy.creativePackageSeriesTitle}: {packagePreview.package.titleEn}</p>
              <p>{copy.creativePackageEpisodes}: {packagePreview.updatesEpisodeCount}</p>
              {"missingPrivateZip" in packagePreview && packagePreview.missingPrivateZip ? (
                <p className="admin-animation-error">
                  Private file still required: {packagePreview.missingPrivateZip}
                </p>
              ) : null}
              <ul className="admin-animation-list">
                {packagePreview.notes.map((note) => <li key={note}>{note}</li>)}
              </ul>
              {canApprove && (packagePreview.updatesEpisodeCount > 0 || packagePreview.willUpdateSeriesTitle || packagePreview.willUpdateBible) ? (
                <form action={applyIvoryCreativePackageAction}>
                  <input type="hidden" name="seriesId" value={series.id} />
                  <button className="admin-btn" type="submit">{copy.creativePackageApply}</button>
                </form>
              ) : (
                <p className="admin-animation-ok">{copy.creativePackageApplied}</p>
              )}
            </div>
          ) : null}
        </section>
      ) : null}

      {tab === "library" ? (
        <section className="admin-card admin-animation-stack">
          <h2>{copy.mediaLibrary}</h2>
          <p>{copy.mediaLibraryHint}</p>
          <div className="admin-animation-hub">
            <Link href={`/admin/animation/series/${series.id}/library`}>{copy.animationLibrary}</Link>
            <Link href={`/admin/animation/series/${series.id}/images`}>{copy.imageImport}</Link>
            <Link href={`/admin/animation/series/${series.id}/voices`}>{copy.voiceStudio}</Link>
            <Link href={`/admin/animation/series/${series.id}/production-import`}>{copy.productionImport}</Link>
          </div>
        </section>
      ) : null}

      {canConfigure ? (
        <details className="studio-advanced">
          <summary>{copy.advancedProductionTools}</summary>
          <p>{copy.advancedDeveloperHint}</p>
          <div className="admin-animation-hub">
            <Link href={`/admin/animation/series/${series.id}/production-import`}>{copy.productionImport}</Link>
            <Link href={`/admin/animation/series/${series.id}/import`}>{copy.importExport}</Link>
            <Link href={`/admin/animation/series/${series.id}/media`}>{copy.createAnimation}</Link>
            <Link href={`/admin/animation/series/${series.id}/pilot`}>{copy.testScene}</Link>
            <Link href={`/admin/animation/series/${series.id}/compare`}>{copy.compareAiModels}</Link>
            <Link href={`/admin/animation/series/${series.id}/seasons`}>{copy.seasonsEpisodes}</Link>
            <Link href="/admin/animation/advanced">{copy.navAdvanced}</Link>
            <Link href="/admin/animation/settings">{copy.studioSettings}</Link>
          </div>
        </details>
      ) : null}
    </AdminShell>
  );
}

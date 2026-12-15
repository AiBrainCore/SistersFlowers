import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canApproveAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { localizedTitle } from "@/features/animation-studio/locale-text";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { listSeriesCards } from "@/features/animation-studio/studio-overview";
import { seriesVisibleToCity } from "@/features/animation-studio/series-access";
import { getSeries } from "@/features/animation-studio/catalog";
import { StudioCmsNav } from "../studio-cms-nav";
import {
  markEpisodeReadyAction,
  publishEpisodeAction,
  unpublishEpisodeAction,
} from "../publish-actions";

export default async function AnimationPublishingPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role)) redirect("/admin?denied=1");
  if (!(await isAnimationStudioEnabled())) redirect("/admin/animation");
  const { locale, t } = await getAdminT();
  const copy = t.animation;
  const query = await searchParams;
  const owner = canApproveAnimationStudio(staff.role);
  const cards = (await listSeriesCards()).filter((row) => seriesVisibleToCity(row.cityScope, staff.cityScope));
  const series = await Promise.all(cards.map((row) => getSeries(row.id)));

  return (
    <AdminShell title={copy.publishingCenter} section="animation">
      <StudioCmsNav copy={copy} active="publishing" seriesId={cards.find((row) => row.slug === "ivory")?.id} />
      <p>{copy.publishingCmsHint}</p>
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}
      {query.ok === "published" ? <p className="admin-animation-ok">{copy.publishSuccess}</p> : null}
      {query.ok === "ready" ? <p className="admin-animation-ok">{copy.readySuccess}</p> : null}
      {query.ok === "archived" ? <p className="admin-animation-ok">{copy.archiveSuccess}</p> : null}

      {series.map((row) => row ? (
        <section key={row.id} className="admin-card admin-animation-stack">
          <h2>{localizedTitle(locale, row)}</h2>
          <p>
            <Link href={`/${locale}/series/${row.slug}`}>{copy.publicPreview}</Link>
            {" · "}
            <Link href={`/admin/animation/series/${row.id}/production-import`}>{copy.productionImport}</Link>
          </p>
          {row.seasons.flatMap((season) => season.episodes.map((episode) => {
            const title = localizedTitle(locale, episode);
            const publishStatus = "publishStatus" in episode ? String(episode.publishStatus) : "draft";
            const hasMaster = Boolean(episode.masterVideoAssetId);
            const parts = "parts" in episode && Array.isArray(episode.parts) ? episode.parts : [];
            return (
              <article key={episode.id} className="studio-publish-row">
                <p>
                  <strong>
                    S{String(season.number).padStart(2, "0")}E{String(episode.number).padStart(2, "0")}
                  </strong>
                  {" · "}
                  <Link href={`/admin/animation/episodes/${episode.id}`}>{title}</Link>
                  {" · "}
                  {publishStatus}
                  {" · "}
                  {episode.durationTargetSec}s
                  {parts.length ? ` · ${parts.length} ${copy.partsLabel}` : ""}
                </p>
                {hasMaster ? (
                  <p>
                    <a href={`/api/admin/animation/assets/${episode.masterVideoAssetId}`}>{copy.previewMaster}</a>
                  </p>
                ) : (
                  <p>{copy.masterMissing}</p>
                )}
                {owner ? (
                  <div className="admin-animation-actions">
                    {publishStatus === "draft" && hasMaster ? (
                      <form action={markEpisodeReadyAction}>
                        <input type="hidden" name="episodeId" value={episode.id} />
                        <input type="hidden" name="seriesId" value={row.id} />
                        <button className="admin-btn secondary" type="submit">{copy.markReady}</button>
                      </form>
                    ) : null}
                    {(publishStatus === "ready" || publishStatus === "draft") && hasMaster ? (
                      <form action={publishEpisodeAction}>
                        <input type="hidden" name="episodeId" value={episode.id} />
                        <input type="hidden" name="seriesId" value={row.id} />
                        <button className="admin-btn" type="submit">{copy.publishToSite}</button>
                      </form>
                    ) : null}
                    {publishStatus === "published" ? (
                      <form action={unpublishEpisodeAction}>
                        <input type="hidden" name="episodeId" value={episode.id} />
                        <button className="admin-btn secondary" type="submit">{copy.archiveEpisode}</button>
                      </form>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          }))}
        </section>
      ) : null)}
    </AdminShell>
  );
}

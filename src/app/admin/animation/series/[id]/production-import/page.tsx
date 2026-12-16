import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canApproveAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getSeries } from "@/features/animation-studio/catalog";
import { seriesVisibleToCity } from "@/features/animation-studio/series-access";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { StudioCmsNav } from "../../../studio-cms-nav";
import {
  importIvoryV17Action,
  importProductionPackageAction,
  uploadEpisodeMasterAction,
} from "../../../publish-actions";

export default async function ProductionImportPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; ok?: string; episode?: string }>;
}) {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role)) redirect("/admin?denied=1");
  if (!(await isAnimationStudioEnabled())) redirect("/admin/animation");
  const { id } = await params;
  const series = await getSeries(id);
  if (!series || !seriesVisibleToCity(series.cityScope, staff.cityScope)) notFound();
  const { t } = await getAdminT();
  const copy = t.animation;
  const query = await searchParams;
  const owner = canApproveAnimationStudio(staff.role);
  const episodeOne = series.seasons
    .flatMap((season) => season.episodes.map((episode) => ({ season, episode })))
    .find((row) => row.season.number === 1 && row.episode.number === 1);

  return (
    <AdminShell title={copy.productionImport} section="animation">
      <StudioCmsNav copy={copy} active="library" seriesId={series.id} />
      <p><Link href={`/admin/animation/series/${series.id}`}>{copy.back}</Link></p>
      <p>{copy.cmsImportSimpleHint}</p>
      {query.error ? (
        <p className="admin-animation-error">
          {copy.errorGeneric}: {query.error}
          {query.error === "failed" ? ` — ${copy.importFailedHint}` : ""}
        </p>
      ) : null}
      {query.ok ? (
        <p className="admin-animation-ok">
          {copy.productionImportOk}
          {query.episode ? (
            <>
              {" · "}
              <Link href={`/admin/animation/episodes/${query.episode}`}>{copy.openEpisodePreview}</Link>
            </>
          ) : null}
        </p>
      ) : null}

      {!owner ? <p>{copy.ownerOnly}</p> : null}

      {owner && series.slug === "ivory" ? (
        <section className="admin-card admin-animation-stack">
          <h2>{copy.importApprovedEpisodeTitle}</h2>
          <p>{copy.importApprovedEpisodeHint}</p>
          <form action={importIvoryV17Action} className="admin-animation-stack">
            <input type="hidden" name="seriesId" value={series.id} />
            <button className="admin-btn" type="submit">{copy.importApprovedEpisode}</button>
          </form>
          {episodeOne ? (
            <p>
              <Link href={`/admin/animation/episodes/${episodeOne.episode.id}`}>{copy.openEpisodePreview}</Link>
            </p>
          ) : null}
        </section>
      ) : null}

      {owner ? (
        <section className="admin-card admin-animation-stack">
          <h2>{copy.uploadMasterTitle}</h2>
          <p>{copy.uploadMasterHint}</p>
          <form action={uploadEpisodeMasterAction} className="admin-animation-stack" encType="multipart/form-data">
            <input type="hidden" name="seriesId" value={series.id} />
            <label className="admin-field">
              <span>{copy.seasonNumber}</span>
              <input name="seasonNumber" type="number" min={1} defaultValue={1} required />
            </label>
            <label className="admin-field">
              <span>{copy.episodeNumber}</span>
              <input name="episodeNumber" type="number" min={1} defaultValue={1} required />
            </label>
            <label className="admin-field">
              <span>{copy.episodeTitle}</span>
              <input name="titleEn" defaultValue="The Black Envelope" required />
            </label>
            <label className="admin-field">
              <span>{copy.uploadMasterFile}</span>
              <input name="master" type="file" accept="video/mp4,video/*" required />
            </label>
            <label className="admin-field">
              <span>{copy.uploadThumbnailOptional}</span>
              <input name="thumbnail" type="file" accept="image/jpeg,image/png,image/webp" />
            </label>
            <button className="admin-btn" type="submit">{copy.uploadMasterSubmit}</button>
          </form>
        </section>
      ) : null}

      {owner ? (
        <details className="studio-advanced admin-card">
          <summary>{copy.advancedPackageImport}</summary>
          <p>{copy.advancedPackageImportHint}</p>
          <form action={importProductionPackageAction} className="admin-animation-stack" encType="multipart/form-data">
            <input type="hidden" name="seriesId" value={series.id} />
            <label>
              {copy.manifestJson}
              <textarea name="manifestJson" rows={8} required className="admin-animation-script" />
            </label>
            <label>
              {copy.packageFiles}
              <input type="file" name="files" multiple required />
            </label>
            <label>
              {copy.filePaths}
              <textarea name="filePaths" rows={3} placeholder={"master.mp4"} />
            </label>
            <button className="admin-btn secondary" type="submit">{copy.importPackage}</button>
          </form>
        </details>
      ) : null}
    </AdminShell>
  );
}

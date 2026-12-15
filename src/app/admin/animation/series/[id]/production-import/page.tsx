import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canApproveAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getSeries } from "@/features/animation-studio/catalog";
import { PRODUCTION_MANIFEST_VERSION } from "@/features/animation-studio/production-import";
import { seriesVisibleToCity } from "@/features/animation-studio/series-access";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { StudioCmsNav } from "../../../studio-cms-nav";
import { importIvoryV17Action, importIvoryV8Action, importProductionPackageAction } from "../../../publish-actions";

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

  const sample = `{
  "version": "${PRODUCTION_MANIFEST_VERSION}",
  "seriesSlug": "${series.slug}",
  "seasonNumber": 1,
  "episodeNumber": 1,
  "episodeSlug": "episode-01",
  "durationSec": 120,
  "primaryLocale": "vi",
  "titles": { "en": "The Black Envelope", "vi": "Phong bì đen", "ru": "Чёрный конверт", "ko": "검은 봉투", "zh": "黑色信封" },
  "files": [
    { "role": "master", "path": "master.mp4", "mimeType": "video/mp4", "sha256": "<64-hex>", "byteSize": 1234567 },
    { "role": "part", "path": "part-01.mp4", "mimeType": "video/mp4", "sha256": "<64-hex>", "byteSize": 400000, "partNumber": 1, "durationSec": 40 }
  ]
}`;

  return (
    <AdminShell title={copy.productionImport} section="animation">
      <StudioCmsNav copy={copy} active="library" seriesId={series.id} />
      <p><Link href={`/admin/animation/series/${series.id}`}>{copy.back}</Link></p>
      <p>{copy.productionImportHint}</p>
      <p>{copy.productionImportNoPaid}</p>
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}
      {query.ok ? <p className="admin-animation-ok">{copy.productionImportOk}: {query.ok}{query.episode ? ` · ${query.episode}` : ""}</p> : null}

      {owner && series.slug === "ivory" ? (
        <section className="admin-card admin-animation-stack">
          <h2>{copy.importIvoryV17Title}</h2>
          <p>{copy.importIvoryV17Hint}</p>
          <p>{copy.productionImportNoPaid}</p>
          <form action={importIvoryV17Action} className="admin-animation-stack">
            <input type="hidden" name="seriesId" value={series.id} />
            <label>
              <input type="checkbox" name="dryRun" value="1" /> {copy.dryRunImport}
            </label>
            <button className="admin-btn" type="submit">{copy.importIvoryV17}</button>
          </form>
          {query.episode && String(query.ok || "").includes("v17") ? (
            <p>
              <Link href={`/admin/animation/episodes/${query.episode}`}>{copy.openStep}</Link>
            </p>
          ) : null}
        </section>
      ) : null}

      {owner && series.slug === "ivory" ? (
        <section className="admin-card admin-animation-stack">
          <h2>{copy.importIvoryV8Title}</h2>
          <p>{copy.importIvoryV8Hint}</p>
          <p>{copy.productionImportNoPaid}</p>
          <form action={importIvoryV8Action} className="admin-animation-stack">
            <input type="hidden" name="seriesId" value={series.id} />
            <label>
              <input type="checkbox" name="dryRun" value="1" /> {copy.dryRunImport}
            </label>
            <button className="admin-btn secondary" type="submit">{copy.importIvoryV8}</button>
          </form>
          {query.episode && String(query.ok || "").includes("v8") ? (
            <p>
              <Link href={`/admin/animation/episodes/${query.episode}`}>{copy.openStep}</Link>
            </p>
          ) : null}
        </section>
      ) : null}

      <section className="admin-card admin-animation-stack">
        <h2>{copy.manifestFormat}</h2>
        <pre className="admin-animation-script">{sample}</pre>
        <p>{copy.manifestDocs}: docs/animation-production-package.md</p>
      </section>

      {owner ? (
        <section className="admin-card admin-animation-stack">
          <h2>{copy.importPackage}</h2>
          <form action={importProductionPackageAction} className="admin-animation-stack" encType="multipart/form-data">
            <input type="hidden" name="seriesId" value={series.id} />
            <label>
              {copy.manifestJson}
              <textarea name="manifestJson" rows={12} required className="admin-animation-script" />
            </label>
            <label>
              {copy.packageFiles}
              <input type="file" name="files" multiple required />
            </label>
            <p>{copy.packageFilesHint}</p>
            <label>
              {copy.filePaths}
              <textarea name="filePaths" rows={4} placeholder={"master.mp4\npart-01.mp4"} />
            </label>
            <label>
              <input type="checkbox" name="dryRun" value="1" /> {copy.dryRunImport}
            </label>
            <button className="admin-btn" type="submit">{copy.importPackage}</button>
          </form>
        </section>
      ) : (
        <p>{copy.ownerOnly}</p>
      )}
    </AdminShell>
  );
}

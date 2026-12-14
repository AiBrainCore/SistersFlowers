import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canApproveAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getSeries } from "@/features/animation-studio/catalog";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { isCityScope } from "@/lib/staff-roles";
import { prisma } from "@/lib/db";
import { applyImportAction, previewImportAction, rollbackImportAction } from "../../../creative-actions";
import { StudioNav } from "../../../studio-nav";

export default async function CreativeImportPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; preview?: string }>;
}) {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role) || !isCityScope(staff.cityScope)) redirect("/admin?denied=1");
  if (!(await isAnimationStudioEnabled())) redirect("/admin/animation");
  const { id } = await params;
  const series = await getSeries(id);
  if (!series) notFound();
  const { t } = await getAdminT();
  const copy = t.animation;
  const query = await searchParams;
  const imports = await prisma.animCreativeImport.findMany({
    where: { seriesId: series.id },
    orderBy: { createdAt: "desc" },
    take: 12,
  });
  let preview: { conflicts?: Array<{ code: string; detail: string }>; plannedCount?: number; alreadyApplied?: boolean } | null = null;
  if (query.preview) {
    try {
      preview = JSON.parse(query.preview);
    } catch {
      preview = null;
    }
  }

  return (
    <AdminShell title={copy.importExport} section="animation">
      <StudioNav seriesId={series.id} copy={copy} />
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}
      <p>{copy.noOverwrite}</p>
      <p>{copy.syntheticOnly}</p>
      <p>
        <a href={`/api/admin/animation/series/${series.id}/creative-export`}>{copy.exportPackage}</a>
      </p>
      {preview ? (
        <section className="admin-card admin-animation-stack">
          <h2>{copy.conflictReport}</h2>
          <p>{preview.plannedCount}</p>
          {preview.alreadyApplied ? <p>{copy.importApplied}</p> : null}
          <ul className="admin-animation-list">
            {(preview.conflicts || []).map((conflict, index) => (
              <li key={`${conflict.code}-${index}`}>{conflict.code}: {conflict.detail}</li>
            ))}
          </ul>
        </section>
      ) : null}
      <form action={previewImportAction} className="admin-card admin-animation-stack">
        <input type="hidden" name="seriesId" value={series.id} />
        <label className="admin-field">
          <span>{copy.importJson}</span>
          <textarea name="packageJson" required maxLength={80000} />
        </label>
        <button className="admin-btn secondary" type="submit">{copy.dryRunImport}</button>
      </form>
      {canApproveAnimationStudio(staff.role) ? (
        <form action={applyImportAction} className="admin-card admin-animation-stack">
          <input type="hidden" name="seriesId" value={series.id} />
          <label className="admin-field">
            <span>{copy.importJson}</span>
            <textarea name="packageJson" required maxLength={80000} />
          </label>
          <label className="admin-field">
            <span>{copy.importConfirm}</span>
            <input name="confirmation" required autoComplete="off" />
          </label>
          <button className="admin-btn" type="submit">{copy.applyImport}</button>
        </form>
      ) : null}
      <section className="admin-card admin-animation-stack">
        <h2>{copy.versionHistory}</h2>
        <ul className="admin-animation-list">
          {imports.map((record) => (
            <li key={record.id}>
              {record.status === "rolled_back" ? copy.importRolledBack : copy.importApplied}
              {" · "}
              {record.packageHash.slice(0, 12)}
              {canApproveAnimationStudio(staff.role) && record.status === "applied" ? (
                <form action={rollbackImportAction} className="admin-animation-inline">
                  <input type="hidden" name="seriesId" value={series.id} />
                  <input type="hidden" name="importId" value={record.id} />
                  <button className="admin-btn secondary" type="submit">{copy.rollbackImport}</button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </AdminShell>
  );
}

import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canApproveAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getSeries } from "@/features/animation-studio/catalog";
import { previewIvoryPilot, type ComparisonItem } from "@/features/animation-studio/pilot";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { isCityScope } from "@/lib/staff-roles";
import { seriesVisibleToCity } from "@/features/animation-studio/series-access";
import { StudioNav } from "../../../studio-nav";
import { rateComparisonAction } from "../../../pilot-actions";

function usd(micros: number | bigint) {
  const value = BigInt(micros);
  const dollars = value / BigInt(1000000);
  const fraction = (value % BigInt(1000000)).toString().padStart(6, "0").replace(/0+$/, "");
  return `${dollars.toString()}.${(fraction || "00").padEnd(2, "0")}`;
}

export default async function ComparisonLabPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role) || !isCityScope(staff.cityScope)) redirect("/admin?denied=1");
  if (!(await isAnimationStudioEnabled())) redirect("/admin/animation");
  const { id } = await params;
  const series = await getSeries(id);
  if (!series) notFound();
  if (!seriesVisibleToCity(series.cityScope, staff.cityScope)) notFound();
  const { t } = await getAdminT();
  const copy = t.animation;
  const query = await searchParams;
  const preview = await previewIvoryPilot(series.id, { cityScope: staff.cityScope });
  const items = preview.comparison ? JSON.parse(preview.comparison.itemsJson || "[]") as ComparisonItem[] : [];
  const owner = canApproveAnimationStudio(staff.role);

  return (
    <AdminShell title={copy.comparisonLab} section="animation">
      <StudioNav seriesId={series.id} copy={copy} />
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}
      <p>{copy.comparisonLabHint}</p>
      <p>{copy.paidGenerationStillOff}</p>
      <p>{preview.prompt}</p>
      <div className="admin-animation-compare">
        {(items.length ? items : preview.trials.map((trial) => ({
          modelId: trial.modelId,
          resolution: trial.resolution,
          estimatedCostMicros: trial.estimatedCostMicros,
          resultAssetId: "",
          generationMs: null,
          scores: { consistency: null, expression: null, motion: null, artifacts: null, socialFit: null },
        }))).map((item) => (
          <article key={`${item.modelId}-${item.resolution}`} className="admin-card admin-animation-stack">
            <h2>{item.modelId}</h2>
            <p>{item.resolution}</p>
            <p>{copy.estimatedCost}: {usd(item.estimatedCostMicros)} USD</p>
            <p>{copy.generationDuration}: {item.generationMs === null ? copy.comparisonPending : `${item.generationMs} ms`}</p>
            {item.resultAssetId ? (
              <a href={`/api/admin/animation/assets/${item.resultAssetId}`}>{copy.generatedFrame}</a>
            ) : (
              <p>{copy.comparisonPending}</p>
            )}
            <p>{copy.scoreConsistency}: {item.scores.consistency ?? "—"}</p>
            <p>{copy.scoreExpression}: {item.scores.expression ?? "—"}</p>
            <p>{copy.scoreMotion}: {item.scores.motion ?? "—"}</p>
            <p>{copy.scoreArtifacts}: {item.scores.artifacts ?? "—"}</p>
            <p>{copy.scoreSocial}: {item.scores.socialFit ?? "—"}</p>
            {owner && preview.comparison && item.resultAssetId ? (
              <form action={rateComparisonAction} className="admin-animation-stack">
                <input type="hidden" name="seriesId" value={series.id} />
                <input type="hidden" name="comparisonId" value={preview.comparison.id} />
                <input type="hidden" name="modelId" value={item.modelId} />
                <input type="hidden" name="resolution" value={item.resolution} />
                <label className="admin-field"><span>{copy.scoreConsistency}</span><input name="consistency" type="number" min={1} max={5} /></label>
                <label className="admin-field"><span>{copy.scoreExpression}</span><input name="expression" type="number" min={1} max={5} /></label>
                <label className="admin-field"><span>{copy.scoreMotion}</span><input name="motion" type="number" min={1} max={5} /></label>
                <label className="admin-field"><span>{copy.scoreArtifacts}</span><input name="artifacts" type="number" min={1} max={5} /></label>
                <label className="admin-field"><span>{copy.scoreSocial}</span><input name="socialFit" type="number" min={1} max={5} /></label>
                <button className="admin-btn secondary" type="submit">{copy.saveComparisonScore}</button>
              </form>
            ) : null}
          </article>
        ))}
      </div>
    </AdminShell>
  );
}

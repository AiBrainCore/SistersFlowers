import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canApproveAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getSeries } from "@/features/animation-studio/catalog";
import { previewIvoryPilot } from "@/features/animation-studio/pilot";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { isCityScope } from "@/lib/staff-roles";
import { seriesVisibleToCity } from "@/features/animation-studio/series-access";
import { StudioNav } from "../../../studio-nav";
import { approvePilotPermitAction, prepareIvoryPilotAction } from "../../../pilot-actions";

function usd(micros: number | bigint) {
  const value = BigInt(micros);
  const dollars = value / BigInt(1000000);
  const fraction = (value % BigInt(1000000)).toString().padStart(6, "0").replace(/0+$/, "");
  return `${dollars.toString()}.${(fraction || "00").padEnd(2, "0")}`;
}

export default async function IvoryPilotPage({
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
  const owner = canApproveAnimationStudio(staff.role);

  return (
    <AdminShell title={copy.ivoryPilot} section="animation">
      <StudioNav seriesId={series.id} copy={copy} />
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}
      <p>{copy.ivoryPilotHint}</p>
      <p>{copy.paidGenerationStillOff}</p>
      <section className="admin-card admin-animation-stack">
        <h2>{copy.firstShotPrompt}</h2>
        <p>{preview.prompt}</p>
        <p>{copy.durationSec}: {preview.durationSec}</p>
        <p>{copy.aspectRatio}: {preview.aspectRatio}</p>
        <p>{preview.referenceReady ? copy.pilotReferenceReady : `${copy.pilotReferenceBlocked}: ${
          preview.referenceReason === "ivory_reference_unapproved" ? copy.pilotReasonUnapproved
            : preview.referenceReason === "reference_not_private" ? copy.pilotReasonPrivate
              : preview.referenceReason === "reference_not_approved_for_media" ? copy.pilotReasonMedia
                : preview.referenceReason === "simulation_not_media" ? copy.pilotReasonSimulation
                  : preview.referenceReason === "shared_board_not_media" ? copy.pilotReasonShared
                    : copy.pilotReferenceBlocked
        }`}</p>
        {preview.referenceAssetId ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="admin-animation-frame" src={`/api/admin/animation/assets/${preview.referenceAssetId}`} alt={copy.referenceAsset} />
            <p>{copy.referenceAsset}: {preview.referenceAssetId}</p>
            <p>SHA-256: {preview.referenceSha256}</p>
          </>
        ) : null}
        <p>{copy.estimatedCost}: {usd(preview.estimatedCostMicros)} USD</p>
        <p>{copy.pilotCap}: {usd(preview.suggestedCapMicros)} USD · {copy.pilotCapInactive}</p>
        <ul className="admin-animation-list">
          {preview.trials.map((trial) => (
            <li key={`${trial.modelId}-${trial.resolution}`}>
              {trial.modelId} · {trial.resolution} · {trial.aspectRatio} · {usd(trial.estimatedCostMicros)} USD · {trial.billingUnit === "clip" ? copy.pricePerClip : copy.pricePerSecond}
            </li>
          ))}
        </ul>
        <form action={prepareIvoryPilotAction}>
          <input type="hidden" name="seriesId" value={series.id} />
          <button className="admin-btn" type="submit">{copy.preparePilot}</button>
        </form>
        {preview.permit ? <p>{copy.pilotPermitStatus}: {
          preview.permit.status === "approved" ? copy.pilotStatusApproved
            : preview.permit.status === "revoked" ? copy.pilotStatusRevoked
              : preview.permit.status === "consumed" ? copy.pilotStatusConsumed
                : copy.pilotStatusDraft
        }</p> : null}
        {owner && preview.permit?.status === "draft" ? (
          <form action={approvePilotPermitAction}>
            <input type="hidden" name="seriesId" value={series.id} />
            <input type="hidden" name="permitId" value={preview.permit.id} />
            <p>{copy.pilotApproveHint}</p>
            <button className="admin-btn secondary" type="submit">{copy.approvePilotPermit}</button>
          </form>
        ) : null}
        <p><Link href={`/admin/animation/series/${series.id}/compare`}>{copy.comparisonLab}</Link></p>
      </section>
    </AdminShell>
  );
}

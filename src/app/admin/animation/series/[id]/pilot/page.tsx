import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { prisma } from "@/lib/db";
import { canApproveAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getSeries } from "@/features/animation-studio/catalog";
import { FIRST_IVORY_SHOT, previewIvoryPilot } from "@/features/animation-studio/pilot";
import { getStudioSettings, isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { isCityScope } from "@/lib/staff-roles";
import { seriesVisibleToCity } from "@/features/animation-studio/series-access";
import { StudioNav } from "../../../studio-nav";
import {
  approvePilotPermitAction,
  finalizeFirstIvoryShotAction,
  prepareFirstIvoryShotAction,
  prepareIvoryHeroForFirstShotAction,
  prepareIvoryPilotAction,
  runFirstIvoryShotAction,
} from "../../../pilot-actions";
import { reconcileFalShotAction } from "../../../publish-actions";
import { ivoryPilotFalQueueUrls } from "@/features/animation-studio/fal-reconcile";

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
  searchParams: Promise<{ error?: string; shot?: string; status?: string; hero?: string }>;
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
  const settings = await getStudioSettings();
  const owner = canApproveAnimationStudio(staff.role);
  const paidAuthorized = process.env.ANIMATION_PAID_MEDIA_AUTHORIZED === "yes";
  const paidOn = settings.paidGenerationEnabled && settings.paidMediaEnabled;
  const firstPermit = await prisma.animPilotPermit.findFirst({
    where: {
      seriesId: series.id,
      kind: "single",
      status: { in: ["draft", "approved", "consumed"] },
    },
    orderBy: { createdAt: "desc" },
  });
  const shotRequest = query.shot
    ? await prisma.animMediaRequest.findUnique({ where: { id: query.shot } })
    : await prisma.animMediaRequest.findFirst({
        where: { seriesId: series.id, shotKey: FIRST_IVORY_SHOT.shotKey },
        orderBy: { createdAt: "desc" },
      });

  return (
    <AdminShell title={copy.ivoryPilot} section="animation">
      <StudioNav seriesId={series.id} copy={copy} />
      {query.error ? (
        <p className="admin-animation-error">
          {query.error === "paid_auth_missing" ? copy.paidAuthMissing
            : query.error === "paid_must_stay_off_for_permit" ? copy.paidMustStayOffForPermit
              : query.error === "paid_provider_disabled" ? copy.paidProviderDisabled
                : query.error === "pilot_permit_required" ? copy.pilotPermitRequired
                  : query.error === "provider_result_unverified" ? copy.providerResultPending
                    : query.error === "provider_status_failed" ? copy.providerStatusFailed
                      : query.error === "provider_cost_unverified" ? copy.providerCostUnverified
                        : query.error === "episode_missing" ? copy.episodeMissing
                          : query.error === "ivory_hero_image_missing" ? copy.pilotReasonHeroImageMissing
                            : query.error === "shared_board_not_media" ? copy.pilotReasonShared
                              : `${copy.errorGeneric}: ${query.error}`}
        </p>
      ) : null}
      {query.hero === "ready" ? <p className="admin-animation-ok">{copy.pilotHeroPrepared}</p> : null}
      {shotRequest ? (
        <div className="admin-animation-status admin-animation-status--ok" role="status">
          <p className="admin-animation-ok">{copy.firstShotStatus}: {shotRequest.status}</p>
          {shotRequest.status === "submitted" || shotRequest.status === "running" || shotRequest.status === "finalizing" ? (
            <p>{copy.fetchFirstShotHint}</p>
          ) : null}
          {shotRequest.outputAssetId ? (
            <p>
              <a href={`/api/admin/animation/assets/${shotRequest.outputAssetId}`}>{copy.generatedFrame}</a>
            </p>
          ) : null}
        </div>
      ) : null}
      <p>{copy.ivoryPilotHint}</p>
      <p>{paidOn ? copy.paidYes : copy.paidGenerationStillOff}</p>

      <section className="admin-card admin-animation-stack">
        <h2>{copy.firstIvoryShot}</h2>
        <p>{copy.firstIvoryShotHint}</p>
        <p>{copy.modelChoice}: {FIRST_IVORY_SHOT.modelId} · {FIRST_IVORY_SHOT.resolution} · 5s · 9:16</p>
        <p>{copy.estimatedCost}: ~{usd(FIRST_IVORY_SHOT.estimatedCostMicros)} USD · max {usd(FIRST_IVORY_SHOT.maxCostMicros)} USD</p>
        <pre className="admin-animation-script">{preview.prompt}</pre>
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
          </>
        ) : null}
        {owner && !preview.referenceReady ? (
          <form action={prepareIvoryHeroForFirstShotAction} className="admin-animation-stack">
            <input type="hidden" name="seriesId" value={series.id} />
            <p>{copy.prepareIvoryHeroHint}</p>
            <button className="admin-btn" type="submit">{copy.prepareIvoryHero}</button>
            <p className="studio-secondary-link">
              <Link href={`/admin/animation/series/${series.id}/images`}>{copy.imageImport}</Link>
              {" · "}
              <Link href={`/admin/animation/series/${series.id}/canon`}>{copy.characterDesigns}</Link>
            </p>
          </form>
        ) : null}
        <p>{paidAuthorized ? copy.providerGenerationAuthorized : copy.providerGenerationNotAuthorized}</p>
        <p>{paidOn ? copy.paidYes : copy.paidOff}</p>
        {firstPermit ? <p>{copy.pilotPermitStatus}: {
          firstPermit.status === "approved" ? copy.pilotStatusApproved
            : firstPermit.status === "revoked" ? copy.pilotStatusRevoked
              : firstPermit.status === "consumed" ? copy.pilotStatusConsumed
                : copy.pilotStatusDraft
        }</p> : null}
        {owner && preview.referenceReady ? (
          <>
            <form action={prepareFirstIvoryShotAction}>
              <input type="hidden" name="seriesId" value={series.id} />
              <button className="admin-btn" type="submit">{copy.prepareFirstShot}</button>
            </form>
            {firstPermit?.status === "draft" ? (
              <form action={approvePilotPermitAction}>
                <input type="hidden" name="seriesId" value={series.id} />
                <input type="hidden" name="permitId" value={firstPermit.id} />
                <p>{copy.pilotApproveHint}</p>
                <button className="admin-btn secondary" type="submit">{copy.approvePilotPermit}</button>
              </form>
            ) : null}
            {firstPermit?.status === "approved" && paidOn && paidAuthorized ? (
              <form action={runFirstIvoryShotAction}>
                <input type="hidden" name="seriesId" value={series.id} />
                <p>{copy.runFirstShotHint}</p>
                <button className="admin-btn" type="submit">{copy.runFirstShot}</button>
              </form>
            ) : null}
            {shotRequest && (shotRequest.status === "submitted" || shotRequest.status === "running" || shotRequest.status === "finalizing") ? (
              <form action={finalizeFirstIvoryShotAction}>
                <input type="hidden" name="seriesId" value={series.id} />
                <input type="hidden" name="requestId" value={shotRequest.id} />
                <button className="admin-btn secondary" type="submit">{copy.fetchFirstShotResult}</button>
              </form>
            ) : null}
            <p><Link href="/admin/animation/providers">{copy.providerSettings}</Link></p>
          </>
        ) : null}
        {owner ? (
          <form action={reconcileFalShotAction} className="admin-animation-stack">
            <input type="hidden" name="seriesId" value={series.id} />
            <h3>{copy.reconcileFalTitle}</h3>
            <p>{copy.reconcileFalHint}</p>
            <p className="admin-animation-script">
              {JSON.stringify(ivoryPilotFalQueueUrls("01a278fd-1d23-7780-b2b3-46abd7f27266"), null, 2)}
            </p>
            <label>
              {copy.falRequestId}
              <input
                name="providerRequestId"
                defaultValue="01a278fd-1d23-7780-b2b3-46abd7f27266"
                required
              />
            </label>
            <button className="admin-btn secondary" type="submit">{copy.reconcileFal}</button>
          </form>
        ) : null}
      </section>

      <section className="admin-card admin-animation-stack">
        <h2>{copy.firstShotPrompt}</h2>
        <p>{preview.prompt}</p>
        <p>{copy.durationSec}: {preview.durationSec}</p>
        <p>{copy.aspectRatio}: {preview.aspectRatio}</p>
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
          <button className="admin-btn secondary" type="submit">{copy.preparePilot}</button>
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

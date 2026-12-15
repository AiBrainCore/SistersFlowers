import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canApproveAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getSeries } from "@/features/animation-studio/catalog";
import { MEDIA_CAPABILITIES } from "@/features/animation-studio/media-capabilities";
import { listMediaRequests } from "@/features/animation-studio/media-generation";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { isCityScope } from "@/lib/staff-roles";
import { seriesVisibleToCity } from "@/features/animation-studio/series-access";
import {
  activatePaidMediaAction,
  approveMediaAction,
  cancelMediaAction,
  createMediaAction,
  finalizePaidMediaAction,
  retryMediaAction,
} from "../../../production-actions";
import { StudioNav } from "../../../studio-nav";

export default async function MediaGenerationPage({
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
  const requests = await listMediaRequests(series.id, { cityScope: staff.cityScope });
  const episodes = series.seasons.flatMap((season) => season.episodes);
  const owner = canApproveAnimationStudio(staff.role);

  return (
    <AdminShell title={copy.mediaGeneration} section="animation">
      <StudioNav seriesId={series.id} copy={copy} />
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}
      <p>{copy.mediaHint}</p>
      <p>{copy.mockOnly}</p>
      <section className="admin-card admin-animation-stack">
        <h2>{copy.modelCapabilities}</h2>
        <ul className="admin-animation-list">
          {MEDIA_CAPABILITIES.map((model) => (
            <li key={model.id}>
              {model.id} · {model.provider} · {model.referenceMode} · {model.billingUnit} · {model.pricingVerified ? copy.priceVerified : copy.priceUnverified} · {model.pricingCheckedAt} · {model.pricingNote}
            </li>
          ))}
        </ul>
      </section>
      <form action={createMediaAction} className="admin-card admin-animation-stack">
        <input type="hidden" name="seriesId" value={series.id} />
        <label className="admin-field">
          <span>{copy.episodeLabel}</span>
          <select name="episodeId" required>
            {episodes.map((episode) => (
              <option key={episode.id} value={episode.id}>{episode.number}. {episode.titleEn}</option>
            ))}
          </select>
        </label>
        <label className="admin-field">
          <span>{copy.shotKey}</span>
          <input name="shotKey" required maxLength={80} />
        </label>
        <label className="admin-field">
          <span>{copy.modelChoice}</span>
          <select name="modelId" defaultValue="mock-video">
            {MEDIA_CAPABILITIES.map((model) => (
              <option key={model.id} value={model.id}>{model.id}</option>
            ))}
          </select>
        </label>
        <label className="admin-field">
          <span>{copy.visualPrompt}</span>
          <textarea name="prompt" required maxLength={2000} />
        </label>
        <label className="admin-field">
          <span>{copy.referenceAsset}</span>
          <input name="referenceAssetId" maxLength={80} />
        </label>
        <label className="admin-field">
          <span>{copy.durationSec}</span>
          <input name="durationSec" type="number" defaultValue={5} min={0} max={30} />
        </label>
        <label className="admin-field">
          <span>{copy.aspectRatio}</span>
          <input name="aspectRatio" defaultValue="9:16" maxLength={16} />
        </label>
        <label className="admin-field">
          <span>{copy.resolution}</span>
          <input name="resolution" defaultValue="720p" maxLength={16} />
        </label>
        <label className="admin-field">
          <span>{copy.idempotencyKey}</span>
          <input name="idempotencyKey" required minLength={8} maxLength={120} />
        </label>
        <label className="admin-field">
          <span>{copy.requestPaidMedia}</span>
          <select name="paid" defaultValue="no">
            <option value="no">{copy.paidNo}</option>
            <option value="yes">{copy.paidYes}</option>
          </select>
        </label>
        <button className="admin-btn" type="submit">{copy.createMediaDraft}</button>
      </form>
      <section className="admin-card admin-animation-stack">
        <h2>{copy.mediaRequests}</h2>
        <ul className="admin-animation-list">
          {requests.map((request) => (
            <li key={request.id}>
              {request.shotKey} · {request.modelId} · {request.status} · {request.estimatedCostMicros.toString()}
              {request.simulation ? ` · ${copy.simulationOnly}` : ""}
              {request.outputAssetId ? (
                <>
                  {" · "}
                  <a href={`/api/admin/animation/assets/${request.outputAssetId}`}>{copy.generatedFrame}</a>
                </>
              ) : null}
              {owner && (request.status === "draft" || request.status === "awaiting_approval") ? (
                <form action={approveMediaAction} className="admin-animation-inline">
                  <input type="hidden" name="seriesId" value={series.id} />
                  <input type="hidden" name="requestId" value={request.id} />
                  <button className="admin-btn secondary" type="submit">{copy.approveMedia}</button>
                </form>
              ) : null}
              {owner && request.status === "approved_pending_activation" ? (
                <form action={activatePaidMediaAction} className="admin-animation-inline">
                  <input type="hidden" name="seriesId" value={series.id} />
                  <input type="hidden" name="requestId" value={request.id} />
                  <button className="admin-btn secondary" type="submit">{copy.activatePaidMedia}</button>
                </form>
              ) : null}
              {owner && (request.status === "submitted" || request.status === "running" || request.status === "finalizing") ? (
                <form action={finalizePaidMediaAction} className="admin-animation-inline">
                  <input type="hidden" name="seriesId" value={series.id} />
                  <input type="hidden" name="requestId" value={request.id} />
                  <button className="admin-btn secondary" type="submit">{copy.fetchPaidMediaResult}</button>
                </form>
              ) : null}
              {request.status !== "succeeded" && request.status !== "cancelled" ? (
                <form action={cancelMediaAction} className="admin-animation-inline">
                  <input type="hidden" name="seriesId" value={series.id} />
                  <input type="hidden" name="requestId" value={request.id} />
                  <button className="admin-btn secondary" type="submit">{copy.cancel}</button>
                </form>
              ) : null}
              {request.status === "failed" ? (
                <form action={retryMediaAction} className="admin-animation-inline">
                  <input type="hidden" name="seriesId" value={series.id} />
                  <input type="hidden" name="requestId" value={request.id} />
                  <input name="idempotencyKey" required minLength={8} maxLength={120} aria-label={copy.idempotencyKey} />
                  <button className="admin-btn secondary" type="submit">{copy.retryMedia}</button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </AdminShell>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canConfigureAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { providerSettingsSnapshot } from "@/features/animation-studio/provider-settings";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { checkFalConnectionAction, disablePaidMediaAction, enablePaidMediaForPilotAction } from "../pilot-actions";

function usd(micros: number | bigint) {
  const value = BigInt(micros);
  const dollars = value / BigInt(1000000);
  const fraction = (value % BigInt(1000000)).toString().padStart(6, "0").replace(/0+$/, "");
  return `${dollars.toString()}.${(fraction || "00").padEnd(2, "0")}`;
}

export default async function AnimationProvidersPage({
  searchParams,
}: {
  searchParams: Promise<{ check?: string; paid?: string; error?: string }>;
}) {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role)) redirect("/admin?denied=1");
  if (!(await isAnimationStudioEnabled())) redirect("/admin/animation");
  const { t } = await getAdminT();
  const copy = t.animation;
  const query = await searchParams;
  const snapshot = await providerSettingsSnapshot();
  const canConfigure = canConfigureAnimationStudio(staff.role);
  const paidOn = snapshot.paidMediaEnabled || snapshot.paidGenerationEnabled;

  return (
    <AdminShell title={copy.providerSettings} section="animation">
      <p><Link className="admin-animation-back" href="/admin/animation">{copy.back}</Link></p>
      <p>{copy.providerSettingsHint}</p>
      {canConfigure ? <p><Link href="/admin/animation/settings/providers">{copy.providerKeySettings}</Link></p> : null}
      {query.error === "paid_auth_missing" ? <p className="admin-animation-error">{copy.paidAuthMissing}</p> : null}
      {query.paid === "on" ? <p className="admin-animation-ok">{copy.paidPilotEnabled}</p> : null}
      <section className="admin-card admin-animation-stack">
        <p>{copy.providerLabel}: {snapshot.provider}</p>
        <p>{snapshot.keyConfigured ? copy.providerKeyConfigured : copy.providerKeyMissing}</p>
        <p>{copy.providerKeyHint}</p>
        <p>{copy.providerBalanceUnavailable}</p>
        <p>{copy.providerCheckNotAuthorization}</p>
        <p>{snapshot.paidAuthorized ? copy.providerGenerationAuthorized : copy.providerGenerationNotAuthorized}</p>
        <p className={paidOn ? "admin-animation-ok" : ""}>{paidOn ? copy.paidYes : copy.paidOff}</p>
        <p>{copy.budgetLimits}: {usd(snapshot.shotLimitMicros)} / {usd(snapshot.episodeLimitMicros)} / {usd(snapshot.dayLimitMicros)} / {usd(snapshot.monthLimitMicros)} USD</p>
        {query.check ? (
          <p>
            {copy.providerCheckResult}: {
              query.check === "key_missing" ? copy.providerCheckKeyMissing
                : query.check === "pricing_unavailable" ? copy.providerCheckPricingUnavailable
                  : query.check === "pricing_readable" ? copy.providerCheckReadable
                    : copy.providerCheckUnknown
            }
          </p>
        ) : null}
        {canConfigure ? (
          <>
            <form action={checkFalConnectionAction}>
              <button className="admin-btn" type="submit">{copy.providerCheck}</button>
            </form>
            {!paidOn ? (
              <form action={enablePaidMediaForPilotAction}>
                <p>{copy.enablePaidPilotHint}</p>
                <button className="admin-btn" type="submit" disabled={!snapshot.paidAuthorized}>
                  {copy.enablePaidPilot}
                </button>
              </form>
            ) : null}
            <form action={disablePaidMediaAction}>
              <button className="admin-btn secondary" type="submit">{copy.providerEmergencyStop}</button>
            </form>
          </>
        ) : null}
      </section>
      <section className="admin-card admin-animation-stack">
        <h2>{copy.futureProviders}</h2>
        <ul className="admin-animation-list">
          {snapshot.futureProviders.map((provider) => (
            <li key={provider.id}>{provider.label} · {copy.providerNotConnected}</li>
          ))}
        </ul>
      </section>
      <section className="admin-card admin-animation-stack">
        <h2>{copy.modelCapabilities}</h2>
        <ul className="admin-animation-list">
          {snapshot.models.map((model) => (
            <li key={model.id}>
              <strong>{model.id}</strong>
              {" · "}{model.provider}
              {" · "}{model.billingUnit === "clip" ? copy.pricePerClip : copy.pricePerSecond}
              {" · "}{model.resolutions.join(", ") || copy.resolutionFromImage}
              {" · "}{model.durationsSec.join(", ")}s
              {" · "}{model.aspectRatios.join(", ") || copy.aspectFromImage}
              {" · "}{copy.estimatedCost}: {usd(model.sampleEstimateMicros)} USD
              {" · "}{copy.priceCheckedAt}: {model.pricingCheckedAt}
              {" · "}{model.pricingVerified ? copy.priceVerified : copy.priceUnverified}
              {" · "}{model.activatable ? copy.modelReadyLater : copy.modelInactive}
              {" · "}{model.referenceMode}
              <p>{model.pricingNote}</p>
            </li>
          ))}
        </ul>
      </section>
      <section className="admin-card admin-animation-stack">
        <h2>{copy.actualCost}</h2>
        <ul className="admin-animation-list">
          {snapshot.recent.map((row, index) => (
            <li key={`${row.modelId}-${index}`}>
              {row.modelId} · {row.status} · {copy.estimatedCost}: {usd(row.estimatedCostMicros)} · {copy.actualCost}: {usd(row.billedCostMicros || row.actualCostMicros || 0)}
            </li>
          ))}
        </ul>
      </section>
    </AdminShell>
  );
}

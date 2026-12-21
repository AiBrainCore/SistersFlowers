import Link from "next/link";
import { AdminShell } from "@/app/admin/_shell";
import {
  deleteDeliveryZoneAction,
  saveDeliverySettingsAction,
  saveDeliveryZoneAction,
} from "@/app/admin/actions";
import {
  getDeliveryConfig,
  listAllDeliveryZones,
  normalizeDeliveryCity,
} from "@/lib/delivery-settings";
import { formatVnd } from "@/data/products";
import { calcDeliveryFee } from "@/lib/delivery";
import { getAdminT } from "@/lib/admin-locale";
import { prisma } from "@/lib/db";
import {
  saveBranchCoordinatesAction,
  saveDeliveryEngineAction,
} from "@/app/admin/actions";
import { vietmapConfigured } from "@/lib/delivery-engine/flag";
import {
  billableDeliveryRequests,
  deliveryApiUsageRecent,
  deliveryApiUsageToday,
  getDeliveryEngineSettings,
} from "@/lib/delivery-engine/settings";
import { priceDelivery } from "@/lib/delivery-engine/pricing";

export default async function AdminDeliveryPage({
  searchParams,
}: {
  searchParams: Promise<{
    saved?: string;
    zones?: string;
    error?: string;
    city?: string;
    v2?: string;
    simKm?: string;
    simSubtotal?: string;
  }>;
}) {
  const {
    saved,
    zones: zonesSaved,
    error,
    city: cityParam,
    v2: v2Saved,
    simKm,
    simSubtotal,
  } = await searchParams;
  const citySlug = normalizeDeliveryCity(cityParam);
  const config = await getDeliveryConfig(citySlug);
  const zones = await listAllDeliveryZones(citySlug);
  const { locale, t } = await getAdminT();
  const cityLabel = citySlug === "dalat" ? "Da Lat" : "Da Nang";
  const v2 = await getDeliveryEngineSettings();
  const branches = await prisma.branch.findMany({
    where: { isPrimary: true },
    include: { city: true },
    orderBy: { slug: "asc" },
  });
  const usage = await deliveryApiUsageToday();
  const recentUsage = await deliveryApiUsageRecent();
  const usedToday = billableDeliveryRequests(usage);
  const remainingToday = Math.max(0, v2.dailyRequestLimit - usedToday);
  const simulated =
    simKm && simSubtotal
      ? priceDelivery({
          distanceMeters: Math.round(Number(simKm) * 1000),
          subtotalVnd: Math.round(Number(simSubtotal)),
          fulfillment: "delivery",
          settings: v2,
        })
      : null;

  return (
    <AdminShell title={t.delivery.title} section="delivery">
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
        {(
          [
            ["danang", "Da Nang"],
            ["dalat", "Da Lat"],
          ] as const
        ).map(([slug, label]) => (
          <Link
            key={slug}
            href={`/admin/delivery?city=${slug}`}
            className="admin-btn"
            style={{
              textDecoration: "none",
              opacity: citySlug === slug ? 1 : 0.55,
              background: citySlug === slug ? undefined : "transparent",
              border: "1px solid rgba(0,0,0,0.12)",
              color: "inherit",
            }}
          >
            {label}
          </Link>
        ))}
      </div>

      {saved ? (
        <p style={{ marginBottom: 16, color: "#5c6b52" }}>{t.delivery.pricingSaved}</p>
      ) : null}
      {zonesSaved ? (
        <p style={{ marginBottom: 16, color: "#5c6b52" }}>{t.delivery.zonesUpdated}</p>
      ) : null}
      {error ? (
        <p style={{ marginBottom: 16, color: "#8b3a3a" }}>
          {t.delivery.zoneError}
        </p>
      ) : null}

      <section style={{ marginBottom: 28, padding: 16, border: "1px solid rgba(0,0,0,0.08)", borderRadius: 16 }}>
        <h2 style={{ fontFamily: "serif", fontSize: 28 }}>{t.delivery.v2Title}</h2>
        <p style={{ fontSize: 14, opacity: 0.75 }}>{t.delivery.v2Intro}</p>
        {v2Saved ? <p>{t.delivery.v2Saved}</p> : null}
        <p>{vietmapConfigured() ? t.delivery.apiConfigured : t.delivery.apiMissing}</p>
        <form action={saveDeliveryEngineAction} style={{ display: "grid", gap: 8, maxWidth: 420 }}>
          <label>{t.delivery.baseKm}<input name="baseKm" type="number" step="0.1" defaultValue={v2.baseDistanceMeters / 1000} /></label>
          <label>{t.delivery.v2BaseFee}<input name="baseFeeVnd" type="number" defaultValue={v2.baseFeeVnd} /></label>
          <label>{t.delivery.extraKmFee}<input name="extraKmFee" type="number" defaultValue={v2.additionalKmFeeVnd} /></label>
          <label>{t.delivery.freeThreshold}<input name="freeThreshold" type="number" defaultValue={v2.freeDeliveryThresholdVnd} /></label>
          <label>{t.delivery.freeKm}<input name="freeKm" type="number" step="0.1" defaultValue={v2.freeDeliveryDistanceMeters / 1000} /></label>
          <label>{t.delivery.freeMode}
            <select name="freeMode" defaultValue={v2.freeDeliveryMode}>
              <option value="FREE_BASE_DISTANCE">FREE_BASE_DISTANCE</option>
              <option value="FREE_WITHIN_RADIUS">FREE_WITHIN_RADIUS</option>
            </select>
          </label>
          <label>{t.delivery.rounding}<input name="rounding" type="number" defaultValue={v2.roundingStepVnd} /></label>
          <label>{t.delivery.v2MaxKm}<input name="maxKm" type="number" step="0.1" defaultValue={v2.maxDistanceMeters ? v2.maxDistanceMeters / 1000 : ""} /></label>
          <label><input name="active" type="checkbox" defaultChecked={v2.active} /> active</label>
          <label><input name="freeEnabled" type="checkbox" defaultChecked={v2.freeDeliveryEnabled} /> free delivery</label>
          <label>{t.delivery.dailyLimit}<input name="dailyRequestLimit" type="number" min="1" step="1" defaultValue={v2.dailyRequestLimit} /></label>
          <button className="admin-btn" type="submit">{t.delivery.v2Save}</button>
        </form>
        <h3>{t.delivery.branchCoords}</h3>
        {branches.map((branch) => (
          <form key={branch.id} action={saveBranchCoordinatesAction} style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
            <input type="hidden" name="branchId" value={branch.id} />
            <span>{branch.city.slug}</span>
            <input name="latitude" placeholder="lat" defaultValue={branch.latitude ?? ""} />
            <input name="longitude" placeholder="lng" defaultValue={branch.longitude ?? ""} />
            <button className="admin-btn" type="submit">{t.delivery.confirmCoords}</button>
            <span>{branch.coordinatesConfirmedAt ? "confirmed" : "unconfirmed"}</span>
          </form>
        ))}
        <h3>{t.delivery.simulator}</h3>
        <form method="get" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input type="hidden" name="city" value={citySlug} />
          <input name="simKm" placeholder="km" defaultValue={simKm || ""} />
          <input name="simSubtotal" placeholder="VND" defaultValue={simSubtotal || ""} />
          <button className="admin-btn" type="submit">{t.delivery.simulate}</button>
        </form>
        {simulated ? (
          <p>
            {simulated.ok ? formatVnd(simulated.feeVnd || 0, locale) : simulated.reason}
            {" · "}
            extra {simulated.extraDistanceMeters} m
          </p>
        ) : null}
        <h3>{t.delivery.apiUsage}</h3>
        <p style={{ fontSize: 14 }}>
          {t.delivery.usedToday}: {usedToday} · {t.delivery.remainingToday}: {remainingToday} · {t.delivery.dailyLimit}: {v2.dailyRequestLimit}
        </p>
        <p style={{ fontSize: 13, opacity: 0.75 }}>{t.delivery.apiUsageNote}</p>
        <table style={{ width: "100%", maxWidth: 640, borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr>
              <th style={{ textAlign: "left", padding: "6px 4px" }}>{t.delivery.usageDay}</th>
              <th style={{ textAlign: "left", padding: "6px 4px" }}>{t.delivery.usageKind}</th>
              <th style={{ textAlign: "right", padding: "6px 4px" }}>{t.delivery.usageOk}</th>
              <th style={{ textAlign: "right", padding: "6px 4px" }}>{t.delivery.usageError}</th>
            </tr>
          </thead>
          <tbody>
            {recentUsage.length === 0 ? (
              <tr>
                <td colSpan={4} style={{ padding: "6px 4px" }}>0</td>
              </tr>
            ) : (
              recentUsage.map((row) => (
                <tr key={`${row.day}-${row.kind}`}>
                  <td style={{ padding: "6px 4px" }}>{row.day}</td>
                  <td style={{ padding: "6px 4px" }}>{row.kind}</td>
                  <td style={{ textAlign: "right", padding: "6px 4px" }}>{row.okCount}</td>
                  <td style={{ textAlign: "right", padding: "6px 4px" }}>{row.errorCount}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      <h2 style={{ fontFamily: "serif", fontSize: 28, marginBottom: 12 }}>
        {t.delivery.areasTitle} · {cityLabel}
      </h2>
      <p style={{ fontSize: 14, opacity: 0.75, maxWidth: 640, lineHeight: 1.6 }}>
        {t.delivery.areasIntro}
      </p>

      <div style={{ display: "grid", gap: 16, marginTop: 16 }}>
        {zones.map((zone) => {
          const fee = zone.quoteOnly ? null : calcDeliveryFee(zone.km, config);
          return (
            <form
              key={zone.id}
              action={saveDeliveryZoneAction}
              className="admin-card"
              style={{ maxWidth: 820 }}
            >
              <input type="hidden" name="id" value={zone.id} />
              <input type="hidden" name="citySlug" value={citySlug} />
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 12,
                  marginBottom: 8,
                  flexWrap: "wrap",
                }}
              >
                <strong style={{ fontSize: 14 }}>
                  {t.delivery.previewFee}:{" "}
                  {fee === null ? t.delivery.quoted : formatVnd(fee, locale)}
                </strong>
                <button
                  formAction={deleteDeliveryZoneAction}
                  type="submit"
                  className="admin-btn secondary"
                >
                  {t.common.delete}
                </button>
              </div>
              <div className="admin-grid-2">
                <label className="admin-field">
                  <span>{t.common.nameEn}</span>
                  <input name="nameEn" required defaultValue={zone.nameEn} />
                </label>
                <label className="admin-field">
                  <span>{t.common.nameVi}</span>
                  <input name="nameVi" required defaultValue={zone.nameVi} />
                </label>
              </div>
              <div className="admin-grid-2">
                <label className="admin-field">
                  <span>{t.delivery.kmStudio}</span>
                  <input
                    name="km"
                    type="number"
                    min={0}
                    required
                    defaultValue={zone.km}
                  />
                </label>
                <label className="admin-field">
                  <span>{t.common.sort}</span>
                  <input
                    name="sortOrder"
                    type="number"
                    defaultValue={zone.sortOrder}
                  />
                </label>
              </div>
              <div className="admin-grid-2">
                <label className="admin-field">
                  <span>{t.delivery.noteEn}</span>
                  <input name="noteEn" defaultValue={zone.noteEn} />
                </label>
                <label className="admin-field">
                  <span>{t.delivery.noteVi}</span>
                  <input name="noteVi" defaultValue={zone.noteVi} />
                </label>
              </div>
              <div style={{ display: "flex", gap: 20, flexWrap: "wrap", marginBottom: 12 }}>
                <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
                  <input
                    type="checkbox"
                    name="active"
                    defaultChecked={zone.active}
                  />
                  {t.common.active}
                </label>
                <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
                  <input
                    type="checkbox"
                    name="quoteOnly"
                    defaultChecked={zone.quoteOnly}
                  />
                  {t.delivery.quoteOnly}
                </label>
              </div>
              <button type="submit" className="admin-btn">
                {t.common.save}
              </button>
            </form>
          );
        })}
      </div>

      <form
        action={saveDeliveryZoneAction}
        className="admin-card"
        style={{ marginTop: 24, maxWidth: 820 }}
      >
        <input type="hidden" name="citySlug" value={citySlug} />
        <h3 style={{ marginTop: 0, fontFamily: "serif", fontSize: 22 }}>
          {t.delivery.addZone} · {cityLabel}
        </h3>
        <div className="admin-grid-2">
          <label className="admin-field">
            <span>{t.common.nameEn}</span>
            <input name="nameEn" required placeholder={`${cityLabel} centre`} />
          </label>
          <label className="admin-field">
            <span>{t.common.nameVi}</span>
            <input name="nameVi" required />
          </label>
        </div>
        <div className="admin-grid-2">
          <label className="admin-field">
            <span>{t.delivery.kmStudio}</span>
            <input name="km" type="number" min={0} defaultValue={5} required />
          </label>
          <label className="admin-field">
            <span>{t.common.sort}</span>
            <input name="sortOrder" type="number" defaultValue={zones.length + 1} />
          </label>
        </div>
        <div className="admin-grid-2">
          <label className="admin-field">
            <span>{t.delivery.noteEn}</span>
            <input name="noteEn" />
          </label>
          <label className="admin-field">
            <span>{t.delivery.noteVi}</span>
            <input name="noteVi" />
          </label>
        </div>
        <div style={{ display: "flex", gap: 20, flexWrap: "wrap", marginBottom: 12 }}>
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
            <input type="checkbox" name="active" defaultChecked />
            {t.common.active}
          </label>
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
            <input type="checkbox" name="quoteOnly" />
            {t.delivery.quoteOnly}
          </label>
        </div>
        <button type="submit" className="admin-btn">
          {t.delivery.addZone}
        </button>
      </form>

      <h2 style={{ fontFamily: "serif", fontSize: 28, margin: "40px 0 12px" }}>
        {t.delivery.rulesTitle} · {cityLabel}
      </h2>
      <form action={saveDeliverySettingsAction} className="admin-card" style={{ maxWidth: 720 }}>
        <input type="hidden" name="citySlug" value={citySlug} />
        <label className="admin-field">
          <span>{t.delivery.studioName}</span>
          <input name="studioName" defaultValue={config.studioName} required />
        </label>
        <div className="admin-grid-2">
          <label className="admin-field">
            <span>{t.delivery.includedKm}</span>
            <input
              name="includedKm"
              type="number"
              min={1}
              defaultValue={config.includedKm}
              required
            />
          </label>
          <label className="admin-field">
            <span>{t.delivery.baseFee}</span>
            <input
              name="baseFee"
              type="number"
              min={0}
              step={1000}
              defaultValue={config.baseFee}
              required
            />
          </label>
        </div>
        <div className="admin-grid-2">
          <label className="admin-field">
            <span>{t.delivery.midKm}</span>
            <input name="midKm" type="number" min={1} defaultValue={config.midKm} required />
          </label>
          <label className="admin-field">
            <span>{t.delivery.midFee}</span>
            <input
              name="midFee"
              type="number"
              min={0}
              step={1000}
              defaultValue={config.midFee}
              required
            />
          </label>
        </div>
        <div className="admin-grid-2">
          <label className="admin-field">
            <span>{t.delivery.maxKm}</span>
            <input name="maxKm" type="number" min={1} defaultValue={config.maxKm} required />
          </label>
          <label className="admin-field">
            <span>{t.delivery.maxFee}</span>
            <input
              name="maxFee"
              type="number"
              min={0}
              step={1000}
              defaultValue={config.maxFee}
              required
            />
          </label>
        </div>
        <button type="submit" className="admin-btn" style={{ marginTop: 12 }}>
          {t.delivery.saveRules}
        </button>
      </form>
    </AdminShell>
  );
}

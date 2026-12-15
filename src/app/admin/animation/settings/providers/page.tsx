import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { prisma } from "@/lib/db";
import { canConfigureAnimationStudio } from "@/features/animation-studio/authz";
import { providerSettingsSnapshot } from "@/features/animation-studio/provider-settings";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import {
  checkFalKeyAction,
  readFalUsageAction,
  removeFalKeyAction,
  saveFalKeyAction,
} from "./actions";

export default async function ProviderSecretsPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    saved?: string;
    removed?: string;
    check?: string;
    balance?: string;
    usage?: string;
    amount?: string;
    currency?: string;
    spent?: string;
  }>;
}) {
  const staff = await requireStaff();
  if (!canConfigureAnimationStudio(staff.role)) redirect("/admin?denied=1");
  if (!(await isAnimationStudioEnabled())) redirect("/admin/animation");
  const { t } = await getAdminT();
  const copy = t.animation;
  const query = await searchParams;
  const snapshot = await providerSettingsSnapshot();
  const audit = await prisma.staffAuditLog.findMany({
    where: { entityType: "animation_provider", entityId: "fal" },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { id: true, action: true, summary: true, createdAt: true, staffEmail: true },
  });

  const checkLabel = query.check === "key_missing" ? copy.providerCheckKeyMissing
    : query.check === "pricing_unavailable" ? copy.providerCheckPricingUnavailable
      : query.check === "pricing_readable" ? copy.providerCheckReadable
        : query.check === "secret_unreadable" ? copy.providerCheckUnreadable
          : query.check ? copy.providerCheckUnknown : "";

  return (
    <AdminShell title={copy.providerKeySettings} section="animation">
      <p><Link className="admin-animation-back" href="/admin/animation/providers">{copy.back}</Link></p>
      <p>{copy.providerKeySettingsHint}</p>
      <p>{copy.paidOff}</p>
      {query.error ? (
        <p className="admin-animation-error">
          {query.error === "secrets_key_missing" ? copy.providerEncryptionMissing
            : query.error === "invalid_provider_key" ? copy.providerKeyInvalid
              : query.error === "secret_unreadable" ? copy.providerCheckUnreadable
                : copy.errorGeneric}
        </p>
      ) : null}
      {query.saved ? <p>{copy.providerKeySaved}</p> : null}
      {query.removed ? <p>{copy.providerKeyRemoved}</p> : null}
      <section className="admin-card admin-animation-stack">
        <p>{snapshot.keySource === "encrypted_store" || snapshot.keyConfigured ? copy.providerKeyConfigured : copy.providerKeyMissing}</p>
        <p>{snapshot.paidGenerationEnabled || snapshot.paidMediaEnabled ? copy.paidYes : copy.paidOff}</p>
        <p>{copy.providerKeyHint}</p>
        <p>{snapshot.encryptionReady ? copy.providerEncryptionReady : copy.providerEncryptionMissing}</p>
        {!snapshot.encryptionReady ? <p>{copy.providerEncryptionSetup}</p> : null}
        {snapshot.keyUpdatedAt ? <p>{copy.providerKeyUpdated}: {snapshot.keyUpdatedAt}</p> : null}
        <form action={saveFalKeyAction} className="admin-animation-stack" autoComplete="off">
          <label className="admin-field">
            <span>{copy.providerKeyField}</span>
            <input
              name="apiKey"
              type="password"
              autoComplete="new-password"
              required
              minLength={16}
              maxLength={400}
            />
          </label>
          <button className="admin-btn" type="submit" disabled={!snapshot.encryptionReady}>
            {snapshot.keySource === "encrypted_store" ? copy.providerKeyReplace : copy.providerKeySave}
          </button>
        </form>
        {snapshot.keySource === "encrypted_store" ? (
          <form action={removeFalKeyAction}>
            <button className="admin-btn secondary" type="submit">{copy.providerKeyRemove}</button>
          </form>
        ) : null}
        <form action={checkFalKeyAction}>
          <button className="admin-btn secondary" type="submit">{copy.providerCheck}</button>
        </form>
        <p>{copy.providerCheckNotAuthorization}</p>
        <p>{snapshot.paidAuthorized ? copy.providerGenerationAuthorized : copy.providerGenerationNotAuthorized}</p>
        {checkLabel ? <p>{copy.providerCheckResult}: {checkLabel}</p> : null}
        <form action={readFalUsageAction}>
          <button className="admin-btn secondary" type="submit">{copy.providerReadUsage}</button>
        </form>
        {query.balance ? (
          <p>
            {copy.providerBalance}: {
              query.balance === "available"
                ? `${/^\d+(\.\d+)?$/.test(query.amount || "") ? query.amount : ""} ${query.currency === "USD" ? "USD" : ""}`
                : query.balance === "permission_denied"
                  ? copy.providerBalanceDenied
                  : copy.providerBalanceUnavailable
            }
          </p>
        ) : null}
        {query.usage ? (
          <p>
            {copy.providerUsage}: {
              query.usage === "available"
                ? `${/^\d+(\.\d+)?$/.test(query.spent || "") ? query.spent : "0"} USD`
                : query.usage === "permission_denied"
                  ? copy.providerUsageDenied
                  : copy.providerBalanceUnavailable
            }
          </p>
        ) : null}
      </section>
      <section className="admin-card admin-animation-stack">
        <h2>{copy.providerAudit}</h2>
        <ul className="admin-animation-list">
          {audit.map((row) => (
            <li key={row.id}>
              {row.createdAt.toISOString()} · {row.action} · {row.summary}
            </li>
          ))}
        </ul>
      </section>
    </AdminShell>
  );
}

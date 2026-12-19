import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canConfigureAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getStudioSettings } from "@/features/animation-studio/settings";
import { listSeriesCards } from "@/features/animation-studio/studio-overview";
import { seedIvoryAction, setStudioEnabledAction } from "../actions";
import { StudioCmsNav } from "../studio-cms-nav";

export default async function AnimationAdvancedPage() {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const { t } = await getAdminT();
  const copy = t.animation;
  const settings = await getStudioSettings();
  const canConfigure = canConfigureAnimationStudio(staff.role);
  const ivoryCard = settings.enabled
    ? (await listSeriesCards()).find((row) => row.slug === "ivory")
    : undefined;
  const ivoryExists = Boolean(ivoryCard);
  const ivoryId = ivoryCard?.id;

  return (
    <AdminShell title={copy.advancedSettings} section="animation">
      <StudioCmsNav copy={copy} active="advanced" seriesId={ivoryId || undefined} />
      <p><Link href="/admin/animation">{copy.back}</Link></p>
      <p>{copy.advancedDeveloperHint}</p>
      <section className="admin-card admin-animation-stack">
        <h2>{copy.navAdvanced}</h2>
        <div className="admin-animation-hub">
          {ivoryId ? (
            <>
              <Link href={`/admin/animation/series/${ivoryId}/pilot`}>{copy.testScene}</Link>
              <Link href={`/admin/animation/series/${ivoryId}/compare`}>{copy.compareAiModels}</Link>
              <Link href={`/admin/animation/series/${ivoryId}/media`}>{copy.createAnimation}</Link>
              <Link href={`/admin/animation/series/${ivoryId}/continuity`}>{copy.storyConsistency}</Link>
              <Link href={`/admin/animation/series/${ivoryId}/import`}>{copy.importExport}</Link>
              <Link href={`/admin/animation/providers`}>{copy.providerSettings}</Link>
            </>
          ) : null}
          <Link href="/admin/animation/jobs">{copy.productionActivity}</Link>
        </div>
      </section>
      <section className="admin-card admin-animation-stack">
        <p>{settings.enabled ? copy.enabledState : copy.disabledState}</p>
        <p>{copy.settingEnabledHelp}</p>
        <p>{copy.paidOff}</p>
        <p>{copy.settingPaidHelp}</p>
        <p>{copy.publishingOff}</p>
        <p>{copy.settingPublishingHelp}</p>
        <p>{copy.outputSpec}</p>
        <p>{copy.mockOutputSpec}</p>
        <p><Link href="/admin/animation/jobs">{copy.productionActivity}</Link></p>
        {canConfigure && !ivoryExists ? (
          <form action={seedIvoryAction} className="admin-animation-stack">
            <p>{copy.seedHint}</p>
            <button className="admin-btn secondary" type="submit">{copy.initializeSeriesTemplate}</button>
          </form>
        ) : null}
        {canConfigure ? (
          <form action={setStudioEnabledAction}>
            <input type="hidden" name="enabled" value={settings.enabled ? "0" : "1"} />
            <p>{copy.settingDisableHelp}</p>
            <button className="admin-btn secondary" type="submit">
              {settings.enabled ? copy.disable : copy.enable}
            </button>
          </form>
        ) : null}
      </section>
    </AdminShell>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canConfigureAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getStudioSettings } from "@/features/animation-studio/settings";
import { listSeriesCards } from "@/features/animation-studio/studio-overview";
import { seedIvoryAction, setStudioEnabledAction } from "../actions";

export default async function AnimationAdvancedPage() {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const { t } = await getAdminT();
  const copy = t.animation;
  const settings = await getStudioSettings();
  const canConfigure = canConfigureAnimationStudio(staff.role);
  const ivoryExists = settings.enabled
    ? (await listSeriesCards()).some((row) => row.slug === "ivory")
    : false;

  return (
    <AdminShell title={copy.advancedSettings} section="animation">
      <p><Link href="/admin/animation/settings">{copy.back}</Link></p>
      <p>{copy.advancedHint}</p>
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

import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canConfigureAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getStudioSettings } from "@/features/animation-studio/settings";
import { StudioCmsNav } from "../studio-cms-nav";

export default async function AnimationSettingsHubPage() {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role)) redirect("/admin?denied=1");
  const canConfigure = canConfigureAnimationStudio(staff.role);
  if (!canConfigure) redirect("/admin?denied=1");
  const { t } = await getAdminT();
  const copy = t.animation;
  const settings = await getStudioSettings();

  return (
    <AdminShell title={copy.studioSettings} section="animation">
      <StudioCmsNav copy={copy} active="settings" />
      <p><Link className="admin-animation-back" href="/admin/animation">{copy.back}</Link></p>
      <p>{copy.studioSettingsHint}</p>
      <p>{settings.enabled ? copy.enabledState : copy.disabledState}</p>
      <p>{settings.paidGenerationEnabled || settings.paidMediaEnabled ? copy.paidYes : copy.paidOff}</p>
      <p>{settings.publishingEnabled ? copy.publishingOn : copy.publishingOff}</p>
      <nav className="studio-settings-grid" aria-label={copy.studioSettings}>
        <Link href="/admin/animation/settings/providers" className="studio-settings-card">
          <strong>{copy.aiConnections}</strong>
          <span>{copy.aiConnectionsHint}</span>
        </Link>
        <Link href="/admin/animation/providers" className="studio-settings-card">
          <strong>{copy.providerSettings}</strong>
          <span>{copy.providerSettingsHint}</span>
        </Link>
        <Link href="/admin/animation/budget" className="studio-settings-card">
          <strong>{copy.budgetAnalytics}</strong>
          <span>{copy.settingPaidHelp}</span>
        </Link>
        <Link href="/admin/animation/publishing" className="studio-settings-card">
          <strong>{copy.socialConnections}</strong>
          <span>{copy.settingPublishingHelp}</span>
        </Link>
        <Link href="/admin/animation/advanced" className="studio-settings-card">
          <strong>{copy.advancedSettings}</strong>
          <span>{copy.advancedHint}</span>
        </Link>
        <Link href="/admin/animation/jobs" className="studio-settings-card">
          <strong>{copy.productionActivity}</strong>
          <span>{copy.jobs}</span>
        </Link>
      </nav>
    </AdminShell>
  );
}

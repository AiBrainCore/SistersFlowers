import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canConfigureAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { formatUsdMicros } from "@/features/animation-studio/money";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { studioBudgetSnapshot } from "@/features/animation-studio/studio-overview";
import { updateBudgetAction } from "../actions";
import { StudioCmsNav } from "../studio-cms-nav";

export default async function AnimationBudgetPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role)) redirect("/admin?denied=1");
  if (!(await isAnimationStudioEnabled())) redirect("/admin/animation");
  const { t } = await getAdminT();
  const copy = t.animation;
  const query = await searchParams;
  const snapshot = await studioBudgetSnapshot();
  const canConfigure = canConfigureAnimationStudio(staff.role);

  return (
    <AdminShell title={copy.budgetAnalytics} section="animation">
      <StudioCmsNav copy={copy} active="analytics" />
      <p><Link href="/admin/animation">{copy.back}</Link></p>
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}
      <p>{copy.budgetHint}</p>
      <p>{copy.targetEpisodeCost}</p>
      <p>{copy.settingPaidHelp}</p>
      <section className="admin-card admin-animation-stack">
        <p>{copy.spentToday}: {formatUsdMicros(snapshot.spentDay)} USD</p>
        <p>{copy.spentMonth}: {formatUsdMicros(snapshot.spentMonth)} USD</p>
        <p>{copy.reservedNow}: {formatUsdMicros(snapshot.reservedNow)} USD</p>
        <p>{copy.remainingDay}: {formatUsdMicros(snapshot.remainingDay)} USD</p>
        <p>{copy.remainingMonth}: {formatUsdMicros(snapshot.remainingMonth)} USD</p>
        <p>{copy.projectedEpisodeCost}: {formatUsdMicros(snapshot.projectedShotMicros)} USD</p>
        <p>{copy.episodeLimit}: {formatUsdMicros(snapshot.settings.episodeLimitMicros)} USD</p>
        <p>{copy.dayLimit}: {formatUsdMicros(snapshot.settings.dayLimitMicros)} USD</p>
        <p>{copy.monthLimit}: {formatUsdMicros(snapshot.settings.monthLimitMicros)} USD</p>
      </section>
      {canConfigure ? (
        <form action={updateBudgetAction} className="admin-card admin-animation-grid">
          <label className="admin-field">
            <span>{copy.episodeLimit}</span>
            <input name="episodeLimit" defaultValue={formatUsdMicros(snapshot.settings.episodeLimitMicros)} required />
          </label>
          <label className="admin-field">
            <span>{copy.dayLimit}</span>
            <input name="dayLimit" defaultValue={formatUsdMicros(snapshot.settings.dayLimitMicros)} required />
          </label>
          <label className="admin-field">
            <span>{copy.monthLimit}</span>
            <input name="monthLimit" defaultValue={formatUsdMicros(snapshot.settings.monthLimitMicros)} required />
          </label>
          <button className="admin-btn" type="submit">{copy.saveLimits}</button>
        </form>
      ) : null}
    </AdminShell>
  );
}

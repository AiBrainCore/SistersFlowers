import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canUseAnimationStudio } from "@/features/animation-studio/authz";
import { localizedTitle } from "@/features/animation-studio/locale-text";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { listSeriesCards } from "@/features/animation-studio/studio-overview";
import { seriesVisibleToCity } from "@/features/animation-studio/series-access";
import { getSeries } from "@/features/animation-studio/catalog";

export default async function AnimationPublishingPage() {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role)) redirect("/admin?denied=1");
  if (!(await isAnimationStudioEnabled())) redirect("/admin/animation");
  const { locale, t } = await getAdminT();
  const copy = t.animation;
  const cards = (await listSeriesCards()).filter((row) => seriesVisibleToCity(row.cityScope, staff.cityScope));
  const series = await Promise.all(cards.map((row) => getSeries(row.id)));

  return (
    <AdminShell title={copy.publishingCenter} section="animation">
      <p><Link href="/admin/animation">{copy.back}</Link></p>
      <p>{copy.publishingHint}</p>
      <p>{copy.publishingOff}</p>
      {series.map((row) => row ? (
        <section key={row.id} className="admin-card admin-animation-stack">
          <h2>{localizedTitle(locale, row)}</h2>
          {row.seasons.flatMap((season) => season.episodes.map((episode) => (
            <p key={episode.id}>
              <Link href={`/admin/animation/episodes/${episode.id}`}>
                {episode.number}. {localizedTitle(locale, episode)}
              </Link>
            </p>
          )))}
        </section>
      ) : null)}
    </AdminShell>
  );
}

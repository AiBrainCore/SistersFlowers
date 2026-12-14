import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getSeries } from "@/features/animation-studio/catalog";
import { listCreativeRevisions } from "@/features/animation-studio/creative";
import { localizedTitle } from "@/features/animation-studio/locale-text";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { isCityScope } from "@/lib/staff-roles";
import { StudioNav } from "../../../studio-nav";

export default async function CreativeStudioPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role) || !isCityScope(staff.cityScope)) redirect("/admin?denied=1");
  if (!(await isAnimationStudioEnabled())) redirect("/admin/animation");
  const { id } = await params;
  const series = await getSeries(id);
  if (!series) notFound();
  const { locale, t } = await getAdminT();
  const copy = t.animation;
  const bible = await listCreativeRevisions(series.id, "bible", series.id);

  return (
    <AdminShell title={copy.creativeStudio} section="animation">
      <StudioNav seriesId={series.id} copy={copy} />
      <p>{localizedTitle(locale, series)}</p>
      <p>{copy.creativeHint}</p>
      <p>{copy.pendingImport}</p>
      <section className="admin-card admin-animation-stack">
        <h2>{copy.seriesBible}</h2>
        <p>{bible[0] ? `${copy.version} ${bible[0].version} · ${bible[0].canonState === "canon" ? copy.canonApproved : copy.canonDraft}` : copy.canonDraft}</p>
        <Link href={`/admin/animation/series/${series.id}/bible`}>{copy.seriesBible}</Link>
      </section>
      <section className="admin-card admin-animation-stack">
        <h2>{copy.seasonPlanner}</h2>
        {series.seasons.map((season) => (
          <div key={season.id}>
            <h3>{localizedTitle(locale, season) || `${copy.seasonNumber} ${season.number}`}</h3>
            <ul className="admin-animation-list">
              {season.episodes.map((episode) => (
                <li key={episode.id}>
                  <Link href={`/admin/animation/episodes/${episode.id}/script`}>
                    {episode.number}. {localizedTitle(locale, episode)}
                  </Link>
                  {" · "}
                  <Link href={`/admin/animation/episodes/${episode.id}/storyboard`}>{copy.storyboard}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
      <section className="admin-card admin-animation-stack">
        <h2>{copy.assetLibrary}</h2>
        <p>{copy.privateAsset}</p>
        <ul className="admin-animation-list">
          {series.assets.map((asset) => (
            <li key={asset.id}>
              <a href={`/api/admin/animation/assets/${asset.id}`}>{asset.kind}</a>
              {" · "}
              {asset.approved ? copy.approved : copy.notApproved}
            </li>
          ))}
        </ul>
      </section>
    </AdminShell>
  );
}

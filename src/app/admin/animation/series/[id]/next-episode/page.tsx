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
import { seriesVisibleToCity } from "@/features/animation-studio/series-access";
import { isCityScope } from "@/lib/staff-roles";
import { prisma } from "@/lib/db";
import { StudioNav } from "../../../studio-nav";

export default async function NextEpisodePage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role) || !isCityScope(staff.cityScope)) redirect("/admin?denied=1");
  if (!(await isAnimationStudioEnabled())) redirect("/admin/animation");
  const { id } = await params;
  const series = await getSeries(id);
  if (!series || !seriesVisibleToCity(series.cityScope, staff.cityScope)) notFound();
  const { locale, t } = await getAdminT();
  const copy = t.animation;
  const episodes = series.seasons.flatMap((season) => season.episodes.map((episode) => ({ season, episode })));
  const latest = episodes.at(-1);

  const steps = latest ? await (async () => {
    const scripts = await listCreativeRevisions(series.id, "episode_script", latest.episode.id);
    const boards = await listCreativeRevisions(series.id, "storyboard", latest.episode.id);
    const production = await prisma.animEpisodeProduction.findFirst({
      where: { episodeId: latest.episode.id },
      orderBy: { version: "desc" },
    });
    return [
      { label: copy.stepScript, href: `/admin/animation/episodes/${latest.episode.id}/script`, done: scripts.some((row) => row.canonState === "canon") },
      { label: copy.stepStoryboard, href: `/admin/animation/episodes/${latest.episode.id}/storyboard`, done: boards.some((row) => row.canonState === "canon") },
      { label: copy.stepShots, href: `/admin/animation/series/${series.id}/media`, done: production?.status === "awaiting_voice_review" || production?.status === "awaiting_timeline_approval" || production?.status === "completed" },
      { label: copy.stepVoices, href: `/admin/animation/series/${series.id}/voices`, done: production?.status === "awaiting_timeline_approval" || production?.status === "completed" },
      { label: copy.stepTimeline, href: `/admin/animation/episodes/${latest.episode.id}`, done: production?.status === "completed" },
      { label: copy.stepReview, href: `/admin/animation/episodes/${latest.episode.id}/production`, done: production?.status === "completed" },
    ];
  })() : [];

  return (
    <AdminShell title={copy.nextEpisode} section="animation">
      <StudioNav seriesId={series.id} copy={copy} />
      <p>{copy.nextEpisodeHint}</p>
      <p>{copy.paidGenerationStillOff}</p>
      {!latest ? <p>{copy.emptySeries}</p> : <p>{latest.episode.number}. {localizedTitle(locale, latest.episode)}</p>}
      <ol className="admin-animation-stack">
        {steps.map((step) => (
          <li key={step.href} className="admin-card">
            <strong>{step.label}</strong>
            {" · "}
            <Link href={step.href}>{copy.openStep}</Link>
            {step.done ? ` · ${copy.approved}` : ` · ${copy.notApproved}`}
          </li>
        ))}
      </ol>
      <p><Link href={`/admin/animation/series/${series.id}/library`}>{copy.animationLibrary}</Link></p>
      <p><Link href={`/admin/animation/series/${series.id}`}>{copy.seasonsEpisodes}</Link></p>
    </AdminShell>
  );
}

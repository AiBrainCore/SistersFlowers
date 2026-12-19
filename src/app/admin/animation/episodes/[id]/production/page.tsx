import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getEpisode } from "@/features/animation-studio/catalog";
import { listEpisodeProductions } from "@/features/animation-studio/episode-production";
import { localizedTitle } from "@/features/animation-studio/locale-text";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { isCityScope } from "@/lib/staff-roles";
import { seriesVisibleToCity } from "@/features/animation-studio/series-access";
import { prisma } from "@/lib/db";
import {
  advanceProductionAction,
  prepareEpisodeDraftAction,
  retryProductionAction,
  startProductionAction,
} from "../../../production-actions";
import { blackEnvelopeDraft } from "@/features/animation-studio/episode-draft";

export default async function EpisodeProductionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role) || !isCityScope(staff.cityScope)) redirect("/admin?denied=1");
  if (!(await isAnimationStudioEnabled())) redirect("/admin/animation");
  const { id } = await params;
  const episode = await getEpisode(id);
  if (!episode) notFound();
  const series = await prisma.animSeries.findUnique({ where: { id: episode.season.seriesId } });
  if (!series || !seriesVisibleToCity(series.cityScope, staff.cityScope)) notFound();
  const { locale, t } = await getAdminT();
  const copy = t.animation;
  const query = await searchParams;
  const runs = await listEpisodeProductions(episode.id, series.id, { cityScope: staff.cityScope });
  const current = runs[0];

  return (
    <AdminShell title={copy.episodeProduction} section="animation">
      <p>
        <Link href={`/admin/animation/episodes/${episode.id}`}>{copy.back}</Link>
        {" · "}
        <Link href={`/admin/animation/episodes/${episode.id}/script`}>{copy.scriptWorkspace}</Link>
        {" · "}
        <Link href={`/admin/animation/episodes/${episode.id}/storyboard`}>{copy.storyboard}</Link>
      </p>
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}
      <p>{localizedTitle(locale, episode)}</p>
      <p>{copy.episodeProductionHint}</p>
      <p>{copy.episodeDraftHint}</p>
      <form action={prepareEpisodeDraftAction} className="admin-card admin-animation-stack">
        <input type="hidden" name="seriesId" value={series.id} />
        <input type="hidden" name="episodeId" value={episode.id} />
        <button className="admin-btn secondary" type="submit">{copy.prepareEpisodeDraft}</button>
      </form>
      <section className="admin-card admin-animation-stack">
        <h2>{copy.scriptNotApproved}</h2>
        {blackEnvelopeDraft().scenes.map((scene) => (
          <article key={scene.title}>
            <p>{scene.title} · {scene.notes}</p>
            {scene.shots.filter((shot) => shot.dialogueVi).map((shot) => (
              <p key={`${scene.title}-${shot.dialogueVi}`}>{shot.speaker}: {shot.dialogueVi} / {shot.subtitleEn}</p>
            ))}
          </article>
        ))}
      </section>
      <form action={startProductionAction} className="admin-card admin-animation-stack">
        <p>{copy.mockPreparation}</p>
        <input type="hidden" name="seriesId" value={series.id} />
        <input type="hidden" name="episodeId" value={episode.id} />
        <button className="admin-btn" type="submit">{copy.startProduction}</button>
      </form>
      {current ? (
        <section className="admin-card admin-animation-stack">
          <p>{copy.version} {current.version} · {current.currentStep} · {current.status}</p>
          <p>{current.estimatedCostMicros.toString()} · {current.actualCostMicros.toString()} · {current.retryCount}/{current.retryLimit}</p>
          {current.errorCode ? <p>{current.errorCode}</p> : null}
          <form action={advanceProductionAction} className="admin-animation-inline">
            <input type="hidden" name="seriesId" value={series.id} />
            <input type="hidden" name="episodeId" value={episode.id} />
            <input type="hidden" name="runId" value={current.id} />
            <button className="admin-btn" type="submit">{copy.advanceProduction}</button>
          </form>
          {current.status === "failed" ? (
            <form action={retryProductionAction} className="admin-animation-inline">
              <input type="hidden" name="seriesId" value={series.id} />
              <input type="hidden" name="episodeId" value={episode.id} />
              <input type="hidden" name="runId" value={current.id} />
              <button className="admin-btn secondary" type="submit">{copy.retryProduction}</button>
            </form>
          ) : null}
        </section>
      ) : null}
      <section className="admin-card admin-animation-stack">
        <h2>{copy.productionVersions}</h2>
        <ul className="admin-animation-list">
          {runs.map((run) => (
            <li key={run.id}>{copy.version} {run.version} · {run.currentStep} · {run.status}</li>
          ))}
        </ul>
      </section>
    </AdminShell>
  );
}

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getEpisode } from "@/features/animation-studio/catalog";
import { episodeWorkspaceSnapshot, type EpisodeStageId } from "@/features/animation-studio/episode-progress";
import { localizedTitle } from "@/features/animation-studio/locale-text";
import { seriesVisibleToCity } from "@/features/animation-studio/series-access";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";

function stageHref(seriesId: string, episodeId: string, stageId: EpisodeStageId, href: string) {
  if (href === "script") return `/admin/animation/episodes/${episodeId}/script`;
  if (href === "storyboard") return `/admin/animation/episodes/${episodeId}/storyboard`;
  if (href === "references") return `/admin/animation/series/${seriesId}/references`;
  if (href === "media") return `/admin/animation/series/${seriesId}/media`;
  if (href === "voices") return `/admin/animation/series/${seriesId}/voices`;
  if (href === "publish") return `/admin/animation/publishing`;
  return `/admin/animation/episodes/${episodeId}`;
}

export default async function EpisodeProducePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; step?: string }>;
}) {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role)) redirect("/admin?denied=1");
  if (!(await isAnimationStudioEnabled())) redirect("/admin/animation");
  const { id } = await params;
  const episode = await getEpisode(id);
  if (!episode) notFound();
  const series = episode.season.series;
  if (!seriesVisibleToCity(series.cityScope, staff.cityScope)) notFound();
  const snapshot = await episodeWorkspaceSnapshot(series.id, episode.id);
  if (!snapshot) notFound();
  const { locale, t } = await getAdminT();
  const copy = t.animation;
  const query = await searchParams;
  const requested = query.step as EpisodeStageId | undefined;
  const activeStage = snapshot.stages.find((stage) => stage.id === requested)
    || snapshot.stages.find((stage) => stage.state === "current")
    || snapshot.stages[0];
  const activeIndex = snapshot.stages.findIndex((stage) => stage.id === activeStage.id);
  const nextStage = snapshot.stages[activeIndex + 1];
  const prevStage = snapshot.stages[activeIndex - 1];
  const stageCopy: Record<EpisodeStageId, { title: string; help: string }> = {
    story: { title: copy.stageStory, help: copy.stageStoryHelp },
    scenes: { title: copy.stageScenes, help: copy.stageScenesHelp },
    visuals: { title: copy.stageVisuals, help: copy.stageVisualsHelp },
    animation: { title: copy.stageAnimation, help: copy.stageAnimationHelp },
    voices: { title: copy.stageVoices, help: copy.stageVoicesHelp },
    final: { title: copy.stageFinal, help: copy.stageFinalHelp },
    publish: { title: copy.stagePublish, help: copy.stagePublishHelp },
  };
  const nextActionLabels: Record<string, string> = {
    nextWriteScript: copy.nextWriteScript,
    nextReviewScript: copy.nextReviewScript,
    nextReviewScenes: copy.nextReviewScenes,
    nextChooseVisuals: copy.nextChooseVisuals,
    nextCreateAnimation: copy.nextCreateAnimation,
    nextReviewVoices: copy.nextReviewVoices,
    nextReviewFinal: copy.nextReviewFinal,
    nextPublishLater: copy.nextPublishLater,
  };
  const nextActionLabel = nextActionLabels[snapshot.nextActionKey] || copy.nextReviewScript;
  const episodeTitle = localizedTitle(locale, episode);

  return (
    <AdminShell title={episodeTitle} section="animation">
      <p className="studio-breadcrumb">
        <Link href={`/admin/animation/series/${series.id}`}>{localizedTitle(locale, series)}</Link>
        <span aria-hidden> / </span>
        <span>{copy.seasonNumber} {episode.season.number}</span>
        <span aria-hidden> / </span>
        <span>{copy.episodeNumber} {episode.number}</span>
      </p>
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}

      <section className="studio-produce-card">
        <h1>{episodeTitle}</h1>
        <div className="studio-produce-progress" aria-hidden>
          {snapshot.stages.map((stage) => (
            <span
              key={stage.id}
              className={
                stage.state === "done"
                  ? "studio-produce-seg studio-produce-seg--done"
                  : stage.state === "current"
                    ? "studio-produce-seg studio-produce-seg--current"
                    : "studio-produce-seg"
              }
            />
          ))}
        </div>
        <p className="studio-produce-step">
          {copy.stepOf.replace("{current}", String(snapshot.stageIndex)).replace("{total}", String(snapshot.stageCount))}
        </p>
        <p className="studio-produce-next">{nextActionLabel}</p>

        <ol className="studio-produce-steps">
          {snapshot.stages.map((stage, index) => {
            const open = stage.id === activeStage.id;
            const labels = stageCopy[stage.id];
            const href = stageHref(series.id, episode.id, stage.id, stage.href);
            return (
              <li key={stage.id} className={open ? "studio-produce-step-item studio-produce-step-item--open" : "studio-produce-step-item"}>
                <Link href={`/admin/animation/episodes/${episode.id}/produce?step=${stage.id}`} className="studio-produce-step-head">
                  <span className="studio-produce-num">{index + 1}</span>
                  <strong>{labels.title}</strong>
                  <span aria-hidden>{open ? "▴" : "›"}</span>
                </Link>
                {open ? (
                  <div className="studio-produce-step-body">
                    <p>{labels.help}</p>
                    {stage.state === "done" ? <p>{copy.stageDone}</p> : null}
                    {stage.state === "blocked" ? <p>{copy.stageBlocked}</p> : null}
                    {stage.paid ? <p>{copy.stageMayCostMoney}</p> : null}
                    {snapshot.completed && stage.id === "final" ? (
                      <p>
                        <Link href={`/admin/animation/episodes/${episode.id}`}>{copy.watchCompleted}</Link>
                      </p>
                    ) : null}
                    <p>
                      <Link className="admin-btn secondary" href={href}>{copy.openStep}</Link>
                    </p>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>

        <div className="studio-produce-nav">
          {prevStage ? (
            <Link className="admin-btn secondary" href={`/admin/animation/episodes/${episode.id}/produce?step=${prevStage.id}`}>
              {copy.back}
            </Link>
          ) : (
            <Link className="admin-btn secondary" href={`/admin/animation/series/${series.id}`}>
              {copy.back}
            </Link>
          )}
          {nextStage ? (
            <Link className="admin-btn" href={`/admin/animation/episodes/${episode.id}/produce?step=${nextStage.id}`}>
              {copy.previewNextStep}
            </Link>
          ) : (
            <Link className="admin-btn" href={`/admin/animation/episodes/${episode.id}`}>
              {copy.openStep}
            </Link>
          )}
        </div>
      </section>
    </AdminShell>
  );
}

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canApproveAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getEpisode } from "@/features/animation-studio/catalog";
import { listCreativeRevisions, parseScript } from "@/features/animation-studio/creative";
import { localizedTitle } from "@/features/animation-studio/locale-text";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { isCityScope } from "@/lib/staff-roles";
import {
  deriveTimelineAction,
  prepareWorkingDraftAction,
  saveScriptWorkspaceAction,
} from "../../../creative-actions";
import { CreativeHistory } from "../../../creative-history";
import { ScriptWorkspaceEditor } from "../../../script-workspace";

export default async function EpisodeScriptPage({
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
  const { locale, t } = await getAdminT();
  const copy = t.animation;
  const query = await searchParams;
  const seriesId = episode.season.seriesId;
  const revisions = await listCreativeRevisions(seriesId, "episode_script", episode.id);
  const script = revisions[0] ? parseScript(JSON.parse(revisions[0].payload)) : { notes: "", scenes: [] };
  const path = `/admin/animation/episodes/${episode.id}/script`;

  return (
    <AdminShell title={copy.scriptWorkspace} section="animation">
      <p>
        <Link href={`/admin/animation/episodes/${episode.id}`}>{copy.back}</Link>
        {" · "}
        <Link href={`/admin/animation/series/${seriesId}/studio`}>{copy.creativeStudio}</Link>
        {" · "}
        <Link href={`/admin/animation/episodes/${episode.id}/storyboard`}>{copy.storyboard}</Link>
      </p>
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}
      <p>{localizedTitle(locale, episode)} · {episode.status}</p>
      <p>{copy.workingDraft}</p>
      {episode.season.series.slug === "ivory" && episode.number === 1 && revisions.length === 0 ? (
        <form action={prepareWorkingDraftAction}>
          <input type="hidden" name="episodeId" value={episode.id} />
          <button className="admin-btn secondary" type="submit">{copy.prepareWorkingDraft}</button>
        </form>
      ) : null}
      <section className="admin-card">
        <ScriptWorkspaceEditor
          action={saveScriptWorkspaceAction}
          seriesId={seriesId}
          episodeId={episode.id}
          initial={script}
          labels={{
            notes: copy.notes,
            sceneTitle: copy.sceneTitle,
            dramaticPurpose: copy.dramaticPurpose,
            action: copy.action,
            camera: copy.camera,
            cameraWide: copy.cameraWide,
            cameraMedium: copy.cameraMedium,
            cameraClose: copy.cameraClose,
            cameraInsert: copy.cameraInsert,
            durationMs: copy.durationMs,
            emotion: copy.emotion,
            speaker: copy.speaker,
            dialogueVi: copy.dialogueVi,
            subtitleEn: copy.subtitleEn,
            cueStart: copy.cueStart,
            cueEnd: copy.cueEnd,
            visualPrompt: copy.visualPrompt,
            referenceAsset: copy.referenceAsset,
            addShot: copy.addShot,
            addScene: copy.addScene,
            saveDraft: copy.saveDraft,
          }}
        />
      </section>
      {revisions[0] ? (
        <section className="admin-card admin-animation-stack">
          <h2>{copy.dialogueEditor}</h2>
          {script.scenes.map((scene, sceneIndex) => (
            <div key={sceneIndex}>
              <h3>{scene.title}</h3>
              <ul className="admin-animation-list">
                {scene.shots.map((shot, shotIndex) => (
                  <li key={shotIndex}>
                    {shot.speaker || "—"} · {shot.emotion || "—"} · {shot.dialogueVi || "—"} · {shot.subtitleEn || "—"}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ) : null}
      <form action={deriveTimelineAction}>
        <input type="hidden" name="episodeId" value={episode.id} />
        <button className="admin-btn secondary" type="submit">{copy.applyTimelineDraft}</button>
      </form>
      <CreativeHistory
        revisions={revisions}
        returnTo={path}
        canApprove={canApproveAnimationStudio(staff.role)}
        copy={copy}
      />
    </AdminShell>
  );
}

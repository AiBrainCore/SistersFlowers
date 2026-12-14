import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canApproveAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getEpisode } from "@/features/animation-studio/catalog";
import { localizedTitle } from "@/features/animation-studio/locale-text";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { inspectTimelineReadiness } from "@/features/animation-studio/timeline-readiness";
import { listTimelines } from "@/features/animation-studio/timeline";
import { ReadAloudForm } from "../../read-aloud-button";
import {
  approveAssetAction,
  approveScriptAction,
  approveTimelineAction,
  createJobAction,
  createPilotOutlineAction,
  requestPublishAction,
  saveScriptAction,
  saveTimelineAction,
  uploadAssetAction,
} from "../../actions";

export default async function AnimationEpisodePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role)) redirect("/admin?denied=1");
  if (!(await isAnimationStudioEnabled())) redirect("/admin/animation");
  const { id } = await params;
  const episode = await getEpisode(id);
  if (!episode) notFound();
  const { locale, t } = await getAdminT();
  const copy = t.animation;
  const query = await searchParams;
  const canApprove = canApproveAnimationStudio(staff.role);
  const timelines = await listTimelines(episode.id);
  const readiness = await inspectTimelineReadiness(episode.id);
  const missing = "missing" in readiness ? readiness.missing : [];

  return (
    <AdminShell title={localizedTitle(locale, episode)} section="animation">
      <p>
        <Link href={`/admin/animation/series/${episode.season.seriesId}`}>{copy.back}</Link>
      </p>
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}
      <p>{episode.status} · {episode.durationTargetSec}s · {copy.currentVersion} {episode.currentScriptVersion}</p>
      <p>
        <Link href={`/admin/animation/episodes/${episode.id}/script`}>{copy.scriptWorkspace}</Link>
        {" · "}
        <Link href={`/admin/animation/episodes/${episode.id}/storyboard`}>{copy.storyboard}</Link>
        {" · "}
        <Link href={`/admin/animation/episodes/${episode.id}/production`}>{copy.episodeProduction}</Link>
        {" · "}
        <Link href={`/admin/animation/series/${episode.season.seriesId}/studio`}>{copy.creativeStudio}</Link>
      </p>
      <p>{copy.outputSpec}</p>
      <p>{copy.mockOutputSpec}</p>

      <section className="admin-card admin-animation-stack">
        <h2>{copy.timelineTitle}</h2>
        <p>{copy.timelineHint}</p>
        <p>{copy.timelineApprovalNote}</p>
        <p>{copy.continuityNote}</p>
        <p>{copy.pilotOutlineNote}</p>
        {missing.length ? (
          <div>
            <p>{copy.missingMedia}</p>
            <ul className="admin-animation-list">
              {missing.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ) : (
          <p>{copy.timelineReady}</p>
        )}
        {episode.season.series.slug === "ivory" && episode.number === 1 ? (
          <form action={createPilotOutlineAction}>
            <input type="hidden" name="episodeId" value={episode.id} />
            <button className="admin-btn secondary" type="submit">{copy.createPilotOutline}</button>
          </form>
        ) : null}
        {timelines.map((timeline) => (
          <article key={timeline.id} className="admin-animation-script">
            <p>
              {copy.timelineRevision} {timeline.revision} · {timeline.status === "approved" ? copy.approved : timeline.status}
              {" · "}
              {timeline.durationMs} ms
            </p>
            <ol className="admin-animation-list">
              {timeline.scenes.map((scene) => (
                <li key={scene.id}>
                  {scene.title} · {scene.durationMs} ms · {scene.shots.length} {copy.shotsLabel}
                  <ul>
                    {scene.shots.map((shot) => (
                      <li key={shot.id}>
                        {shot.cameraFraming} · {shot.durationMs} ms · {shot.transition}
                        {" · "}
                        {shot.assetId || copy.shotAssetMissing}
                        {shot.subtitles.length ? ` · ${shot.subtitles.length} ${copy.subtitlesLabel}` : ""}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
            {canApprove && timeline.status !== "approved" ? (
              <form action={approveTimelineAction}>
                <input type="hidden" name="episodeId" value={episode.id} />
                <input type="hidden" name="timelineId" value={timeline.id} />
                <button className="admin-btn secondary" type="submit">{copy.approveTimeline}</button>
              </form>
            ) : null}
          </article>
        ))}
        <form action={saveTimelineAction} className="admin-animation-stack">
          <input type="hidden" name="episodeId" value={episode.id} />
          <label className="admin-field">
            <span>{copy.timelineJson}</span>
            <textarea name="timelineJson" required maxLength={20000} />
          </label>
          <button className="admin-btn" type="submit">{copy.saveTimeline}</button>
        </form>
      </section>

      <section className="admin-card admin-animation-stack">
        <h2>{copy.scripts}</h2>
        {episode.scripts.map((script) => (
          <article key={script.id} className="admin-animation-script">
            <p>{copy.version} {script.version} · {script.status === "approved" ? copy.approved : script.status}</p>
            <pre>{script.body}</pre>
            {canApprove && script.status !== "approved" ? (
              <form action={approveScriptAction}>
                <input type="hidden" name="episodeId" value={episode.id} />
                <input type="hidden" name="scriptId" value={script.id} />
                <button className="admin-btn secondary" type="submit">{copy.approveScript}</button>
              </form>
            ) : null}
          </article>
        ))}
        <form action={saveScriptAction} className="admin-animation-stack">
          <input type="hidden" name="episodeId" value={episode.id} />
          <label className="admin-field">
            <span>{copy.scriptBody}</span>
            <textarea name="body" required maxLength={20000} />
          </label>
          <label className="admin-field">
            <span>{copy.notes}</span>
            <input name="notes" />
          </label>
          <button className="admin-btn" type="submit">{copy.saveScript}</button>
        </form>
      </section>

      <section className="admin-card admin-animation-stack">
        <h2>{copy.voicePreviewTitle}</h2>
        <ReadAloudForm
          labels={{
            speak: copy.voicePreviewSpeak,
            stop: copy.voicePreviewStop,
            loading: copy.voicePreviewLoading,
            disabled: copy.voicePreviewDisabled,
            failed: copy.voicePreviewFailed,
            fits: copy.voicePreviewFits,
            overflows: copy.voicePreviewOverflows,
            duration: copy.voicePreviewDuration,
            text: copy.voicePreviewText,
            language: copy.voicePreviewLanguage,
            cue: copy.voicePreviewCue,
            hint: copy.voicePreviewHint,
          }}
        />
      </section>

      <section className="admin-card admin-animation-stack">
        <h2>{copy.jobs}</h2>
        <ul>
          {episode.jobs.map((job) => (
            <li key={job.id}>
              <Link href={`/admin/animation/jobs/${job.id}`}>{job.kind}</Link>
              {" · "}
              {job.status}
            </li>
          ))}
        </ul>
        <form action={createJobAction} className="admin-animation-stack">
          <input type="hidden" name="episodeId" value={episode.id} />
          <label className="admin-field">
            <span>{copy.jobKind}</span>
            <select name="kind" defaultValue="compose_timeline">
              <option value="compose_timeline">{copy.kindTimeline}</option>
              <option value="compose_episode">{copy.kindCompose}</option>
              <option value="generate_still">{copy.kindStill}</option>
              <option value="generate_audio">{copy.kindAudio}</option>
            </select>
          </label>
          <label className="admin-field">
            <span>{copy.idempotencyKey}</span>
            <input name="idempotencyKey" required minLength={8} />
          </label>
          <p>{copy.mockOnly}</p>
          <button className="admin-btn" type="submit">{copy.createJob}</button>
        </form>
        <form action={createJobAction} className="admin-animation-stack">
          <input type="hidden" name="episodeId" value={episode.id} />
          <input type="hidden" name="kind" value="compose_episode" />
          <input type="hidden" name="paid" value="1" />
          <label className="admin-field">
            <span>{copy.idempotencyKey}</span>
            <input name="idempotencyKey" required minLength={8} />
          </label>
          <button className="admin-btn secondary" type="submit">{copy.requestPaid}</button>
        </form>
      </section>

      <section className="admin-card admin-animation-stack">
        <h2>{copy.assets}</h2>
        <ul>
          {episode.assets.map((asset) => (
            <li key={asset.id}>
              <a href={`/api/admin/animation/assets/${asset.id}`}>{asset.kind}</a>
              {" · "}
              {asset.mimeType}
              {" · "}
              {asset.id}
              {" · "}
              {asset.approved ? copy.approved : copy.notApproved}
              {canApprove && !asset.approved ? (
                <form action={approveAssetAction} className="admin-animation-inline">
                  <input type="hidden" name="episodeId" value={episode.id} />
                  <input type="hidden" name="seriesId" value={episode.season.seriesId} />
                  <input type="hidden" name="assetId" value={asset.id} />
                  <button className="admin-btn secondary" type="submit">{copy.approveAsset}</button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
        <form action={uploadAssetAction} className="admin-animation-stack">
          <input type="hidden" name="seriesId" value={episode.season.seriesId} />
          <input type="hidden" name="episodeId" value={episode.id} />
          <label className="admin-field">
            <span>{copy.assetKind}</span>
            <select name="kind" defaultValue="frame">
              <option value="frame">frame</option>
              <option value="audio">audio</option>
              <option value="reference">reference</option>
            </select>
          </label>
          <label className="admin-field">
            <span>{copy.uploadAsset}</span>
            <input name="file" type="file" required />
          </label>
          <button className="admin-btn" type="submit">{copy.uploadAsset}</button>
        </form>
      </section>

      {canApprove ? (
        <section className="admin-card">
          <form action={requestPublishAction}>
            <input type="hidden" name="episodeId" value={episode.id} />
            <input type="hidden" name="target" value="youtube" />
            <button className="admin-btn secondary" type="submit">{copy.publishingBlocked}</button>
          </form>
        </section>
      ) : null}
    </AdminShell>
  );
}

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
import { StudioCmsNav } from "../../studio-cms-nav";
import {
  markEpisodeReadyAction,
  publishEpisodeAction,
  unpublishEpisodeAction,
} from "../../publish-actions";
import {
  approveAssetAction,
  approveScriptAction,
  approveTimelineAction,
  createJobAction,
  createPilotOutlineAction,
  saveScriptAction,
  saveTimelineAction,
  uploadAssetAction,
} from "../../actions";

export default async function AnimationEpisodePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; ok?: string }>;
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
  const series = episode.season.series;
  const title = localizedTitle(locale, episode);
  const seriesTitle = localizedTitle(locale, series);
  const code = `S${String(episode.season.number).padStart(2, "0")}E${String(episode.number).padStart(2, "0")}`;
  const masterId = episode.masterVideoAssetId || "";
  const publishStatus = episode.publishStatus || "draft";
  const activeVersion = episode.versions.find((row) => row.isActiveMaster) || episode.versions[0];

  return (
    <AdminShell title={`${code} · ${title}`} section="animation">
      <StudioCmsNav copy={copy} active="series" seriesId={series.id} />
      <p className="studio-breadcrumb">
        <Link href="/admin/animation">{copy.studioHome}</Link>
        {" / "}
        <Link href={`/admin/animation/series/${series.id}`}>{seriesTitle}</Link>
        {" / "}
        {code}
      </p>
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}

      <section className="studio-episode-cms-hero admin-card admin-animation-stack">
        <p className="studio-series-label">{seriesTitle}</p>
        <h1>{code} — {title}</h1>
        <p>
          {copy.editorialStatus}: <strong>{episode.status}</strong>
          {" · "}
          {copy.publishStatusLabel}: <strong>{publishStatus}</strong>
          {activeVersion ? (
            <>
              {" · "}
              {activeVersion.label || `V${activeVersion.versionNumber}`}
              {" · "}
              {activeVersion.approvalStatus}
              {activeVersion.durationMs > 0 ? ` · ${(activeVersion.durationMs / 1000).toFixed(1)}s` : ""}
            </>
          ) : null}
          {" · "}
          {episode.primaryLocale || "vi"}
        </p>
        {masterId ? (
          <video
            className="studio-episode-player"
            controls
            playsInline
            poster={episode.posterAssetId ? `/api/admin/animation/assets/${episode.posterAssetId}` : undefined}
            src={`/api/admin/animation/assets/${masterId}`}
          />
        ) : (
          <p>{copy.masterMissing}</p>
        )}
        <div className="admin-animation-actions">
          {masterId ? (
            <a className="admin-btn" href={`/api/admin/animation/assets/${masterId}`} download>
              {copy.downloadMaster}
            </a>
          ) : null}
          {activeVersion?.soundtrackAssetId ? (
            <a className="admin-btn secondary" href={`/api/admin/animation/assets/${activeVersion.soundtrackAssetId}`} download>
              {copy.downloadSoundtrack}
            </a>
          ) : null}
          {activeVersion?.thumbnailAssetId ? (
            <a className="admin-btn secondary" href={`/api/admin/animation/assets/${activeVersion.thumbnailAssetId}`} download>
              {copy.downloadThumbnail}
            </a>
          ) : null}
          <Link className="admin-btn secondary" href={`/admin/animation/series/${series.id}/production-import`}>
            {copy.productionImport}
          </Link>
          {publishStatus === "published" ? (
            <Link className="admin-btn secondary" href={`/${locale}/series/${series.slug}/${episode.season.number}/${episode.number}`}>
              {copy.publicPreview}
            </Link>
          ) : null}
        </div>
        {canApprove && masterId ? (
          <div className="admin-animation-actions">
            {publishStatus === "draft" ? (
              <form action={markEpisodeReadyAction}>
                <input type="hidden" name="episodeId" value={episode.id} />
                <input type="hidden" name="seriesId" value={series.id} />
                <button className="admin-btn secondary" type="submit">{copy.markReady}</button>
              </form>
            ) : null}
            {publishStatus === "ready" || publishStatus === "draft" ? (
              <form action={publishEpisodeAction}>
                <input type="hidden" name="episodeId" value={episode.id} />
                <input type="hidden" name="seriesId" value={series.id} />
                <button className="admin-btn" type="submit">{copy.publishToSite}</button>
              </form>
            ) : null}
            {publishStatus === "published" ? (
              <form action={unpublishEpisodeAction}>
                <input type="hidden" name="episodeId" value={episode.id} />
                <button className="admin-btn secondary" type="submit">{copy.archiveEpisode}</button>
              </form>
            ) : null}
          </div>
        ) : null}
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
              {asset.approved ? copy.approved : copy.notApproved}
              {canApprove && !asset.approved ? (
                <form action={approveAssetAction} className="admin-animation-inline">
                  <input type="hidden" name="episodeId" value={episode.id} />
                  <input type="hidden" name="seriesId" value={series.id} />
                  <input type="hidden" name="assetId" value={asset.id} />
                  <button className="admin-btn secondary" type="submit">{copy.approveAsset}</button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
        <form action={uploadAssetAction} className="admin-animation-stack">
          <input type="hidden" name="seriesId" value={series.id} />
          <input type="hidden" name="episodeId" value={episode.id} />
          <label className="admin-field">
            <span>{copy.assetKind}</span>
            <select name="kind" defaultValue="frame">
              <option value="frame">frame</option>
              <option value="audio">audio</option>
              <option value="reference">reference</option>
              <option value="render">render</option>
            </select>
          </label>
          <label className="admin-field">
            <span>{copy.uploadAsset}</span>
            <input name="file" type="file" required />
          </label>
          <button className="admin-btn" type="submit">{copy.uploadAsset}</button>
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

      <details className="studio-advanced">
        <summary>{copy.advancedProductionTools}</summary>
        <p>{copy.advancedDeveloperHint}</p>
        <p>
          <Link href={`/admin/animation/episodes/${episode.id}/script`}>{copy.scriptWorkspace}</Link>
          {" · "}
          <Link href={`/admin/animation/episodes/${episode.id}/storyboard`}>{copy.storyboard}</Link>
          {" · "}
          <Link href={`/admin/animation/episodes/${episode.id}/production`}>{copy.episodeProduction}</Link>
          {" · "}
          <Link href={`/admin/animation/episodes/${episode.id}/produce`}>{copy.continueCreating}</Link>
          {" · "}
          <Link href="/admin/animation/advanced">{copy.navAdvanced}</Link>
        </p>

        <section className="admin-card admin-animation-stack">
          <h2>{copy.timelineTitle}</h2>
          {missing.length ? (
            <ul className="admin-animation-list">
              {missing.map((item) => <li key={item}>{item}</li>)}
            </ul>
          ) : (
            <p>{copy.timelineReady}</p>
          )}
          {series.slug === "ivory" && episode.number === 1 ? (
            <form action={createPilotOutlineAction}>
              <input type="hidden" name="episodeId" value={episode.id} />
              <button className="admin-btn secondary" type="submit">{copy.createPilotOutline}</button>
            </form>
          ) : null}
          {timelines.map((timeline) => (
            <article key={timeline.id} className="admin-animation-script">
              <p>
                {copy.timelineRevision} {timeline.revision} · {timeline.status}
                {" · "}
                {timeline.durationMs} ms
              </p>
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
              </select>
            </label>
            <label className="admin-field">
              <span>{copy.idempotencyKey}</span>
              <input name="idempotencyKey" required minLength={8} />
            </label>
            <p>{copy.mockOnly}</p>
            <button className="admin-btn" type="submit">{copy.createJob}</button>
          </form>
        </section>
      </details>
    </AdminShell>
  );
}

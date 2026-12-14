import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canApproveAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getEpisode } from "@/features/animation-studio/catalog";
import { localizedTitle } from "@/features/animation-studio/locale-text";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import {
  approveScriptAction,
  createJobAction,
  requestPublishAction,
  saveScriptAction,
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

  return (
    <AdminShell title={localizedTitle(locale, episode)} section="animation">
      <p>
        <Link href={`/admin/animation/series/${episode.season.seriesId}`}>{copy.back}</Link>
      </p>
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}
      <p>{episode.status} · {episode.durationTargetSec}s · {copy.currentVersion} {episode.currentScriptVersion}</p>
      <p>{copy.outputSpec}</p>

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
            <select name="kind" defaultValue="compose_episode">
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
            </li>
          ))}
        </ul>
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

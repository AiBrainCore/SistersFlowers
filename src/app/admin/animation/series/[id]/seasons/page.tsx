import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canApproveAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getSeries } from "@/features/animation-studio/catalog";
import { listCreativeRevisions, parseFutureIdeas, parseSeasonPlan } from "@/features/animation-studio/creative";
import { localizedTitle } from "@/features/animation-studio/locale-text";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { isCityScope } from "@/lib/staff-roles";
import { saveFutureIdeasAction, saveSeasonPlanAction } from "../../../creative-actions";
import { CreativeHistory } from "../../../creative-history";
import { StudioNav } from "../../../studio-nav";

export default async function SeasonPlannerPage({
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
  const series = await getSeries(id);
  if (!series) notFound();
  const { locale, t } = await getAdminT();
  const copy = t.animation;
  const query = await searchParams;
  const path = `/admin/animation/series/${series.id}/seasons`;
  const ideas = await listCreativeRevisions(series.id, "future_ideas", series.id);
  const ideaPayload = ideas[0] ? parseFutureIdeas(JSON.parse(ideas[0].payload)) : { ideas: [] };

  return (
    <AdminShell title={copy.seasonPlanner} section="animation">
      <StudioNav seriesId={series.id} copy={copy} />
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}
      <p>{copy.creativeHint}</p>
      {series.seasons.map((season) => (
        <SeasonPlanForm
          key={season.id}
          seriesId={series.id}
          season={season}
          localeTitle={localizedTitle(locale, season) || `${copy.seasonNumber} ${season.number}`}
          copy={copy}
          canApprove={canApproveAnimationStudio(staff.role)}
          returnTo={path}
        />
      ))}
      <form action={saveFutureIdeasAction} className="admin-card admin-animation-stack">
        <h2>{copy.futureIdeas}</h2>
        <input type="hidden" name="seriesId" value={series.id} />
        {Array.from({ length: 8 }, (_, index) => (
          <div className="admin-animation-grid" key={index}>
            <label className="admin-field">
              <span>{copy.seasonNumber}</span>
              <input name={`ideaSeason${index}`} type="number" min={1} defaultValue={ideaPayload.ideas[index]?.seasonNumber || ""} />
            </label>
            <label className="admin-field">
              <span>{copy.futureDirection}</span>
              <input name={`ideaDirection${index}`} defaultValue={ideaPayload.ideas[index]?.direction || ""} />
            </label>
          </div>
        ))}
        <button className="admin-btn" type="submit">{copy.saveDraft}</button>
      </form>
      <CreativeHistory revisions={ideas} returnTo={path} canApprove={canApproveAnimationStudio(staff.role)} copy={copy} />
    </AdminShell>
  );
}

async function SeasonPlanForm({
  seriesId,
  season,
  localeTitle,
  copy,
  canApprove,
  returnTo,
}: {
  seriesId: string;
  season: { id: string; number: number; episodes: Array<{ number: number }> };
  localeTitle: string;
  copy: {
    storyDirection: string;
    arcStatus: string;
    plannedArc: string;
    canonApproved: string;
    characterTransformations: string;
    seasonTimeline: string;
    unresolvedQuestions: string;
    futureIdeas: string;
    notes: string;
    episodeSummary: string;
    saveDraft: string;
    versionHistory: string;
    version: string;
    approved: string;
    canonDraft: string;
    revertRevision: string;
    approveRevision: string;
    compareVersions: string;
    revisionStatusDraft: string;
    revisionStatusSuperseded: string;
    revisionSourceEdit: string;
    revisionSourceImport: string;
    revisionSourceRevert: string;
    revisionSourceWorkingDraft: string;
    workingDraftSummary: string;
  };
  canApprove: boolean;
  returnTo: string;
}) {
  const revisions = await listCreativeRevisions(seriesId, "season_plan", season.id);
  const plan = revisions[0]
    ? parseSeasonPlan(JSON.parse(revisions[0].payload))
    : parseSeasonPlan({});
  return (
    <section className="admin-card admin-animation-stack">
      <h2>{localeTitle}</h2>
      <form action={saveSeasonPlanAction} className="admin-animation-stack">
        <input type="hidden" name="seriesId" value={seriesId} />
        <input type="hidden" name="seasonId" value={season.id} />
        <label className="admin-field">
          <span>{copy.arcStatus}</span>
          <select name="arcStatus" defaultValue={plan.arcStatus}>
            <option value="planned">{copy.plannedArc}</option>
            <option value="canonical">{copy.canonApproved}</option>
          </select>
        </label>
        <label className="admin-field">
          <span>{copy.storyDirection}</span>
          <textarea name="storyDirection" defaultValue={plan.storyDirection} />
        </label>
        <label className="admin-field">
          <span>{copy.characterTransformations}</span>
          <textarea name="characterTransformations" defaultValue={plan.characterTransformations} />
        </label>
        <label className="admin-field">
          <span>{copy.seasonTimeline}</span>
          <textarea name="timeline" defaultValue={plan.timeline} />
        </label>
        <label className="admin-field">
          <span>{copy.unresolvedQuestions}</span>
          <textarea name="unresolvedQuestions" defaultValue={plan.unresolvedQuestions} />
        </label>
        <label className="admin-field">
          <span>{copy.futureIdeas}</span>
          <textarea name="futureIdeas" defaultValue={plan.futureIdeas} />
        </label>
        <label className="admin-field">
          <span>{copy.notes}</span>
          <textarea name="notes" defaultValue={plan.notes} />
        </label>
        {season.episodes.map((episode) => (
          <label className="admin-field" key={episode.number}>
            <span>{copy.episodeSummary} {episode.number}</span>
            <input
              name={`episodeSummary:${episode.number}`}
              defaultValue={plan.episodeSummaries.find((row) => row.number === episode.number)?.summary || ""}
            />
          </label>
        ))}
        <button className="admin-btn" type="submit">{copy.saveDraft}</button>
      </form>
      <CreativeHistory revisions={revisions} returnTo={returnTo} canApprove={canApprove} copy={copy} />
    </section>
  );
}

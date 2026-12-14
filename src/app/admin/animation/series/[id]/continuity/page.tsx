import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canApproveAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getSeries } from "@/features/animation-studio/catalog";
import { listCreativeRevisions, parseContinuity, proposeContinuityReview } from "@/features/animation-studio/creative";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { isCityScope } from "@/lib/staff-roles";
import { saveContinuityAction } from "../../../creative-actions";
import { CreativeHistory } from "../../../creative-history";
import { StudioNav } from "../../../studio-nav";

const FINDING_KEYS = {
  unknown_character: "findingUnknownCharacter",
  missing_subtitle: "findingMissingSubtitle",
  cue_timing: "findingCueTiming",
  cookie_name_review: "findingCookieName",
  secret_revealed_early: "findingSecretEarly",
  location_rule: "findingLocationRule",
  appearance_review: "findingAppearance",
} as const;

export default async function ContinuityPage({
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
  const { t } = await getAdminT();
  const copy = t.animation;
  const query = await searchParams;
  const path = `/admin/animation/series/${series.id}/continuity`;
  const revisions = await listCreativeRevisions(series.id, "continuity", series.id);
  const facts = revisions[0] ? parseContinuity(JSON.parse(revisions[0].payload)).facts : [];
  const review = await proposeContinuityReview(series.id);

  return (
    <AdminShell title={copy.continuityEngine} section="animation">
      <StudioNav seriesId={series.id} copy={copy} />
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}
      <p>{copy.canonUnchanged}</p>
      <p>{copy.creativeAssistant}</p>
      <section className="admin-card admin-animation-stack">
        <h2>{copy.continuityFindings}</h2>
        {review.findings.length === 0 ? <p>{copy.noFindings}</p> : null}
        <ul className="admin-animation-list">
          {review.findings.map((finding, index) => {
            const key = FINDING_KEYS[finding.code as keyof typeof FINDING_KEYS];
            return (
              <li key={`${finding.code}-${index}`}>
                {key ? copy[key] : finding.code}
                {" · "}
                {copy.linkedSource}: {finding.scope} {finding.targetId}
                {" · "}
                {finding.detail}
              </li>
            );
          })}
        </ul>
      </section>
      <form action={saveContinuityAction} className="admin-card admin-animation-stack">
        <input type="hidden" name="seriesId" value={series.id} />
        {Array.from({ length: 8 }, (_, index) => {
          const fact = facts[index];
          return (
            <div className="admin-animation-grid" key={index}>
              <label className="admin-field">
                <span>{copy.factKind}</span>
                <input name={`factKind${index}`} defaultValue={fact?.kind || ""} />
              </label>
              <label className="admin-field">
                <span>{copy.factSubject}</span>
                <input name={`factSubject${index}`} defaultValue={fact?.subject || ""} />
              </label>
              <label className="admin-field">
                <span>{copy.factStatement}</span>
                <input name={`factStatement${index}`} defaultValue={fact?.statement || ""} />
              </label>
              <label className="admin-field">
                <span>{copy.linkedSource}</span>
                <input name={`factSource${index}`} defaultValue={fact?.sourceId || ""} />
              </label>
              <input type="hidden" name={`factScope${index}`} value={fact?.sourceScope || ""} />
              <label className="admin-field">
                <span>{copy.factStatus}</span>
                <select name={`factStatus${index}`} defaultValue={fact?.status || "open"}>
                  <option value="open">{copy.statusOpen}</option>
                  <option value="unrevealed">{copy.statusUnrevealed}</option>
                  <option value="resolved">{copy.statusResolved}</option>
                </select>
              </label>
            </div>
          );
        })}
        <button className="admin-btn" type="submit">{copy.saveDraft}</button>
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

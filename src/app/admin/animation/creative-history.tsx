import { canApproveAnimationStudio } from "@/features/animation-studio/authz";
import { compareCreativePayloads } from "@/features/animation-studio/creative";
import { approveCreativeAction, revertCreativeAction } from "./creative-actions";

type Revision = {
  id: string;
  version: number;
  status: string;
  canonState: string;
  payload: string;
  summary: string;
  source: string;
};

export function CreativeHistory({
  revisions,
  returnTo,
  canApprove,
  copy,
}: {
  revisions: Revision[];
  returnTo: string;
  canApprove: boolean;
  copy: {
    versionHistory: string;
    version: string;
    approved: string;
    canonDraft: string;
    canonApproved: string;
    revertRevision: string;
    approveRevision: string;
    compareVersions: string;
  };
}) {
  const current = revisions[0];
  const previous = revisions[1];
  const changed = current && previous ? compareCreativePayloads(previous.payload, current.payload) : [];
  return (
    <section className="admin-card admin-animation-stack">
      <h2>{copy.versionHistory}</h2>
      {current && previous ? (
        <p>
          {copy.compareVersions}: {changed.join(", ") || "—"}
        </p>
      ) : null}
      <ul className="admin-animation-list">
        {revisions.map((revision) => (
          <li key={revision.id}>
            {copy.version} {revision.version} · {revision.status === "approved" ? copy.approved : revision.status}
            {" · "}
            {revision.canonState === "canon" ? copy.canonApproved : copy.canonDraft}
            {" · "}
            {revision.source}
            {revision.summary ? ` · ${revision.summary}` : ""}
            <form action={revertCreativeAction} className="admin-animation-inline">
              <input type="hidden" name="revisionId" value={revision.id} />
              <input type="hidden" name="returnTo" value={returnTo} />
              <button className="admin-btn secondary" type="submit">{copy.revertRevision}</button>
            </form>
            {canApprove && revision.status !== "approved" && revision.status !== "superseded" ? (
              <form action={approveCreativeAction} className="admin-animation-inline">
                <input type="hidden" name="revisionId" value={revision.id} />
                <input type="hidden" name="returnTo" value={returnTo} />
                <button className="admin-btn secondary" type="submit">{copy.approveRevision}</button>
              </form>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function canApproveCreative(role: Parameters<typeof canApproveAnimationStudio>[0]) {
  return canApproveAnimationStudio(role);
}

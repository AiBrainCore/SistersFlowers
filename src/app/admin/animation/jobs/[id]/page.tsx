import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canApproveAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getJob } from "@/features/animation-studio/jobs";
import { formatUsdMicros } from "@/features/animation-studio/money";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { cancelJobAction, decidePaidAction, reconcileJobAction } from "../../actions";

export default async function AnimationJobPage({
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
  const job = await getJob(id);
  if (!job) notFound();
  const { t } = await getAdminT();
  const copy = t.animation;
  const query = await searchParams;
  const canApprove = canApproveAnimationStudio(staff.role);

  return (
    <AdminShell title={copy.jobs} section="animation">
      <p><Link href="/admin/animation/jobs">{copy.back}</Link></p>
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}
      <section className="admin-card admin-animation-stack">
        <p>{job.kind} · {job.status}</p>
        <p>{copy.cost}: {formatUsdMicros(job.estimatedCostMicros)}</p>
        <p>{copy.reserved}: {formatUsdMicros(job.reservedCostMicros)}</p>
        <p>{copy.mockOnly}</p>
        {job.errorCode ? <p>{job.errorCode}</p> : null}
        {job.outputAssetId ? (
          <p>
            <a href={`/api/admin/animation/assets/${job.outputAssetId}`}>{copy.download}</a>
          </p>
        ) : null}
        {job.status === "ambiguous" ? (
          <form action={reconcileJobAction}>
            <input type="hidden" name="jobId" value={job.id} />
            <button className="admin-btn" type="submit">{copy.reconcile}</button>
          </form>
        ) : null}
        {canApprove && job.status === "awaiting_approval" ? (
          <div className="admin-animation-actions">
            <form action={decidePaidAction}>
              <input type="hidden" name="jobId" value={job.id} />
              <input type="hidden" name="approve" value="1" />
              <button className="admin-btn" type="submit">{copy.approvePaid}</button>
            </form>
            <form action={decidePaidAction}>
              <input type="hidden" name="jobId" value={job.id} />
              <input type="hidden" name="approve" value="0" />
              <button className="admin-btn secondary" type="submit">{copy.rejectPaid}</button>
            </form>
          </div>
        ) : null}
        {job.status === "approved_pending_activation" ? <p>{copy.pendingActivation}</p> : null}
        {![
          "succeeded",
          "failed",
          "cancelled",
          "rejected",
        ].includes(job.status) ? (
          <form action={cancelJobAction}>
            <input type="hidden" name="jobId" value={job.id} />
            <button className="admin-btn secondary" type="submit">{copy.cancel}</button>
          </form>
        ) : null}
        <ol>
          {job.events.map((event) => (
            <li key={event.id}>
              {event.fromStatus} → {event.toStatus} · {event.reason}
            </li>
          ))}
        </ol>
      </section>
    </AdminShell>
  );
}

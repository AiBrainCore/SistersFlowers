import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canUseAnimationStudio } from "@/features/animation-studio/authz";
import { listJobs } from "@/features/animation-studio/jobs";
import { formatUsdMicros } from "@/features/animation-studio/money";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { processQueueAction } from "../actions";

export default async function AnimationJobsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role)) redirect("/admin?denied=1");
  if (!(await isAnimationStudioEnabled())) redirect("/admin/animation");
  const { t } = await getAdminT();
  const copy = t.animation;
  const jobs = await listJobs();
  const query = await searchParams;

  return (
    <AdminShell title={copy.jobs} section="animation">
      <p><Link href="/admin/animation">{copy.back}</Link></p>
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}
      <form action={processQueueAction}>
        <button className="admin-btn" type="submit">{copy.processQueue}</button>
      </form>
      {jobs.length === 0 ? <p className="admin-card">{copy.emptyJobs}</p> : null}
      <div className="admin-card" style={{ padding: 0, overflowX: "auto" }}>
        <table className="admin-table">
          <thead>
            <tr>
              <th>{copy.jobKind}</th>
              <th>{copy.status}</th>
              <th>{copy.cost}</th>
              <th>{copy.reserved}</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((job) => (
              <tr key={job.id}>
                <td>
                  <Link href={`/admin/animation/jobs/${job.id}`}>{job.kind}</Link>
                </td>
                <td>{job.status}</td>
                <td>{formatUsdMicros(job.estimatedCostMicros)}</td>
                <td>{formatUsdMicros(job.reservedCostMicros)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}

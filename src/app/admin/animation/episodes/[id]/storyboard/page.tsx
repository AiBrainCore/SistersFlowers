import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canApproveAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getEpisode } from "@/features/animation-studio/catalog";
import { listCreativeRevisions, parseStoryboard } from "@/features/animation-studio/creative";
import { localizedTitle } from "@/features/animation-studio/locale-text";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { isCityScope } from "@/lib/staff-roles";
import { saveStoryboardAction } from "../../../creative-actions";
import { CreativeHistory } from "../../../creative-history";
import { StoryboardEditor } from "../../../script-workspace";

export default async function EpisodeStoryboardPage({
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
  const revisions = await listCreativeRevisions(seriesId, "storyboard", episode.id);
  const frames = revisions[0] ? parseStoryboard(JSON.parse(revisions[0].payload)).frames : [];
  const path = `/admin/animation/episodes/${episode.id}/storyboard`;

  return (
    <AdminShell title={copy.storyboard} section="animation">
      <p>
        <Link href={`/admin/animation/episodes/${episode.id}`}>{copy.back}</Link>
        {" · "}
        <Link href={`/admin/animation/episodes/${episode.id}/script`}>{copy.scriptWorkspace}</Link>
      </p>
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}
      <p>{localizedTitle(locale, episode)}</p>
      <p>{copy.privateAsset}</p>
      <section className="admin-card">
        <StoryboardEditor
          action={saveStoryboardAction}
          seriesId={seriesId}
          episodeId={episode.id}
          initial={frames}
          labels={{
            sceneTitle: copy.sceneTitle,
            camera: copy.camera,
            cameraWide: copy.cameraWide,
            cameraMedium: copy.cameraMedium,
            cameraClose: copy.cameraClose,
            cameraInsert: copy.cameraInsert,
            durationMs: copy.durationMs,
            visualPrompt: copy.visualPrompt,
            referenceAsset: copy.referenceAsset,
            storyboardFrame: copy.storyboardFrame,
            notes: copy.notes,
            addShot: copy.addShot,
            saveDraft: copy.saveDraft,
          }}
        />
      </section>
      <CreativeHistory
        revisions={revisions}
        returnTo={path}
        canApprove={canApproveAnimationStudio(staff.role)}
        copy={copy}
      />
    </AdminShell>
  );
}

import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getSeries } from "@/features/animation-studio/catalog";
import { emptyBible, listCreativeRevisions, parseBible } from "@/features/animation-studio/creative";
import { localizedName } from "@/features/animation-studio/locale-text";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { isCityScope } from "@/lib/staff-roles";
import { prisma } from "@/lib/db";
import { StudioNav } from "../../../studio-nav";

export default async function CharacterBiblePage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role) || !isCityScope(staff.cityScope)) redirect("/admin?denied=1");
  if (!(await isAnimationStudioEnabled())) redirect("/admin/animation");
  const { id } = await params;
  const series = await getSeries(id);
  if (!series) notFound();
  const { locale, t } = await getAdminT();
  const copy = t.animation;
  const revisions = await listCreativeRevisions(series.id, "bible", series.id);
  const bible = revisions[0] ? parseBible(JSON.parse(revisions[0].payload)) : emptyBible();
  const assets = await prisma.animAsset.findMany({
    where: { seriesId: series.id, characterId: { not: null } },
    orderBy: { createdAt: "desc" },
    take: 80,
  });

  return (
    <AdminShell title={copy.characterBible} section="animation">
      <StudioNav seriesId={series.id} copy={copy} />
      <p>{copy.cookieOliverNote}</p>
      {series.characters.map((character) => {
        const notes = bible.characters.find((row) => row.key === character.key);
        const linked = assets.filter((asset) => asset.characterId === character.id);
        return (
          <section className="admin-card admin-animation-stack" key={character.id}>
            <h2>{character.key}: {localizedName(locale, character)}</h2>
            <p>{character.roleNote}</p>
            <p>{copy.characterGender}: {notes?.gender || "—"}</p>
            <p>{copy.realLifeInspiration}: {notes?.inspiration || "—"}</p>
            <p>{copy.biography}: {notes?.bio || "—"}</p>
            <p>{copy.appearance}: {notes?.appearance || character.consistencyNotes || "—"}</p>
            <p>{copy.voiceNotes}: {notes?.voice || "—"}</p>
            <ul className="admin-animation-list">
              {bible.relationships
                .filter((relationship) => relationship.fromKey === character.key || relationship.toKey === character.key)
                .map((relationship, index) => (
                  <li key={`${relationship.fromKey}-${relationship.toKey}-${index}`}>
                    {relationship.fromKey} → {relationship.toKey} · {relationship.kind} · {relationship.notes}
                  </li>
                ))}
            </ul>
            <ul className="admin-animation-list">
              {linked.map((asset) => (
                <li key={asset.id}>
                  <a href={`/api/admin/animation/assets/${asset.id}`}>{asset.kind}</a>
                  {" · "}
                  {asset.approved ? copy.approved : copy.notApproved}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </AdminShell>
  );
}

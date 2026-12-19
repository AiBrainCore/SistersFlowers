import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canApproveAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getSeries } from "@/features/animation-studio/catalog";
import { emptyBible, listCreativeRevisions, parseBible } from "@/features/animation-studio/creative";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { isCityScope } from "@/lib/staff-roles";
import { saveBibleAction } from "../../../creative-actions";
import { CreativeHistory } from "../../../creative-history";
import { StudioNav } from "../../../studio-nav";

export default async function SeriesBiblePage({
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
  const revisions = await listCreativeRevisions(series.id, "bible", series.id);
  const bible = revisions[0] ? parseBible(JSON.parse(revisions[0].payload)) : emptyBible();
  const path = `/admin/animation/series/${series.id}/bible`;

  return (
    <AdminShell title={copy.seriesBible} section="animation">
      <StudioNav seriesId={series.id} copy={copy} />
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}
      <p>{copy.creativeHint}</p>
      <form action={saveBibleAction} className="admin-card admin-animation-stack">
        <input type="hidden" name="seriesId" value={series.id} />
        {([
          ["premise", copy.premise, bible.premise],
          ["subtitle", copy.subtitle, bible.subtitle],
          ["tone", copy.tone, bible.tone],
          ["universeRules", copy.universeRules, bible.universeRules],
          ["canonNotes", copy.canonNotes, bible.canonNotes],
          ["locations", copy.locations, bible.locations],
          ["mysteries", copy.mysteries, bible.mysteries],
          ["restrictions", copy.restrictions, bible.restrictions],
          ["references", copy.references, bible.references],
        ] as const).map(([name, label, value]) => (
          <label className="admin-field" key={name}>
            <span>{label}</span>
            <textarea name={name} defaultValue={value} />
          </label>
        ))}
        <h2>{copy.characterBible}</h2>
        {series.characters.map((character) => {
          const notes = bible.characters.find((row) => row.key === character.key);
          return (
            <fieldset key={character.id} className="admin-animation-stack">
              <legend>{character.key}</legend>
              <label className="admin-field">
                <span>{copy.characterGender}</span>
                <input name={`gender:${character.key}`} defaultValue={notes?.gender || ""} />
              </label>
              <label className="admin-field">
                <span>{copy.realLifeInspiration}</span>
                <input name={`inspiration:${character.key}`} defaultValue={notes?.inspiration || ""} autoComplete="off" />
              </label>
              <p>{copy.privateCreativeNote}</p>
              <label className="admin-field">
                <span>{copy.biography}</span>
                <textarea name={`bio:${character.key}`} defaultValue={notes?.bio || ""} />
              </label>
              <label className="admin-field">
                <span>{copy.appearance}</span>
                <textarea name={`appearance:${character.key}`} defaultValue={notes?.appearance || ""} />
              </label>
              <label className="admin-field">
                <span>{copy.voiceNotes}</span>
                <textarea name={`voice:${character.key}`} defaultValue={notes?.voice || ""} />
              </label>
              <label className="admin-field">
                <span>{copy.notes}</span>
                <textarea name={`characterNotes:${character.key}`} defaultValue={notes?.notes || ""} />
              </label>
            </fieldset>
          );
        })}
        <h2>{copy.relationships}</h2>
        {Array.from({ length: 8 }, (_, index) => {
          const relationship = bible.relationships[index];
          return (
            <div className="admin-animation-grid" key={index}>
              <label className="admin-field">
                <span>{copy.relationshipFrom}</span>
                <input name={`relationshipFrom${index}`} defaultValue={relationship?.fromKey || ""} />
              </label>
              <label className="admin-field">
                <span>{copy.relationshipTo}</span>
                <input name={`relationshipTo${index}`} defaultValue={relationship?.toKey || ""} />
              </label>
              <label className="admin-field">
                <span>{copy.relationshipKind}</span>
                <input name={`relationshipKind${index}`} defaultValue={relationship?.kind || ""} />
              </label>
              <label className="admin-field">
                <span>{copy.notes}</span>
                <input name={`relationshipNotes${index}`} defaultValue={relationship?.notes || ""} />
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

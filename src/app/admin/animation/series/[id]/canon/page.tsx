import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canApproveAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getSeries } from "@/features/animation-studio/catalog";
import { firstShotGenerationPlan, listCharacterApproval, VISUAL_CANON_FILE } from "@/features/animation-studio/character-canon";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { isCityScope } from "@/lib/staff-roles";
import { seriesVisibleToCity } from "@/features/animation-studio/series-access";
import { decideCanonReferenceAction, recordVisualCanonAction } from "../../../production-actions";
import { StudioNav } from "../../../studio-nav";

export default async function CharacterCanonPage({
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
  if (!seriesVisibleToCity(series.cityScope, staff.cityScope)) notFound();
  const { t } = await getAdminT();
  const copy = t.animation;
  const query = await searchParams;
  const approval = await listCharacterApproval(series.id, { cityScope: staff.cityScope });
  const owner = canApproveAnimationStudio(staff.role);
  const plan = firstShotGenerationPlan();

  return (
    <AdminShell title={copy.characterApproval} section="animation">
      <StudioNav seriesId={series.id} copy={copy} />
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}
      <p>{copy.characterApprovalHint}</p>
      <p>{copy.visualCanon}: {approval.canon ? approval.canon.versionLabel : copy.notApproved}</p>
      {approval.canon ? <p>{approval.canon.sourceFileName}</p> : null}
      {owner && !approval.canon ? (
        <form action={recordVisualCanonAction} className="admin-card admin-animation-stack">
          <input type="hidden" name="seriesId" value={series.id} />
          <input type="hidden" name="sourceFileName" value={VISUAL_CANON_FILE} />
          <label className="admin-field">
            <span>{copy.assets}</span>
            <select name="sourceAssetId" required>
              {approval.sourceCandidates.map((asset) => (
                <option key={asset.id} value={asset.id}>{asset.sha256.slice(0, 16)}</option>
              ))}
            </select>
          </label>
          <label className="admin-field">
            <span>{copy.recordVisualCanon}</span>
            <input name="confirm" required maxLength={40} />
          </label>
          <button className="admin-btn" type="submit">{copy.prepareCanonReferences}</button>
        </form>
      ) : null}
      <div className="admin-animation-cast">
        {approval.characters.map((character) => (
          <section key={character.key} className="admin-card admin-animation-stack">
            <h2>{character.key}</h2>
            <p>{character.traits.character}</p>
            <p>{character.traits.immutable}</p>
            <p>{copy.relativeScale}: {character.traits.relativeScale}</p>
            {character.references.length === 0 ? <p>{copy.unassignedCharacter}</p> : null}
            {character.references.map((reference) => (
              <article key={reference.id} className="admin-animation-stack">
                <a href={`/api/admin/animation/assets/${reference.assetId}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    className="admin-animation-frame"
                    src={`/api/admin/animation/assets/${reference.assetId}`}
                    alt={`${character.key} ${reference.view}`}
                  />
                </a>
                <p>
                  {reference.view} · {reference.origin} · {reference.status}
                  {reference.notes.includes("ninja") ? ` · ${copy.costumeNinja}` : ""}
                  {reference.notes.includes("daily") ? ` · ${copy.costumeDaily}` : ""}
                  {reference.origin === "original" ? ` · ${copy.historicalReference}` : ""}
                </p>
                {owner && reference.status === "candidate" && reference.characterKey ? (
                  <form action={decideCanonReferenceAction} className="admin-animation-inline">
                    <input type="hidden" name="seriesId" value={series.id} />
                    <input type="hidden" name="referenceId" value={reference.id} />
                    <button className="admin-btn" name="decision" value="approve" type="submit">{copy.approveReference}</button>
                    <button className="admin-btn secondary" name="decision" value="reject" type="submit">{copy.rejectReference}</button>
                  </form>
                ) : null}
              </article>
            ))}
          </section>
        ))}
      </div>
      {approval.canon?.scaleAssetId ? (
        <section className="admin-card admin-animation-stack">
          <h2>{copy.scaleComparison}</h2>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="admin-animation-frame" src={`/api/admin/animation/assets/${approval.canon.scaleAssetId}`} alt={copy.scaleComparison} />
        </section>
      ) : null}
      <section className="admin-card admin-animation-stack">
        <h2>{copy.firstShotPlan}</h2>
        <p>{copy.paidGenerationStillOff}</p>
        <p>{copy.firstShotPrompt}</p>
        <p>{plan.prompt}</p>
        <p>{copy.estimatedCost480}: {(plan.estimates[0]?.estimatedCostMicros || 0) / 1_000_000} USD</p>
        <p>{copy.estimatedCost720}: {(plan.estimates[1]?.estimatedCostMicros || 0) / 1_000_000} USD</p>
      </section>
    </AdminShell>
  );
}

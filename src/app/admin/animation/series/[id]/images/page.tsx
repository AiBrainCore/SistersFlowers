import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canApproveAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getSeries } from "@/features/animation-studio/catalog";
import { listPrivateImageReview } from "@/features/animation-studio/private-image-import";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { isCityScope } from "@/lib/staff-roles";
import { seriesVisibleToCity } from "@/features/animation-studio/series-access";
import {
  assignImportedImageAction,
  decideImportedImageAction,
  importPrivateImagesAction,
} from "../../../production-actions";
import { StudioNav } from "../../../studio-nav";

export default async function CharacterImagesPage({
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
  const imports = await listPrivateImageReview(series.id, { cityScope: staff.cityScope });
  const owner = canApproveAnimationStudio(staff.role);

  return (
    <AdminShell title={copy.imageImport} section="animation">
      <StudioNav seriesId={series.id} copy={copy} />
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}
      <p>{copy.imageImportHint}</p>
      {owner ? (
        <form action={importPrivateImagesAction} className="admin-card admin-animation-stack">
          <input type="hidden" name="seriesId" value={series.id} />
          <label className="admin-field">
            <span>{copy.importDirectory}</span>
            <input name="directory" maxLength={400} />
          </label>
          <label className="admin-field">
            <span>{copy.importFiles}</span>
            <input name="images" type="file" accept="image/png" multiple />
          </label>
          <label className="admin-field">
            <span>{copy.imageImportConfirm}</span>
            <input name="confirm" required maxLength={40} />
          </label>
          <button className="admin-btn" type="submit">{copy.importPrivateImages}</button>
        </form>
      ) : null}
      {imports.map((row) => (
        <section key={row.id} className="admin-card admin-animation-stack">
          <h2>{copy.imageReview}</h2>
          <p>{copy.packageHash}: {row.packageHash.slice(0, 16)}</p>
          <div className="admin-animation-compare">
            {row.items.map((item) => (
              <article key={item.id} className="admin-animation-stack">
                <a href={`/api/admin/animation/assets/${item.assetId}`}>
                  {/* Private staff assets are served by the authenticated asset route. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    className="admin-animation-frame"
                    src={`/api/admin/animation/assets/${item.assetId}`}
                    alt={`${item.characterKey || copy.unassignedCharacter} ${item.origin}`}
                  />
                </a>
                <p>
                  {item.characterKey || copy.unassignedCharacter} · {item.origin} · {item.view} · {item.status}
                </p>
                <p>{item.sha256.slice(0, 16)}</p>
                {owner && item.status === "candidate" ? (
                  <form action={assignImportedImageAction} className="admin-animation-stack">
                    <input type="hidden" name="seriesId" value={series.id} />
                    <input type="hidden" name="itemId" value={item.id} />
                    <label className="admin-field">
                      <span>{copy.assignCharacter}</span>
                      <select name="characterKey" defaultValue={item.characterKey || series.characters[0]?.key}>
                        {series.characters.map((character) => (
                          <option key={character.id} value={character.key}>{character.key}</option>
                        ))}
                      </select>
                    </label>
                    <button className="admin-btn secondary" type="submit">{copy.assignCharacter}</button>
                  </form>
                ) : null}
                {owner && item.status === "candidate" && item.characterKey ? (
                  <form action={decideImportedImageAction} className="admin-animation-inline">
                    <input type="hidden" name="seriesId" value={series.id} />
                    <input type="hidden" name="referenceId" value={item.referenceId} />
                    <button className="admin-btn" name="decision" value="approve" type="submit">{copy.approveReference}</button>
                    <button className="admin-btn secondary" name="decision" value="reject" type="submit">{copy.rejectReference}</button>
                  </form>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ))}
    </AdminShell>
  );
}

import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canApproveAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getSeries } from "@/features/animation-studio/catalog";
import { listReferenceLibrary } from "@/features/animation-studio/continuity-library";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { isCityScope } from "@/lib/staff-roles";
import { seriesVisibleToCity } from "@/features/animation-studio/series-access";
import {
  approveAssetMediaAction,
  assignCastAction,
  decideReferenceAction,
  registerReferenceAction,
  reviewVisualAction,
} from "../../../production-actions";
import { StudioNav } from "../../../studio-nav";

export default async function ReferenceLibraryPage({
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
  const library = await listReferenceLibrary(series.id, { cityScope: staff.cityScope });
  const episodes = series.seasons.flatMap((season) => season.episodes);
  const owner = canApproveAnimationStudio(staff.role);

  return (
    <AdminShell title={copy.referenceLibrary} section="animation">
      <StudioNav seriesId={series.id} copy={copy} />
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}
      <p>{copy.referenceHint}</p>
      <form action={registerReferenceAction} className="admin-card admin-animation-stack">
        <input type="hidden" name="seriesId" value={series.id} />
        <label className="admin-field">
          <span>{copy.referenceAsset}</span>
          <select name="assetId" required>
            {series.assets.map((asset) => (
              <option key={asset.id} value={asset.id}>{asset.kind} · {asset.sha256.slice(0, 12)}</option>
            ))}
          </select>
        </label>
        <label className="admin-field">
          <span>{copy.speaker}</span>
          <select name="characterKey" defaultValue="">
            <option value="">{copy.multiCharacterBoard}</option>
            {series.characters.map((character) => (
              <option key={character.id} value={character.key}>{character.key}</option>
            ))}
          </select>
        </label>
        <label className="admin-field">
          <span>{copy.referenceOrigin}</span>
          <select name="origin" defaultValue="candidate">
            <option value="candidate">{copy.originCandidate}</option>
            <option value="original">{copy.originOriginal}</option>
          </select>
        </label>
        <label className="admin-field">
          <span>{copy.referenceView}</span>
          <select name="view" defaultValue="board">
            <option value="board">{copy.viewBoard}</option>
            <option value="hero">{copy.viewHero}</option>
            <option value="angle">{copy.viewAngle}</option>
            <option value="expression">{copy.viewExpression}</option>
            <option value="costume">{copy.viewCostume}</option>
            <option value="scale">{copy.viewScale}</option>
          </select>
        </label>
        <label className="admin-field">
          <span>{copy.relativeScale}</span>
          <input name="relativeScale" maxLength={80} />
        </label>
        <label className="admin-field">
          <span>{copy.notes}</span>
          <input name="notes" maxLength={500} />
        </label>
        <button className="admin-btn" type="submit">{copy.registerCandidate}</button>
      </form>
      {owner ? (
        <form action={approveAssetMediaAction} className="admin-card admin-animation-stack">
          <input type="hidden" name="seriesId" value={series.id} />
          <p>{copy.approveAssetMediaHint}</p>
          <label className="admin-field">
            <span>{copy.referenceAsset}</span>
            <select name="assetId" required>
              {series.assets.map((asset) => (
                <option key={asset.id} value={asset.id}>{asset.kind} · {asset.sha256.slice(0, 12)}</option>
              ))}
            </select>
          </label>
          <button className="admin-btn" type="submit">{copy.approveAssetMedia}</button>
        </form>
      ) : null}
      <section className="admin-card admin-animation-stack">
        <h2>{copy.referenceLibrary}</h2>
        <div className="admin-animation-compare">
          {library.references.map((reference) => (
            <article key={reference.id} className="admin-animation-stack">
              <a href={`/api/admin/animation/assets/${reference.assetId}`}>
                {/* Private staff assets are served by the authenticated asset route. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="admin-animation-frame"
                  src={`/api/admin/animation/assets/${reference.assetId}`}
                  alt={`${reference.characterKey || copy.multiCharacterBoard} ${reference.view}`}
                />
              </a>
              <p>
                {reference.characterKey || copy.multiCharacterBoard} · {reference.origin} · {reference.view} · {copy.version} {reference.version} · {reference.status}
              </p>
              {owner && reference.status === "candidate" ? (
                <form action={decideReferenceAction} className="admin-animation-inline">
                  <input type="hidden" name="seriesId" value={series.id} />
                  <input type="hidden" name="referenceId" value={reference.id} />
                  <button className="admin-btn" name="decision" value="approve" type="submit">{copy.approveReference}</button>
                  <button className="admin-btn secondary" name="decision" value="reject" type="submit">{copy.rejectReference}</button>
                </form>
              ) : null}
            </article>
          ))}
        </div>
      </section>
      <form action={assignCastAction} className="admin-card admin-animation-stack">
        <input type="hidden" name="seriesId" value={series.id} />
        <label className="admin-field">
          <span>{copy.episodeLabel}</span>
          <select name="episodeId" required>
            {episodes.map((episode) => (
              <option key={episode.id} value={episode.id}>{episode.number}. {episode.titleEn}</option>
            ))}
          </select>
        </label>
        <label className="admin-field">
          <span>{copy.shotKey}</span>
          <input name="shotKey" required maxLength={80} />
        </label>
        <label className="admin-field">
          <span>{copy.speaker}</span>
          <select name="characterKey">
            {series.characters.map((character) => (
              <option key={character.id} value={character.key}>{character.key}</option>
            ))}
          </select>
        </label>
        <label className="admin-field">
          <span>{copy.referenceId}</span>
          <input name="referenceId" maxLength={80} />
        </label>
        <label className="admin-field">
          <span>{copy.costume}</span>
          <input name="costume" maxLength={120} />
        </label>
        <label className="admin-field">
          <span>{copy.expression}</span>
          <input name="expression" maxLength={120} />
        </label>
        <label className="admin-field">
          <span>{copy.pose}</span>
          <input name="pose" maxLength={120} />
        </label>
        <button className="admin-btn" type="submit">{copy.assignCast}</button>
      </form>
      <form action={reviewVisualAction} className="admin-card admin-animation-stack">
        <input type="hidden" name="seriesId" value={series.id} />
        <p>{copy.sideBySideReview}</p>
        <label className="admin-field">
          <span>{copy.episodeLabel}</span>
          <select name="episodeId" required>
            {episodes.map((episode) => (
              <option key={episode.id} value={episode.id}>{episode.number}. {episode.titleEn}</option>
            ))}
          </select>
        </label>
        <label className="admin-field">
          <span>{copy.shotKey}</span>
          <input name="shotKey" required maxLength={80} />
        </label>
        <label className="admin-field">
          <span>{copy.generatedFrame}</span>
          <input name="generatedAssetId" maxLength={80} />
        </label>
        <label className="admin-field">
          <span>{copy.referenceId}</span>
          <input name="referenceId" maxLength={80} />
        </label>
        <label className="admin-field">
          <span>{copy.notes}</span>
          <input name="reason" maxLength={500} />
        </label>
        {owner ? (
          <div className="admin-animation-inline">
            <button className="admin-btn" name="decision" value="accept" type="submit">{copy.acceptVisual}</button>
            <button className="admin-btn secondary" name="decision" value="reject" type="submit">{copy.rejectVisual}</button>
          </div>
        ) : null}
      </form>
      <section className="admin-card admin-animation-stack">
        <h2>{copy.reviewHistory}</h2>
        <ul className="admin-animation-list">
          {library.reviews.map((review) => (
            <li key={review.id}>{review.shotKey} · {review.status} · {review.retryCount} · {review.reason}</li>
          ))}
        </ul>
      </section>
    </AdminShell>
  );
}

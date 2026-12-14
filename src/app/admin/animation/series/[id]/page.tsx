import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canApproveAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getSeries } from "@/features/animation-studio/catalog";
import { localizedName, localizedTitle } from "@/features/animation-studio/locale-text";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import {
  approveAssetAction,
  createCharacterAction,
  createEpisodeAction,
  createSeasonAction,
  reconcileIvoryCharacterAction,
  uploadAssetAction,
} from "../../actions";
import { previewIvoryReconciliation } from "@/features/animation-studio/ivory-reconcile";
import { canConfigureAnimationStudio } from "@/features/animation-studio/authz";
import { StudioNav } from "../../studio-nav";
import { LocaleSuggestFields } from "../../locale-suggest-fields";

export default async function AnimationSeriesPage({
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
  const series = await getSeries(id);
  if (!series) notFound();
  const { locale, t } = await getAdminT();
  const copy = t.animation;
  const query = await searchParams;
  const canApprove = canApproveAnimationStudio(staff.role);
  const canConfigure = canConfigureAnimationStudio(staff.role);
  const reconciliation = series.slug === "ivory" ? await previewIvoryReconciliation() : null;

  return (
    <AdminShell title={localizedTitle(locale, series)} section="animation">
      <StudioNav seriesId={series.id} copy={copy} />
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}
      <p>{series.slug} · {series.status}</p>
      {reconciliation && (reconciliation.oliverPresent || reconciliation.genericEpisodeTitles.length > 0) ? (
        <section className="admin-card admin-animation-stack">
          <h2>{copy.reconcileTitle}</h2>
          <p>{copy.reconcileHint}</p>
          {reconciliation.oliverPresent ? <p>{copy.reconcileCookie}</p> : null}
          {reconciliation.oliverPresent ? <p>{copy.reconcileAssets}: {reconciliation.linkedAssetCount}</p> : null}
          {reconciliation.genericEpisodeTitles.length > 0 ? <p>{copy.reconcileTitles}</p> : null}
          <p>{copy.reconcileTitlesNote}</p>
          {reconciliation.renameBlocked ? <p>{copy.reconcileConflict}</p> : null}
          {canConfigure && reconciliation.oliverPresent && !reconciliation.renameBlocked ? (
            <form action={reconcileIvoryCharacterAction} className="admin-animation-stack">
              <input type="hidden" name="seriesId" value={series.id} />
              <label className="admin-field">
                <span>{copy.reconcileConfirm}</span>
                <input name="confirmation" required autoComplete="off" />
              </label>
              <button className="admin-btn secondary" type="submit">{copy.reconcileApply}</button>
            </form>
          ) : null}
        </section>
      ) : null}

      <section className="admin-card admin-animation-stack">
        <h2>{copy.seasons}</h2>
        {series.seasons.map((season) => (
          <div key={season.id}>
            <h3>{localizedTitle(locale, season) || `${copy.seasonNumber} ${season.number}`}</h3>
            <ul>
              {season.episodes.map((episode) => (
                <li key={episode.id}>
                  <Link href={`/admin/animation/episodes/${episode.id}`}>
                    {episode.number}. {localizedTitle(locale, episode)}
                  </Link>
                </li>
              ))}
            </ul>
            <form action={createEpisodeAction} className="admin-animation-stack">
              <input type="hidden" name="seriesId" value={series.id} />
              <input type="hidden" name="seasonId" value={season.id} />
              <label className="admin-field">
                <span>{copy.episodeNumber}</span>
                <input name="number" type="number" min={1} required />
              </label>
              <label className="admin-field">
                <span>{copy.slug}</span>
                <input name="slug" required />
              </label>
              <label className="admin-field">
                <span>{copy.duration}</span>
                <input name="durationTargetSec" type="number" min={30} max={45} defaultValue={40} required />
              </label>
              <LocaleSuggestFields
                labels={{
                  sourceLanguage: copy.sourceLanguage,
                  suggestTranslations: copy.suggestTranslations,
                  translationReview: copy.translationReview,
                  translationNeedsReview: copy.translationNeedsReview,
                  confirmTranslations: copy.confirmTranslations,
                  paidTranslationOff: copy.paidTranslationOff,
                  allowPaidTranslation: copy.allowPaidTranslation,
                  titleLabel: copy.titleLabel,
                  synopsis: copy.synopsis,
                }}
              />
              <button className="admin-btn" type="submit">{copy.createEpisode}</button>
            </form>
          </div>
        ))}
        <form action={createSeasonAction} className="admin-animation-stack">
          <input type="hidden" name="seriesId" value={series.id} />
          <label className="admin-field">
            <span>{copy.seasonNumber}</span>
            <input name="number" type="number" min={1} required />
          </label>
          <LocaleSuggestFields
            labels={{
              sourceLanguage: copy.sourceLanguage,
              suggestTranslations: copy.suggestTranslations,
              translationReview: copy.translationReview,
              translationNeedsReview: copy.translationNeedsReview,
              confirmTranslations: copy.confirmTranslations,
              paidTranslationOff: copy.paidTranslationOff,
              allowPaidTranslation: copy.allowPaidTranslation,
              titleLabel: copy.titleLabel,
              synopsis: copy.synopsis,
            }}
          />
          <button className="admin-btn" type="submit">{copy.createSeason}</button>
        </form>
      </section>

      <section className="admin-card admin-animation-stack">
        <h2>{copy.characters}</h2>
        <ul>
          {series.characters.map((character) => (
            <li key={character.id}>
              {character.key}: {localizedName(locale, character)}
              {character.roleNote ? ` — ${character.roleNote}` : ""}
            </li>
          ))}
        </ul>
        <form action={createCharacterAction} className="admin-animation-stack">
          <input type="hidden" name="seriesId" value={series.id} />
          <label className="admin-field">
            <span>{copy.characterKey}</span>
            <input name="key" required />
          </label>
          {(["En", "Vi", "Ru", "Ko", "Zh"] as const).map((suffix) => (
            <label className="admin-field" key={suffix}>
              <span>{copy.nameLabel} {suffix.toUpperCase()}</span>
              <input name={`name${suffix}`} required />
            </label>
          ))}
          <label className="admin-field">
            <span>{copy.roleNote}</span>
            <input name="roleNote" />
          </label>
          <label className="admin-field">
            <span>{copy.consistency}</span>
            <textarea name="consistencyNotes" />
          </label>
          <button className="admin-btn" type="submit">{copy.createCharacter}</button>
        </form>
      </section>

      <section className="admin-card admin-animation-stack">
        <h2>{copy.assets}</h2>
        <p>{copy.privateAsset}</p>
        <ul>
          {series.assets.map((asset) => (
            <li key={asset.id}>
              <a href={`/api/admin/animation/assets/${asset.id}`}>{asset.kind}</a>
              {" · "}
              {asset.approved ? copy.approved : copy.notApproved}
              {canApprove && !asset.approved ? (
                <form action={approveAssetAction} className="admin-animation-inline">
                  <input type="hidden" name="seriesId" value={series.id} />
                  <input type="hidden" name="assetId" value={asset.id} />
                  <button className="admin-btn secondary" type="submit">{copy.approveAsset}</button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
        <form action={uploadAssetAction} className="admin-animation-stack">
          <input type="hidden" name="seriesId" value={series.id} />
          <label className="admin-field">
            <span>{copy.assetKind}</span>
            <input name="kind" defaultValue="reference" />
          </label>
          <label className="admin-field">
            <span>{copy.uploadAsset}</span>
            <input name="file" type="file" required />
          </label>
          <button className="admin-btn" type="submit">{copy.uploadAsset}</button>
        </form>
      </section>
    </AdminShell>
  );
}

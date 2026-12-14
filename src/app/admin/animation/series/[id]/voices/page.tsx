import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canApproveAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getSeries } from "@/features/animation-studio/catalog";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { listVoiceStudio, VOICE_EMOTIONS } from "@/features/animation-studio/voices";
import { isCityScope } from "@/lib/staff-roles";
import { seriesVisibleToCity } from "@/features/animation-studio/series-access";
import {
  approveProductionVoiceAction,
  approveVoiceAction,
  createVoiceTakeAction,
  ensureVoicesAction,
  lipSyncAction,
  saveVoiceAction,
} from "../../../production-actions";
import { StudioNav } from "../../../studio-nav";

export default async function VoiceStudioPage({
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
  const studio = await listVoiceStudio(series.id, { cityScope: staff.cityScope });
  const episodes = series.seasons.flatMap((season) => season.episodes);
  const owner = canApproveAnimationStudio(staff.role);

  return (
    <AdminShell title={copy.voiceStudio} section="animation">
      <StudioNav seriesId={series.id} copy={copy} />
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}
      <p>{copy.voiceStudioHint}</p>
      <form action={ensureVoicesAction} className="admin-card admin-animation-stack">
        <input type="hidden" name="seriesId" value={series.id} />
        <button className="admin-btn" type="submit">{copy.ensureVoiceProfiles}</button>
      </form>
      <section className="admin-card admin-animation-stack">
        <h2>{copy.voiceProfiles}</h2>
        <ul className="admin-animation-list">
          {studio.profiles.map((profile) => (
            <li key={profile.id}>
              {profile.characterKey} · {profile.gender} · {copy.version} {profile.version} · {profile.direction || copy.canonDraft}
            </li>
          ))}
        </ul>
      </section>
      <form action={saveVoiceAction} className="admin-card admin-animation-stack">
        <input type="hidden" name="seriesId" value={series.id} />
        <label className="admin-field">
          <span>{copy.speaker}</span>
          <select name="characterKey">
            {series.characters.map((character) => (
              <option key={character.id} value={character.key}>{character.key}</option>
            ))}
          </select>
        </label>
        <label className="admin-field">
          <span>{copy.characterGender}</span>
          <select name="gender" defaultValue="female">
            <option value="female">{copy.genderFemale}</option>
            <option value="male">{copy.genderMale}</option>
          </select>
        </label>
        <label className="admin-field">
          <span>{copy.voiceNotes}</span>
          <input name="direction" maxLength={500} />
        </label>
        <button className="admin-btn" type="submit">{copy.saveDraft}</button>
      </form>
      <form action={createVoiceTakeAction} className="admin-card admin-animation-stack">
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
          <span>{copy.speaker}</span>
          <select name="characterKey">
            {series.characters.map((character) => (
              <option key={character.id} value={character.key}>{character.key}</option>
            ))}
          </select>
        </label>
        <label className="admin-field">
          <span>{copy.emotion}</span>
          <select name="emotion" defaultValue="neutral">
            {VOICE_EMOTIONS.map((emotion) => (
              <option key={emotion} value={emotion}>{emotion}</option>
            ))}
          </select>
        </label>
        <label className="admin-field">
          <span>{copy.dialogueVi}</span>
          <textarea name="dialogueVi" required maxLength={500} />
        </label>
        <label className="admin-field">
          <span>{copy.subtitleEn}</span>
          <textarea name="subtitleEn" required maxLength={500} />
        </label>
        <label className="admin-field">
          <span>{copy.cueStart}</span>
          <input name="startMs" type="number" defaultValue={0} />
        </label>
        <label className="admin-field">
          <span>{copy.cueEnd}</span>
          <input name="endMs" type="number" defaultValue={2000} />
        </label>
        <button className="admin-btn" type="submit">{copy.createVoiceTake}</button>
      </form>
      <section className="admin-card admin-animation-stack">
        <h2>{copy.voiceTakes}</h2>
        <ul className="admin-animation-list">
          {studio.takes.map((take) => (
            <li key={take.id}>
              {take.characterKey} · {take.emotion} · {take.languageReview} · {take.status} · {take.audioKind} · {take.lipSyncStatus}
              {take.audioAssetId ? (
                <>
                  {" · "}
                  <a href={`/api/admin/animation/assets/${take.audioAssetId}`}>{copy.download}</a>
                </>
              ) : null}
              {owner && take.languageReview !== "approved" ? (
                <form action={approveVoiceAction} className="admin-animation-inline">
                  <input type="hidden" name="seriesId" value={series.id} />
                  <input type="hidden" name="takeId" value={take.id} />
                  <button className="admin-btn secondary" type="submit">{copy.approveLanguage}</button>
                </form>
              ) : null}
              {owner && take.languageReview === "approved" && !take.productionApproved ? (
                <form action={approveProductionVoiceAction} className="admin-animation-inline">
                  <input type="hidden" name="seriesId" value={series.id} />
                  <input type="hidden" name="takeId" value={take.id} />
                  <button className="admin-btn secondary" type="submit">{copy.approveProductionVoice}</button>
                </form>
              ) : null}
              <form action={lipSyncAction} className="admin-animation-inline">
                <input type="hidden" name="seriesId" value={series.id} />
                <input type="hidden" name="takeId" value={take.id} />
                <button className="admin-btn secondary" type="submit">{copy.requestLipSync}</button>
              </form>
            </li>
          ))}
        </ul>
      </section>
    </AdminShell>
  );
}

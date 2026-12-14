import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getSeries } from "@/features/animation-studio/catalog";
import { searchAnimationLibrary } from "@/features/animation-studio/animation-library";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { isCityScope } from "@/lib/staff-roles";
import { seriesVisibleToCity } from "@/features/animation-studio/series-access";
import { registerClipAction, reuseClipAction } from "../../../production-actions";
import { StudioNav } from "../../../studio-nav";

export default async function AnimationLibraryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    error?: string;
    characterKey?: string;
    emotion?: string;
    action?: string;
    minDurationMs?: string;
    maxDurationMs?: string;
  }>;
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
  const library = await searchAnimationLibrary({
    seriesId: series.id,
    characterKey: query.characterKey,
    emotion: query.emotion,
    action: query.action,
    minDurationMs: query.minDurationMs ? Number(query.minDurationMs) : undefined,
    maxDurationMs: query.maxDurationMs ? Number(query.maxDurationMs) : undefined,
    staff: { cityScope: staff.cityScope },
  });

  return (
    <AdminShell title={copy.animationLibrary} section="animation">
      <StudioNav seriesId={series.id} copy={copy} />
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}
      <p>{copy.animationLibraryHint}</p>
      <form className="admin-card admin-animation-stack" method="get">
        <label className="admin-field">
          <span>{copy.libraryCharacter}</span>
          <select name="characterKey" defaultValue={query.characterKey || ""}>
            <option value="">{copy.characters}</option>
            {series.characters.map((character) => (
              <option key={character.id} value={character.key}>{character.key}</option>
            ))}
          </select>
        </label>
        <label className="admin-field">
          <span>{copy.libraryEmotion}</span>
          <input name="emotion" defaultValue={query.emotion || ""} maxLength={40} />
        </label>
        <label className="admin-field">
          <span>{copy.libraryAction}</span>
          <input name="action" defaultValue={query.action || ""} maxLength={80} />
        </label>
        <label className="admin-field">
          <span>{copy.libraryDuration}</span>
          <input name="minDurationMs" type="number" defaultValue={query.minDurationMs || ""} />
          <input name="maxDurationMs" type="number" defaultValue={query.maxDurationMs || ""} />
        </label>
        <button className="admin-btn" type="submit">{copy.searchLibrary}</button>
      </form>
      <form action={registerClipAction} className="admin-card admin-animation-stack">
        <input type="hidden" name="seriesId" value={series.id} />
        <label className="admin-field">
          <span>{copy.clipTitle}</span>
          <input name="title" maxLength={120} />
        </label>
        <label className="admin-field">
          <span>{copy.libraryCharacter}</span>
          <select name="characterKey" defaultValue="ivory">
            {series.characters.map((character) => (
              <option key={character.id} value={character.key}>{character.key}</option>
            ))}
          </select>
        </label>
        <label className="admin-field">
          <span>{copy.libraryEmotion}</span>
          <input name="emotion" maxLength={40} />
        </label>
        <label className="admin-field">
          <span>{copy.libraryAction}</span>
          <input name="action" maxLength={80} />
        </label>
        <label className="admin-field">
          <span>{copy.costume}</span>
          <input name="costume" maxLength={40} />
        </label>
        <label className="admin-field">
          <span>{copy.clipDurationMs}</span>
          <input name="durationMs" type="number" defaultValue={4000} />
        </label>
        <label className="admin-field">
          <span>{copy.assets}</span>
          <input name="assetId" maxLength={80} />
        </label>
        <button className="admin-btn secondary" type="submit">{copy.registerClip}</button>
      </form>
      {library.clips.length === 0 ? <p>{copy.libraryEmpty}</p> : null}
      {library.characters.map((group) => (
        <section key={group.characterKey} className="admin-card admin-animation-stack">
          <h2>{group.characterKey}</h2>
          {group.clips.map((clip) => (
            <article key={clip.id} className="admin-animation-stack">
              <p>{clip.title || clip.action} · {clip.emotion} · {clip.durationMs} ms · {clip.reuseCount}</p>
              {clip.assetId ? (
                <form action={reuseClipAction} className="admin-animation-inline">
                  <input type="hidden" name="seriesId" value={series.id} />
                  <input type="hidden" name="clipId" value={clip.id} />
                  <button className="admin-btn secondary" type="submit">{copy.reuseClip}</button>
                </form>
              ) : null}
            </article>
          ))}
        </section>
      ))}
    </AdminShell>
  );
}

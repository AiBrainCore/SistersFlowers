import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canUseAnimationStudio } from "@/features/animation-studio/authz";
import { localizedName, localizedTitle } from "@/features/animation-studio/locale-text";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { prisma } from "@/lib/db";
import { seriesVisibleToCity } from "@/features/animation-studio/series-access";
import { StudioCmsNav } from "../studio-cms-nav";

export default async function AnimationCharactersPage() {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role)) redirect("/admin?denied=1");
  if (!(await isAnimationStudioEnabled())) redirect("/admin/animation");
  const { locale, t } = await getAdminT();
  const copy = t.animation;
  const characters = await prisma.animCharacter.findMany({
    orderBy: [{ seriesId: "asc" }, { key: "asc" }],
    include: { series: { select: { id: true, slug: true, titleEn: true, titleVi: true, titleRu: true, titleKo: true, titleZh: true, cityScope: true } } },
  });
  const visible = characters.filter((row) => seriesVisibleToCity(row.series.cityScope, staff.cityScope));
  const ivoryId = visible.find((row) => row.series.slug === "ivory")?.series.id;

  return (
    <AdminShell title={copy.navCharacters} section="animation">
      <StudioCmsNav copy={copy} active="characters" seriesId={ivoryId} />
      <p>{copy.characterLibraryHint}</p>
      <section className="studio-character-grid">
        {visible.map((character) => (
          <article key={character.id} className="studio-character-card">
            <div className="studio-character-portrait" aria-hidden>
              {localizedName(locale, character).slice(0, 1)}
            </div>
            <h3>{localizedName(locale, character)}</h3>
            <p>{localizedTitle(locale, character.series)} · {character.key}</p>
            <p>{character.roleNote}</p>
            <p className="studio-secondary-link">
              <Link href={`/admin/animation/series/${character.seriesId}?tab=characters`}>{copy.openSeries}</Link>
              {" · "}
              <Link href={`/admin/animation/series/${character.seriesId}/canon`}>{copy.characterDesigns}</Link>
            </p>
          </article>
        ))}
      </section>
      {!visible.length ? <p>{copy.emptySeries}</p> : null}
    </AdminShell>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canUseAnimationStudio } from "@/features/animation-studio/authz";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { prisma } from "@/lib/db";
import { seriesVisibleToCity } from "@/features/animation-studio/series-access";
import { StudioCmsNav } from "../studio-cms-nav";

export default async function AnimationMediaLibraryPage() {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role)) redirect("/admin?denied=1");
  if (!(await isAnimationStudioEnabled())) redirect("/admin/animation");
  const { t } = await getAdminT();
  const copy = t.animation;
  const assets = await prisma.animAsset.findMany({
    orderBy: { createdAt: "desc" },
    take: 80,
    include: {
      series: { select: { id: true, slug: true, cityScope: true, titleEn: true } },
    },
  });
  const visible = assets.filter((row) => !row.series || seriesVisibleToCity(row.series.cityScope, staff.cityScope));
  const ivoryId = visible.find((row) => row.series?.slug === "ivory")?.series?.id;

  return (
    <AdminShell title={copy.navMediaLibrary} section="animation">
      <StudioCmsNav copy={copy} active="library" seriesId={ivoryId} />
      <p>{copy.mediaLibraryCmsHint}</p>
      <p className="studio-secondary-link">
        {ivoryId ? (
          <>
            <Link href={`/admin/animation/series/${ivoryId}/production-import`}>{copy.productionImport}</Link>
            {" · "}
            <Link href={`/admin/animation/series/${ivoryId}/library`}>{copy.animationLibrary}</Link>
          </>
        ) : null}
      </p>
      <ul className="admin-animation-list">
        {visible.map((asset) => (
          <li key={asset.id}>
            <a href={`/api/admin/animation/assets/${asset.id}`}>
              {asset.kind} · {asset.mimeType} · {(asset.byteSize / 1024).toFixed(0)} KB
            </a>
            {asset.series ? ` · ${asset.series.slug}` : ""}
            {asset.episodeId ? (
              <>
                {" · "}
                <Link href={`/admin/animation/episodes/${asset.episodeId}`}>{copy.openStep}</Link>
              </>
            ) : null}
          </li>
        ))}
      </ul>
      {!visible.length ? <p>{copy.mediaLibraryHint}</p> : null}
    </AdminShell>
  );
}

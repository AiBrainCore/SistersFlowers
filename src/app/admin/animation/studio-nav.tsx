import Link from "next/link";

export function StudioNav({
  seriesId,
  copy,
}: {
  seriesId: string;
  copy: {
    creativeStudio: string;
    seriesBible: string;
    seasonPlanner: string;
    characterBible: string;
    continuityEngine: string;
    importExport: string;
    mediaGeneration: string;
    voiceStudio: string;
    referenceLibrary: string;
    imageImport: string;
    back: string;
  };
}) {
  return (
    <nav className="admin-animation-actions" aria-label={copy.creativeStudio}>
      <Link href={`/admin/animation/series/${seriesId}`}>{copy.back}</Link>
      <Link href={`/admin/animation/series/${seriesId}/studio`}>{copy.creativeStudio}</Link>
      <Link href={`/admin/animation/series/${seriesId}/bible`}>{copy.seriesBible}</Link>
      <Link href={`/admin/animation/series/${seriesId}/characters`}>{copy.characterBible}</Link>
      <Link href={`/admin/animation/series/${seriesId}/seasons`}>{copy.seasonPlanner}</Link>
      <Link href={`/admin/animation/series/${seriesId}/continuity`}>{copy.continuityEngine}</Link>
      <Link href={`/admin/animation/series/${seriesId}/import`}>{copy.importExport}</Link>
      <Link href={`/admin/animation/series/${seriesId}/media`}>{copy.mediaGeneration}</Link>
      <Link href={`/admin/animation/series/${seriesId}/voices`}>{copy.voiceStudio}</Link>
      <Link href={`/admin/animation/series/${seriesId}/references`}>{copy.referenceLibrary}</Link>
      <Link href={`/admin/animation/series/${seriesId}/images`}>{copy.imageImport}</Link>
    </nav>
  );
}

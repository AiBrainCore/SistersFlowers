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
    characterApproval: string;
    animationLibrary: string;
    characterLibrary: string;
    animationGenerator: string;
    seasonsEpisodes: string;
    scriptStudio: string;
    ivoryPilot: string;
    comparisonLab: string;
    providerSettings: string;
    nextEpisode: string;
    budgetAnalytics: string;
    publishingCenter: string;
    episodeProduction: string;
    back: string;
  };
}) {
  return (
    <nav className="admin-animation-hub" aria-label={copy.creativeStudio}>
      <Link href={`/admin/animation/series/${seriesId}`}>{copy.back}</Link>
      <Link href={`/admin/animation/series/${seriesId}/characters`}>{copy.characterLibrary}</Link>
      <Link href={`/admin/animation/series/${seriesId}/canon`}>{copy.characterApproval}</Link>
      <Link href={`/admin/animation/series/${seriesId}/bible`}>{copy.seriesBible}</Link>
      <Link href={`/admin/animation/series/${seriesId}/seasons`}>{copy.seasonsEpisodes}</Link>
      <Link href={`/admin/animation/series/${seriesId}/studio`}>{copy.scriptStudio}</Link>
      <Link href={`/admin/animation/series/${seriesId}/references`}>{copy.referenceLibrary}</Link>
      <Link href={`/admin/animation/series/${seriesId}/media`}>{copy.animationGenerator}</Link>
      <Link href={`/admin/animation/series/${seriesId}/pilot`}>{copy.ivoryPilot}</Link>
      <Link href={`/admin/animation/series/${seriesId}/compare`}>{copy.comparisonLab}</Link>
      <Link href="/admin/animation/providers">{copy.providerSettings}</Link>
      <Link href={`/admin/animation/series/${seriesId}/voices`}>{copy.voiceStudio}</Link>
      <Link href={`/admin/animation/series/${seriesId}/library`}>{copy.animationLibrary}</Link>
      <Link href={`/admin/animation/series/${seriesId}/next-episode`}>{copy.nextEpisode}</Link>
      <Link href={`/admin/animation/series/${seriesId}/images`}>{copy.imageImport}</Link>
      <Link href={`/admin/animation/series/${seriesId}/continuity`}>{copy.continuityEngine}</Link>
      <Link href={`/admin/animation/series/${seriesId}/import`}>{copy.importExport}</Link>
      <Link href="/admin/animation/budget">{copy.budgetAnalytics}</Link>
      <Link href="/admin/animation/publishing">{copy.publishingCenter}</Link>
    </nav>
  );
}

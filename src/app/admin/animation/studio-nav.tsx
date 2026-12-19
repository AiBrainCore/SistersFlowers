import Link from "next/link";

export function StudioNav({
  seriesId,
  seriesLabel,
  copy,
  active = "episodes",
}: {
  seriesId: string;
  seriesLabel?: string;
  active?: "episodes" | "characters" | "story" | "library";
  copy: {
    tabEpisodes: string;
    tabCharacters: string;
    tabStory: string;
    tabLibrary: string;
    studioHome: string;
  };
}) {
  const tabs = [
    { id: "episodes" as const, href: `/admin/animation/series/${seriesId}?tab=episodes`, label: copy.tabEpisodes },
    { id: "characters" as const, href: `/admin/animation/series/${seriesId}?tab=characters`, label: copy.tabCharacters },
    { id: "story" as const, href: `/admin/animation/series/${seriesId}?tab=story`, label: copy.tabStory },
    { id: "library" as const, href: `/admin/animation/series/${seriesId}?tab=library`, label: copy.tabLibrary },
  ];
  return (
    <div className="studio-series-nav">
      <p className="studio-breadcrumb">
        <Link href="/admin/animation">{copy.studioHome}</Link>
        {seriesLabel ? (
          <>
            <span aria-hidden> / </span>
            <Link href={`/admin/animation/series/${seriesId}`}>{seriesLabel}</Link>
          </>
        ) : null}
      </p>
      <nav className="studio-tabs" aria-label={seriesLabel || copy.studioHome}>
        {tabs.map((tab) => (
          <Link
            key={tab.id}
            href={tab.href}
            className={active === tab.id ? "studio-tab studio-tab--active" : "studio-tab"}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

import Link from "next/link";

export type StudioCmsTab =
  | "series"
  | "episodes"
  | "characters"
  | "library"
  | "publishing"
  | "costs"
  | "settings"
  | "advanced";

export function StudioCmsNav({
  copy,
  active,
  seriesId,
}: {
  active: StudioCmsTab;
  seriesId?: string;
  copy: {
    navSeries: string;
    navEpisodes: string;
    navCharacters: string;
    navMediaLibrary: string;
    navPublishing: string;
    navProductionCosts: string;
    navSettings: string;
    navAdvanced: string;
  };
}) {
  const characterHref = seriesId
    ? `/admin/animation/series/${seriesId}?tab=characters`
    : "/admin/animation";
  const libraryHref = seriesId
    ? `/admin/animation/series/${seriesId}/library`
    : "/admin/animation";
  const tabs: Array<{ id: StudioCmsTab; href: string; label: string }> = [
    { id: "series", href: "/admin/animation", label: copy.navSeries },
    { id: "episodes", href: seriesId ? `/admin/animation/series/${seriesId}?tab=episodes` : "/admin/animation", label: copy.navEpisodes },
    { id: "characters", href: characterHref, label: copy.navCharacters },
    { id: "library", href: libraryHref, label: copy.navMediaLibrary },
    { id: "publishing", href: "/admin/animation/publishing", label: copy.navPublishing },
    { id: "costs", href: "/admin/animation/budget", label: copy.navProductionCosts },
    { id: "settings", href: "/admin/animation/settings", label: copy.navSettings },
    { id: "advanced", href: "/admin/animation/advanced", label: copy.navAdvanced },
  ];

  return (
    <nav className="studio-cms-nav" aria-label={copy.navSeries}>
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
  );
}

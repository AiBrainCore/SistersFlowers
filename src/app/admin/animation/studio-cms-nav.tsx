import Link from "next/link";

export type StudioCmsTab =
  | "dashboard"
  | "series"
  | "characters"
  | "library"
  | "bible"
  | "publishing"
  | "analytics"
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
    navDashboard: string;
    navSeries: string;
    navCharacters: string;
    navMediaLibrary: string;
    navProductionBible: string;
    navPublishing: string;
    navAnalyticsCosts: string;
    navSettings: string;
    navAdvanced: string;
  };
}) {
  const characterHref = seriesId
    ? `/admin/animation/series/${seriesId}?tab=characters`
    : "/admin/animation/characters";
  const libraryHref = seriesId
    ? `/admin/animation/series/${seriesId}/library`
    : "/admin/animation/media";
  const bibleHref = seriesId
    ? `/admin/animation/series/${seriesId}/bible`
    : "/admin/animation";

  const tabs: Array<{ id: StudioCmsTab; href: string; label: string }> = [
    { id: "dashboard", href: "/admin/animation", label: copy.navDashboard },
    { id: "series", href: "/admin/animation?view=series", label: copy.navSeries },
    { id: "characters", href: characterHref, label: copy.navCharacters },
    { id: "library", href: libraryHref, label: copy.navMediaLibrary },
    { id: "bible", href: bibleHref, label: copy.navProductionBible },
    { id: "publishing", href: "/admin/animation/publishing", label: copy.navPublishing },
    { id: "analytics", href: "/admin/animation/budget", label: copy.navAnalyticsCosts },
    { id: "settings", href: "/admin/animation/settings", label: copy.navSettings },
    { id: "advanced", href: "/admin/animation/advanced", label: copy.navAdvanced },
  ];

  return (
    <nav className="studio-cms-nav" aria-label={copy.navDashboard}>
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

import { createHash } from "node:crypto";
import Link from "next/link";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { readHomeHeroSettings } from "@/lib/homepage-hero-settings";
import { CampaignEditor, LayoutEditor } from "./editor";
import { PreviewPicker } from "./preview-picker";
import styles from "./hero-admin.module.css";

const editorPath = "/admin/homepage-hero";

export default async function HomeHeroEditorPage({
  searchParams,
}: { searchParams: Promise<{ edit?: string; add?: string; saved?: string }> }) {
  await requireStaff({ pathname: editorPath });
  const [{ locale, t }, query, settings] = await Promise.all([
    getAdminT(),
    searchParams,
    readHomeHeroSettings().catch((error: unknown) => {
      console.error("[homepage-hero] read editor", error);
      return null;
    }),
  ]);
  const labels = { homeHero: t.homeHero, common: t.common, nav: t.nav };
  const c = t.homeHero;
  const campaign = settings?.campaigns.find(({ id }) => id === query.edit);
  const saved = typeof query.saved === "string" && /^\d{1,15}$/.test(query.saved) ? query.saved : "";

  return <AdminShell title={c.title} section="homepageHero" hideCityBar>
    {!settings ? <p role="alert" className="admin-banner-err">{c.loadFailed}</p> : (
      <div className={styles.stack}>
        <p className={styles.hint}>{c.intro}</p>
        <LayoutEditor settings={{
          template: settings.template, autoplay: settings.autoplay, christmasEnabled: settings.christmasEnabled,
        }} t={labels} />
        <section className={`admin-card ${styles.card}`}>
          <div className={styles.sectionHeading}>
            <h2>{c.campaigns}</h2>
            <Link href={`${editorPath}?add=1#campaign-editor`} className="admin-btn">{c.addCampaign}</Link>
          </div>
          {settings.campaigns.length ? (
            <ul className={styles.campaigns}>
              {settings.campaigns.map((item) => (
                <li key={item.id}>
                  <div>
                    <strong>{item.name}</strong>
                    <span className={styles.hint}>
                      {item.city === "all" ? t.nav.cityBoth : item.city === "danang" ? t.nav.cityDaNang : t.nav.cityDaLat}
                      {" · "}{item.active ? t.common.active : c.inactive}
                      {" · "}{c.sort}: {item.position}
                    </span>
                  </div>
                  <Link href={`${editorPath}?edit=${item.id}#campaign-editor`}
                    aria-label={`${t.common.edit}: ${item.name}`}
                    className="admin-btn secondary">{t.common.edit}</Link>
                </li>
              ))}
            </ul>
          ) : <p>{c.noCampaigns}</p>}
        </section>
        {query.edit && !campaign ? <p role="alert" className="admin-banner-err">{c.notFound}</p> : null}
        {campaign || query.add === "1" ? <CampaignEditor key={`${campaign?.id ?? "new"}:${saved}`}
          campaign={campaign} locale={locale} t={labels} newlySaved={Boolean(campaign && saved)} /> : null}
        <PreviewPicker key={campaign?.id ?? "default"} campaigns={settings.campaigns.map((item) => ({
          id: item.id,
          name: item.name,
          revision: createHash("sha256").update(JSON.stringify(item)).digest("hex").slice(0, 16),
        }))} initialCampaign={campaign?.id ?? settings.campaigns[0]?.id ?? ""}
          initialTemplate={settings.template} initialLocale={locale} c={c} />
      </div>
    )}
  </AdminShell>;
}

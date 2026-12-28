import Link from "next/link";
import { AdminShell } from "@/app/admin/_shell";
import {
  enableAllPublishedGoogleShoppingAction,
  saveGoogleMerchantSettingsAction,
  setProductGoogleShoppingAction,
} from "@/app/admin/shopping/actions";
import { CopyFeedLink } from "@/app/admin/shopping/copy-feed-link";
import { getAdminT } from "@/lib/admin-locale";
import { prisma } from "@/lib/db";
import { getGoogleMerchantSettings } from "@/lib/google-merchant/feed";
import {
  buildCombinedMerchantFeed,
  combineMerchantFeeds,
} from "@/lib/google-merchant/combined-feed";
import {
  buildLocalInventoryWithFeeds,
  localItemsMissingFromPrimary,
  MERCHANT_LOCAL_STORES,
} from "@/lib/google-merchant/local-inventory";
import { PUBLIC_SITE_ORIGIN } from "@/lib/seo";
import { locales, localeNativeLabels, type Locale } from "@/i18n/config";
import styles from "./shopping.module.css";
import reviewStyles from "../reviews/reviews.module.css";
import { CopyReviewFeedLink } from "../reviews/copy-link";

export const dynamic = "force-dynamic";

export default async function AdminShoppingPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string; q?: string }>;
}) {
  const { locale, t } = await getAdminT();
  const { saved, error, q } = await searchParams;
  const query = typeof q === "string" ? q.trim().slice(0, 100) : "";
  const u = t.shopping.ui;

  const productWhere = {
    published: true,
    ...(query
      ? {
          OR: [
            { sku: { contains: query, mode: "insensitive" as const } },
            { nameEn: { contains: query, mode: "insensitive" as const } },
            { nameVi: { contains: query, mode: "insensitive" as const } },
            { nameRu: { contains: query, mode: "insensitive" as const } },
            { nameKo: { contains: query, mode: "insensitive" as const } },
            { nameZh: { contains: query, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [settings, localInv, otherFeeds, products, matchingProducts, excluded] =
    await Promise.all([
      getGoogleMerchantSettings(),
      buildLocalInventoryWithFeeds({ locale: "vi" }),
      Promise.all(
        (["en", "ru", "ko", "zh"] as const).map(async (lang) => ({
          lang,
          feed: await buildCombinedMerchantFeed({ locale: lang }),
        })),
      ),
      prisma.product.findMany({
        where: productWhere,
        select: {
          id: true,
          sku: true,
          nameEn: true,
          nameVi: true,
          nameRu: true,
          nameKo: true,
          nameZh: true,
          googleShopping: true,
        },
        orderBy: [{ sortOrder: "asc" }, { sku: "asc" }],
        take: 200,
      }),
      prisma.product.count({ where: productWhere }),
      prisma.product.count({
        where: { published: true, googleShopping: false },
      }),
    ]);

  const feedVi = combineMerchantFeeds(
    localInv.feeds.danang,
    localInv.feeds.dalat,
  );
  const feeds = {
    vi: feedVi,
    ...Object.fromEntries(otherFeeds.map(({ lang, feed }) => [lang, feed])),
  } as Record<Locale, typeof feedVi>;

  const crossCityIssues = localItemsMissingFromPrimary(localInv, feedVi).map(
    (row) => ({
      sku: row.id,
      slug: row.id,
      reason: `${t.shopping.localMissingPrimary} ${row.storeCode}`,
    }),
  );
  const allIssues = [
    ...new Map(
      locales
        .flatMap((lang) => feeds[lang].issues)
        .concat(crossCityIssues)
        .map((issue) => [`${issue.sku}\u0000${issue.reason}`, issue]),
    ).values(),
  ];
  const issuePreview = allIssues.slice(0, 40);

  const feedUrl = (lang: Locale, local: boolean, format = "xml") =>
    `${PUBLIC_SITE_ORIGIN}/feeds/${local ? "google-local-inventory" : "google-merchant"}.${format}?lang=${lang}`;

  const cityName = (city: string) =>
    city === "danang" ? u.danang : city === "dalat" ? u.dalat : city;

  function issueText(reason: string) {
    if (reason === "feed_disabled_in_admin") return u.disabled;
    if (reason === "checkout_test_sku_excluded") return u.test;
    if (reason.startsWith("unavailable_in_"))
      return `${u.unavailable} ${cityName(reason.slice("unavailable_in_".length))}`;
    if (
      reason === "missing_https_image" ||
      reason === "invalid_image_url" ||
      reason === "invalid_additional_image_url"
    )
      return u.image;
    if (reason.startsWith("missing_translation_")) {
      const lang = reason.slice("missing_translation_".length) as Locale;
      return `${u.translation}: ${localeNativeLabels[lang] ?? lang}`;
    }
    if (reason === "missing_title") return u.titleMissing;
    if (reason === "funeral_occasion_conflict") return u.factConflict;
    if (reason === "missing_color" || reason === "more_than_three_colors") return u.factColor;
    if (reason === "missing_occasion") return u.factOccasion;
    if (reason === "missing_flowers") return u.factFlowers;
    if (reason === "funeral_name_conflict") return u.factName;
    if (reason === "category_review" || reason === "product_type_review") return u.factCategory;
    if (reason === "generation_error") return u.factGeneration;
    if (reason.startsWith("invalid_price_")) return u.price;
    if (reason.startsWith("duplicate_id_")) return u.duplicate;
    if (reason.startsWith(t.shopping.localMissingPrimary)) return reason;
    return u.unknown;
  }

  const rows = locales.flatMap((lang) =>
    [false, true].map((local) => ({
      lang,
      local,
      url: feedUrl(lang, local),
      count: local
        ? localInv.rows.filter((row) =>
            feeds[lang].items.some((item) => item.id === row.id),
          ).length
        : feeds[lang].items.length,
    })),
  );

  return (
    <AdminShell title={t.shopping.title} section="shopping">
      <div className={styles.page}>
        {saved ? (
          <p className={styles.success} role="status">
            {t.common.saved}
          </p>
        ) : null}
        {error ? (
          <p className={styles.error} role="alert">
            {t.shopping.error}
          </p>
        ) : null}

        <div className={styles.top}>
          <p>{u.intro}</p>
          <a
            className={styles.external}
            href="https://merchants.google.com/mc/products/sources?a=5905263409"
            target="_blank"
            rel="noopener noreferrer"
          >
            {u.openGmc} ↗
          </a>
        </div>

        <dl className={styles.summary}>
          <div>
            <dt>{u.products}</dt>
            <dd>{feedVi.meta.productCount}</dd>
          </div>
          <div>
            <dt>{u.excludedCount}</dt>
            <dd>{excluded}</dd>
          </div>
          <div>
            <dt>{u.issues}</dt>
            <dd>
              {allIssues.length ? (
                <a href="#shopping-issues">{allIssues.length}</a>
              ) : (
                0
              )}
            </dd>
          </div>
          <div>
            <dt>{u.status}</dt>
            <dd className={settings.enabled ? styles.active : styles.paused}>
              {settings.enabled ? t.shopping.feedOn : t.shopping.feedOff}
            </dd>
          </div>
        </dl>

        <section className={styles.card}>
          <h2>{u.feedsTitle}</h2>
          <div className={styles.tableWrap}>
            <table className={styles.feedTable}>
              <thead>
                <tr>
                  <th scope="col">{u.language}</th>
                  <th scope="col">{u.type}</th>
                  <th scope="col">{u.country}</th>
                  <th scope="col">{u.cities}</th>
                  <th scope="col">{u.currency}</th>
                  <th scope="col">{u.count}</th>
                  <th scope="col">{u.link}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const type = row.local ? u.storesFeed : u.online;
                  return (
                    <tr key={row.url}>
                      <th scope="row" data-label={u.language}>
                        {localeNativeLabels[row.lang]}
                      </th>
                      <td data-label={u.type}>
                        <span
                          className={row.local ? styles.localTag : styles.onlineTag}
                        >
                          {type}
                        </span>
                      </td>
                      <td data-label={u.country}>{u.vietnam}</td>
                      <td data-label={u.cities}>
                        {u.danang} + {u.dalat}
                      </td>
                      <td data-label={u.currency}>VND</td>
                      <td data-label={u.count}>{row.count}</td>
                      <td data-label={u.link}>
                        <CopyFeedLink
                          url={row.url}
                          label={`${localeNativeLabels[row.lang]} — ${type}`}
                          copy={u.copy}
                          copied={u.copied}
                          failed={u.copyFailed}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <details className={styles.details}>
            <summary>{u.setupTitle}</summary>
            <p>{u.setup}</p>
          </details>
          <details className={styles.details}>
            <summary>{u.otherFormats}</summary>
            <p>{u.tsvHelp}</p>
            <div className={styles.alternatives}>
              {locales.map((lang) => (
                <div key={lang}>
                  <strong>{localeNativeLabels[lang]}</strong>
                  <a href={feedUrl(lang, false, "txt")} target="_blank" rel="noopener noreferrer">
                    {u.online} — TSV
                  </a>
                  <a href={feedUrl(lang, true, "txt")} target="_blank" rel="noopener noreferrer">
                    {u.storesFeed} — TSV
                  </a>
                </div>
              ))}
            </div>
            <p>
              {u.legacy}:{" "}
              <a
                href={`${PUBLIC_SITE_ORIGIN}/feeds/google-merchant.xml?city=danang&lang=vi`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {u.open}
              </a>
            </p>
          </details>
        </section>

        <section className={reviewStyles.card} id="shopping-reviews">
          <h2>{t.reviews.ui.feedTitle}</h2>
          <p className={reviewStyles.help}>{t.reviews.ui.feedHelp}</p>
          <div className={reviewStyles.feed}>
            <a
              href={`${PUBLIC_SITE_ORIGIN}/feeds/google-product-reviews.xml`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {`${PUBLIC_SITE_ORIGIN}/feeds/google-product-reviews.xml`}
            </a>
            <div className={reviewStyles.actions}>
              <CopyReviewFeedLink
                url={`${PUBLIC_SITE_ORIGIN}/feeds/google-product-reviews.xml`}
                copy={t.reviews.ui.copy}
                copied={t.reviews.ui.copied}
                failed={t.reviews.ui.copyFailed}
              />
            </div>
          </div>
        </section>

        <section className={styles.card}>
          <h2>{u.storesTitle}</h2>
          <div className={styles.stores}>
            {MERCHANT_LOCAL_STORES.map((store) => {
              const status = localInv.meta.stores.find(
                (s) => s.storeCode === store.storeCode,
              );
              return (
                <div key={store.storeCode} className={styles.store}>
                  <div>
                    <strong>{cityName(store.citySlug)}</strong>
                    <span className={styles.muted}>{store.storeCode}</span>
                  </div>
                  <div>
                    <span className={status?.active ? styles.active : styles.paused}>
                      {status?.active ? u.active : u.paused}
                    </span>
                    <span className={styles.muted}>
                      {u.count}: {status?.rowCount ?? 0}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className={styles.card}>
          <h2>{u.settingsTitle}</h2>
          <p className={styles.help}>{u.settingsIntro}</p>
          <form action={saveGoogleMerchantSettingsAction} className="admin-form">
            <div className={styles.toggle}>
              <label>
                <input
                  type="checkbox"
                  name="enabled"
                  defaultChecked={settings.enabled}
                />
                <strong>{u.enabled}</strong>
              </label>
              <p>{u.enabledHelp}</p>
            </div>
            <p className={styles.help}>{u.onlineSettings}</p>
            <div className={styles.settingsGrid}>
              <label className="admin-field">
                <span>{t.shopping.brand}</span>
                <input name="brand" defaultValue={settings.brand} />
              </label>
              <label className="admin-field">
                <span>{t.shopping.googleCategory}</span>
                <input
                  name="googleProductCategory"
                  defaultValue={settings.googleProductCategory}
                />
              </label>
              <label className="admin-field">
                <span>{u.shipping}</span>
                <input
                  name="shippingFlatVnd"
                  type="number"
                  min={0}
                  step={1000}
                  defaultValue={settings.shippingFlatVnd ?? ""}
                  aria-describedby="shopping-shipping-help"
                />
                <small id="shopping-shipping-help" className={styles.fieldHelp}>
                  {u.shippingHelp}
                </small>
              </label>
            </div>
            <button type="submit" className="admin-btn">
              {t.common.save}
            </button>
          </form>
        </section>

        {issuePreview.length ? (
          <section className={styles.card} id="shopping-issues">
            <h2>
              {u.issuesTitle} ({allIssues.length})
            </h2>
            <div className={styles.tableWrap}>
              <table className={styles.listTable}>
                <thead>
                  <tr>
                    <th scope="col">{u.product}</th>
                    <th scope="col">{u.reason}</th>
                  </tr>
                </thead>
                <tbody>
                  {issuePreview.map((row) => (
                    <tr key={`${row.sku}-${row.reason}`}>
                      <td>
                        <Link
                          href={`/admin/products?q=${encodeURIComponent(row.sku)}`}
                        >
                          {row.sku}
                        </Link>
                      </td>
                      <td>{issueText(row.reason)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {allIssues.length > issuePreview.length ? (
              <p className={styles.help}>{u.moreIssues}</p>
            ) : null}
          </section>
        ) : null}

        <section className={styles.card} id="shopping-products">
          <div className={styles.sectionTop}>
            <h2>{u.productsTitle}</h2>
            <form action={enableAllPublishedGoogleShoppingAction}>
              <button type="submit" className="admin-btn secondary">
                {u.enableAll}
              </button>
            </form>
          </div>
          <p className={styles.help}>{u.productsIntro}</p>
          <form action="/admin/shopping#shopping-products" className={styles.search}>
            <input
              type="search"
              name="q"
              defaultValue={query}
              placeholder={u.search}
              aria-label={u.search}
            />
            <button type="submit" className="admin-btn secondary">
              {u.searchBtn}
            </button>
            {query ? (
              <Link href="/admin/shopping#shopping-products">{u.clear}</Link>
            ) : null}
          </form>
          <p className={styles.help}>
            {u.shown}: {products.length} {u.of} {matchingProducts}
          </p>
          {products.length ? (
            <div className={styles.tableWrap}>
              <table className={styles.listTable}>
                <thead>
                  <tr>
                    <th scope="col">SKU</th>
                    <th scope="col">{u.product}</th>
                    <th scope="col">{t.shopping.colInclude}</th>
                    <th scope="col">
                      <span className={styles.srOnly}>{u.product}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => {
                    const name =
                      {
                        vi: p.nameVi,
                        en: p.nameEn,
                        ru: p.nameRu,
                        ko: p.nameKo,
                        zh: p.nameZh,
                      }[locale] || p.nameEn;
                    return (
                      <tr key={p.id}>
                        <td>
                          <Link href={`/admin/products/${p.id}`}>{p.sku}</Link>
                        </td>
                        <td>{name}</td>
                        <td>
                          <span
                            className={
                              p.googleShopping ? styles.active : styles.paused
                            }
                          >
                            {p.googleShopping
                              ? t.shopping.included
                              : t.shopping.excluded}
                          </span>
                        </td>
                        <td>
                          <form action={setProductGoogleShoppingAction}>
                            <input type="hidden" name="id" value={p.id} />
                            <input type="hidden" name="q" value={query} />
                            <input
                              type="hidden"
                              name="include"
                              value={p.googleShopping ? "0" : "1"}
                            />
                            <button
                              type="submit"
                              className="admin-btn secondary"
                            >
                              {p.googleShopping
                                ? t.shopping.exclude
                                : t.shopping.include}
                            </button>
                          </form>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className={styles.help}>{u.empty}</p>
          )}
        </section>
      </div>
    </AdminShell>
  );
}

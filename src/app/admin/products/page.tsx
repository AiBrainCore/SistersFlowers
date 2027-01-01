import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { AdminShell } from "@/app/admin/_shell";
import { CatalogAiSummary } from "@/app/admin/products/catalog-ai-panel";
import {
  deleteProductAction,
  quickSaveProductCityPricesAction,
} from "@/app/admin/actions";
import { AdminScrollToProduct } from "@/components/admin/admin-scroll-to-product";
import { listAdminProducts } from "@/lib/products";
import { listCitiesForPricing } from "@/lib/product-city";
import { getAdminT } from "@/lib/admin-locale";
import { PRODUCT_SIZES, productUsesSizeLadder } from "@/lib/product-sizes";
import { getProductType, isProductTypeSlug, PRODUCT_TYPES } from "@/lib/product-types";
import { localizedName, pickLocaleText } from "@/lib/locale-text";
import { adminProductPage, ADMIN_PRODUCTS_PAGE_SIZE } from "@/lib/admin-product-pagination";
import { requireStaff } from "@/lib/admin-auth";

function fold(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

/** Flag obvious size ladder typos so staff can spot them in the list. */
function priceAnomaly(
  product: {
    price?: number;
    sizePrices?: { sm?: number | null; md?: number | null; lg?: number | null };
  },
  usesLadder: boolean,
): string | null {
  if (usesLadder) {
    const sm = product.sizePrices?.sm ?? 0;
    const md = product.sizePrices?.md ?? 0;
    const lg = product.sizePrices?.lg ?? 0;
    if (lg > 0 && md > 0 && lg < md * 0.5) return "L < M";
    if (md > 0 && sm > 0 && md < sm * 0.5) return "M < S";
    if (md >= 5_000_000 || lg >= 5_000_000) return "price too high?";
    return null;
  }
  return null;
}

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams?: Promise<{
    saved?: string;
    q?: string;
    status?: string;
    type?: string;
    error?: string;
    focus?: string;
    page?: string;
  }>;
}) {
  await requireStaff({ minRole: "manager", pathname: "/admin/products" });
  const [products, cities, { locale, t }] = await Promise.all([
    listAdminProducts(),
    listCitiesForPricing(),
    getAdminT(),
  ]);
  const sp = (await searchParams) || {};
  const q = (sp.q || "").trim();
  const status = (sp.status || "all").trim() || "all";
  const typeRaw = (sp.type || "all").trim() || "all";
  const typeFilter = isProductTypeSlug(typeRaw) ? typeRaw : "all";
  const qFold = fold(q);

  const filtered = products.filter((product) => {
    if (status === "published" && !product.published) return false;
    if (status === "hidden" && product.published) return false;
    if (
      typeFilter !== "all" &&
      (product.productType || "bouquet") !== typeFilter
    ) {
      return false;
    }
    if (!qFold) return true;
    const hay = fold(
      [
        product.names.en,
        product.names.vi,
        product.slug,
        product.sku || "",
        product.tags.en,
        product.tags.vi,
        product.productType || "",
      ].join(" "),
    );
    return hay.includes(qFold);
  });
  const { page, pages, offset } = adminProductPage(filtered.length, sp.page);
  const visible = filtered.slice(offset, offset + ADMIN_PRODUCTS_PAGE_SIZE);
  const pageHref = (nextPage: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status !== "all") params.set("status", status);
    if (typeFilter !== "all") params.set("type", typeFilter);
    if (nextPage > 1) params.set("page", String(nextPage));
    const query = params.toString();
    return `/admin/products${query ? `?${query}` : ""}`;
  };

  const countLabel = t.products.countShowing
    .replace("{shown}", String(visible.length))
    .replace("{total}", String(products.length));

  return (
    <AdminShell
      title={t.products.title}
      section="products"
      actions={
        <Link href="/admin/products/new" className="admin-btn">
          {t.products.add}
        </Link>
      }
    >
      <Suspense fallback={null}>
        <AdminScrollToProduct />
      </Suspense>
      {sp.saved ? (
        <p className="admin-products-saved" role="status">{t.common.saved}</p>
      ) : null}
      {sp.error === "price" ? (
        <p className="admin-products-saved" role="alert">{t.products.priceError}</p>
      ) : null}

      <CatalogAiSummary t={t} />

      <form method="get" className="admin-products-filters">
        <label className="admin-filter-field">
          <span>{t.products.filterSearch}</span>
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder={t.products.filterSearchPlaceholder}
          />
        </label>
        <label className="admin-filter-field">
          <span>{t.products.filterStatus}</span>
          <select name="status" defaultValue={status}>
            <option value="all">{t.products.filterAll}</option>
            <option value="published">{t.common.published}</option>
            <option value="hidden">{t.common.hidden}</option>
          </select>
        </label>
        <label className="admin-filter-field">
          <span>{t.products.filterType}</span>
          <select name="type" defaultValue={typeFilter}>
            <option value="all">{t.products.bulkTypeAll}</option>
            {PRODUCT_TYPES.map((row) => (
              <option key={row.slug} value={row.slug}>
                {locale === "vi" ? row.nameVi : row.nameEn}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="admin-btn secondary admin-btn-sm">
          {t.products.filterApply}
        </button>
        {q || status !== "all" || typeFilter !== "all" ? (
          <Link href="/admin/products" className="admin-btn secondary admin-btn-sm">
            {t.products.filterClear}
          </Link>
        ) : null}
        <div className="admin-products-summary">
          <p className="admin-products-count">{countLabel}</p>
          <details className="admin-help">
            <summary aria-label={t.products.pricingHelp} title={t.products.pricingHelp}>?</summary>
            <p>{t.products.listPricingHint}</p>
          </details>
        </div>
      </form>

      <div className="admin-products-list">
        {filtered.length === 0 ? (
          <p className="admin-products-empty">{t.products.filterEmpty}</p>
        ) : null}

        {visible.map((product, index) => {
          const stockBySlug = new Map(
            (product.cityStock || []).map((row) => [row.citySlug, row]),
          );
          // After delete, scroll to the next row (or previous if this was last).
          const focusAfter =
            visible[index + 1]?.id || visible[index - 1]?.id || "";
          const usesLadder = productUsesSizeLadder(product.productType);
          const anomaly = priceAnomaly(product, usesLadder);
          return (
            <article
              key={product.id}
              id={`product-${product.id}`}
              className={`admin-product-row${anomaly ? " admin-product-row-warn" : ""}`}
            >
              <div className="admin-product-row-body">
                <span
                  className="admin-product-index"
                  title={`${offset + index + 1} / ${filtered.length}`}
                  aria-label={`${offset + index + 1} / ${filtered.length}`}
                >
                  {offset + index + 1}
                </span>
                <div className="admin-product-thumb">
                  <Image
                    src={product.image}
                    alt=""
                    fill
                    className="object-cover"
                    sizes="(max-width: 900px) 72px, 200px"
                    unoptimized
                  />
                </div>
                <div className="admin-product-main">
              <div className="admin-product-row-top">
                <div className="admin-product-meta">
                  <strong>
                    {pickLocaleText(product.names, locale)}
                  </strong>
                  <span>
                    {product.names.en}
                  </span>
                  <span className="admin-product-slug">
                    {(() => {
                      const typeMeta = getProductType(product.productType || "bouquet");
                      return localizedName(typeMeta, locale);
                    })()}
                    {" · "}
                    <span className="admin-product-sku">
                      {t.products.skuShort} {product.sku || "—"}
                    </span>
                    {" · "}
                    {product.published
                      ? t.common.published
                      : t.common.hidden}
                    {anomaly ? (
                      <>
                        {" · "}
                        <span className="admin-product-price-warn" title={anomaly}>
                          {t.products.priceWarn}
                        </span>
                      </>
                    ) : null}
                  </span>
                </div>
                <div className="admin-product-actions">
                  <a
                    href={`/${locale}/shop/${product.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="admin-btn secondary admin-btn-sm"
                  >
                    {t.common.openShop}
                  </a>
                  <Link
                    href={(() => {
                      const p = new URLSearchParams({
                        ...(q ? { returnQ: q } : {}),
                        ...(status !== "all" ? { returnStatus: status } : {}),
                        ...(typeFilter !== "all"
                          ? { returnType: typeFilter }
                          : {}),
                        ...(page > 1 ? { returnPage: String(page) } : {}),
                      });
                      const qs = p.toString();
                      return `/admin/products/${product.id}${qs ? `?${qs}` : ""}`;
                    })()}
                    className="admin-btn secondary admin-btn-sm"
                  >
                    {t.common.edit}
                  </Link>
                  <form action={deleteProductAction}>
                    <input type="hidden" name="id" value={product.id} />
                    <input type="hidden" name="returnQ" value={q} />
                    <input type="hidden" name="returnStatus" value={status} />
                    <input type="hidden" name="returnType" value={typeFilter} />
                    <input type="hidden" name="returnPage" value={page} />
                    <input type="hidden" name="focusAfter" value={focusAfter} />
                    <button
                      type="submit"
                      className="admin-btn secondary admin-btn-sm"
                    >
                      {t.common.delete}
                    </button>
                  </form>
                </div>
              </div>

              <form
                action={quickSaveProductCityPricesAction}
                className="admin-product-prices"
              >
                <input type="hidden" name="id" value={product.id} />
                <input type="hidden" name="returnQ" value={q} />
                <input type="hidden" name="returnStatus" value={status} />
                <input type="hidden" name="returnType" value={typeFilter} />
                <input type="hidden" name="returnPage" value={page} />

                {usesLadder ? (
                <>
                <input type="hidden" name="price" value={product.price} />
                <div className="admin-size-grid">
                  {PRODUCT_SIZES.map((size) => {
                    const sale = product.sizePrices?.[size.id] ?? "";
                    const saleName =
                      size.id === "sm"
                        ? "priceSm"
                        : size.id === "md"
                          ? "priceMd"
                          : "priceLg";
                    return (
                      <div key={size.id} className="admin-size-cell">
                        <div className="admin-price-label">
                          <span>
                            {size.short}
                            <span className="admin-size-sub">
                              {" "}
                              · {locale === "vi" ? size.labelVi : size.labelEn}
                            </span>
                          </span>
                        </div>
                        <div className="admin-size-inputs">
                          <label className="admin-price-field">
                            <span>{t.products.priceShort}</span>
                            <input
                              name={saleName}
                              type="number"
                              min={0}
                              step={1000}
                              defaultValue={sale === null ? "" : sale}
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
                </>
                ) : (
                <div className="admin-size-grid">
                  <div className="admin-size-cell">
                    <div className="admin-price-label">
                      <span>{t.products.singlePrice}</span>
                    </div>
                    <div className="admin-size-inputs">
                      <label className="admin-price-field">
                        <span>{t.products.priceShort}</span>
                        <input
                          name="price"
                          type="number"
                          min={0}
                          step={1000}
                          defaultValue={product.price}
                          required
                        />
                      </label>
                    </div>
                  </div>
                </div>
                )}

                <div className="admin-city-sell-row">
                  {cities.map((city) => {
                    const stock = stockBySlug.get(city.slug);
                    const cityName =
                      locale === "vi" ? city.nameVi : city.nameEn;
                    return (
                      <label key={city.slug} className="admin-sell-chip">
                        <input
                          type="checkbox"
                          name={`cityAvailable_${city.slug}`}
                          defaultChecked={stock?.available ?? true}
                        />
                        <span>
                          {cityName} · {t.products.sellShort}
                        </span>
                      </label>
                    );
                  })}
                </div>

                <button type="submit" className="admin-btn admin-btn-sm">
                  {t.common.save}
                </button>
              </form>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      {pages > 1 ? (
        <nav className="admin-products-pagination" aria-label={t.products.pagination}>
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className="admin-btn secondary admin-btn-sm">
              {t.products.previousPage}
            </Link>
          ) : null}
          <span>{t.products.pageCount.replace("{page}", String(page)).replace("{pages}", String(pages))}</span>
          {page < pages ? (
            <Link href={pageHref(page + 1)} className="admin-btn secondary admin-btn-sm">
              {t.products.nextPage}
            </Link>
          ) : null}
        </nav>
      ) : null}
    </AdminShell>
  );
}

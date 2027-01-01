"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { saveProductAction } from "@/app/admin/actions";
import type { Product } from "@/data/products";
import type { AdminDictionary, AdminLocale } from "@/i18n/admin-dictionaries";
import type { CategoryPublic } from "@/lib/categories";
import type { AttributePublic } from "@/lib/catalog-attributes";
import type { CityPriceSlug } from "@/lib/product-city";
import { PRODUCT_SIZES, productUsesSizeLadder } from "@/lib/product-sizes";
import { PRODUCT_TYPES } from "@/lib/product-types";

type PricingCity = {
  slug: CityPriceSlug | string;
  nameEn: string;
  nameVi: string;
};

const LOCALES = ["en", "vi", "ru", "ko", "zh"] as const;
const LOCALE_CODE = {
  en: "EN",
  vi: "VI",
  ru: "RU",
  ko: "KO",
  zh: "ZH",
} as const;
const FIELD_SUFFIX = {
  en: "En",
  vi: "Vi",
  ru: "Ru",
  ko: "Ko",
  zh: "Zh",
} as const;

export function ProductForm({
  product,
  t,
  locale,
  categories,
  cities,
  attributes = [],
  returnQ = "",
  returnStatus = "all",
  returnType = "all",
  returnPage = "",
  aiSnapshot,
}: {
  product?: Product;
  t: AdminDictionary;
  locale: AdminLocale;
  categories: CategoryPublic[];
  cities: PricingCity[];
  attributes?: AttributePublic[];
  returnQ?: string;
  returnStatus?: string;
  returnType?: string;
  returnPage?: string;
  aiSnapshot?: string;
}) {
  const [productType, setProductType] = useState(
    product?.productType || "bouquet",
  );
  const usesLadder = productUsesSizeLadder(productType);
  const selected = new Set((product?.categories || []).map((c) => c.id));
  const selectedAttrs = new Set(
    (product?.attributes || []).map((a) => a.slug),
  );
  const stockBySlug = new Map(
    (product?.cityStock || []).map((row) => [row.citySlug, row]),
  );
  const sizeField = (id: string) =>
    id === "sm" ? "priceSm" : id === "md" ? "priceMd" : "priceLg";
  const label = (en: string, vi: string) => (locale === "vi" ? vi : en);
  const cityLabel = (city: PricingCity) => label(city.nameEn, city.nameVi);

  const aiManaged = !product || Boolean(aiSnapshot);
  const tagDefaults = {
    en: aiManaged ? "" : "Wrapped bouquet",
    vi: aiManaged ? "" : "Bó hoa gói giấy",
    ru: "",
    ko: "",
    zh: "",
  } as const;

  const listParams = new URLSearchParams();
  if (returnQ.trim()) listParams.set("q", returnQ.trim());
  if (returnStatus && returnStatus !== "all") {
    listParams.set("status", returnStatus);
  }
  if (returnType && returnType !== "all") listParams.set("type", returnType);
  if (Number.isSafeInteger(Number(returnPage)) && Number(returnPage) > 1) {
    listParams.set("page", returnPage);
  }
  if (product?.id) listParams.set("focus", product.id);
  const listHref = `/admin/products${listParams.toString() ? `?${listParams}` : ""}`;

  return (
    <form
      action={saveProductAction}
      className="admin-card admin-product-form"
      encType="multipart/form-data"
    >
      {product?.id ? <input type="hidden" name="id" value={product.id} /> : null}
      {aiSnapshot ? <input type="hidden" name="aiSnapshot" value={aiSnapshot} /> : null}
      <input type="hidden" name="returnQ" value={returnQ} />
      <input type="hidden" name="returnStatus" value={returnStatus} />
      <input type="hidden" name="returnType" value={returnType} />
      <input type="hidden" name="returnPage" value={returnPage} />

      {/* 1 — Identity + price + cities */}
      <section className="admin-product-block">
        <h2 className="admin-product-block-title">
          {t.products.identityBlockTitle}
        </h2>
        <div className="admin-grid-3 admin-product-tight-grid">
          <label className="admin-field">
            <span>{t.products.sku}</span>
            <input
              name="sku"
              defaultValue={product?.sku || ""}
              placeholder={t.products.skuPlaceholder}
              autoCapitalize="characters"
              spellCheck={false}
            />
          </label>
          <label className="admin-field">
            <span>{t.products.productType}</span>
            <select
              name="productType"
              value={productType}
              onChange={(e) => setProductType(e.target.value)}
            >
              {PRODUCT_TYPES.map((row) => (
                <option key={row.slug} value={row.slug}>
                  {locale === "vi" ? row.nameVi : row.nameEn}
                </option>
              ))}
            </select>
          </label>
          <label className="admin-field">
            <span>{t.common.slug}</span>
            <input
              name="slug"
              defaultValue={product?.slug}
              placeholder={t.products.slugPlaceholder}
            />
          </label>
        </div>

        <div className="admin-product-price-inline">
          <span className="admin-product-inline-label">
            {t.products.priceCitiesTitle}
          </span>
          {usesLadder ? (
            <>
              <input
                type="hidden"
                name="price"
                defaultValue={product?.price ?? 450000}
              />
              {PRODUCT_SIZES.map((size) => {
                const field = sizeField(size.id);
                const baseVal = product?.sizePrices?.[size.id] ?? "";
                return (
                  <label key={size.id} className="admin-price-inline-cell">
                    <span>{size.short}</span>
                    <input
                      name={field}
                      type="number"
                      min={0}
                      step={1000}
                      placeholder="—"
                      defaultValue={baseVal === null ? "" : baseVal}
                    />
                  </label>
                );
              })}
            </>
          ) : (
            <label className="admin-price-inline-cell admin-price-inline-fixed">
              <span>{t.products.priceShort}</span>
              <input
                name="price"
                type="number"
                min={0}
                step={1000}
                required
                defaultValue={product?.price ?? 600000}
              />
            </label>
          )}
          <div className="admin-city-sell-row admin-city-sell-inline-end">
            {cities.map((city) => {
              const stock = stockBySlug.get(city.slug);
              return (
                <label key={city.slug} className="admin-sell-chip">
                  <input
                    type="checkbox"
                    name={`cityAvailable_${city.slug}`}
                    defaultChecked={stock?.available ?? true}
                  />
                  <span>{cityLabel(city)}</span>
                </label>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2 — Texts: one language per row, top → bottom (scales to more locales) */}
      <section className="admin-product-block">
        <h2 className="admin-product-block-title">
          {t.products.copyBlockTitle}
        </h2>
        {aiManaged ? <p className="admin-products-hint">{t.products.ai.copyHint}</p> : null}

        <div className="admin-locale-stack">
          {LOCALES.map((loc) => (
            <div key={loc} className="admin-locale-row">
              <div className="admin-locale-row-code" aria-hidden="true">
                {LOCALE_CODE[loc]}
              </div>
              <div className="admin-locale-row-body">
                <div className="admin-locale-pair">
                  <label className="admin-field">
                    <span>{t.products.nameShort}</span>
                    <input
                      name={`name${FIELD_SUFFIX[loc]}`}
                      required={loc === "en" || loc === "vi"}
                      defaultValue={product?.names[loc] || ""}
                    />
                  </label>
                  <label className="admin-field">
                    <span>{t.products.tagShort}</span>
                    <input
                      name={`tag${FIELD_SUFFIX[loc]}`}
                      defaultValue={product?.tags[loc] || tagDefaults[loc]}
                    />
                  </label>
                </div>
                <div className="admin-locale-pair">
                  <label className="admin-field">
                    <span>{t.products.blurbShort}</span>
                    <textarea
                      name={`blurb${FIELD_SUFFIX[loc]}`}
                      rows={2}
                      defaultValue={product?.blurb[loc] || ""}
                    />
                  </label>
                  <label className="admin-field">
                    <span>{t.products.storyShort}</span>
                    <textarea
                      name={`story${FIELD_SUFFIX[loc]}`}
                      rows={2}
                      defaultValue={product?.story[loc] || ""}
                    />
                  </label>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3 — SEO: same vertical locale standard */}
      <section className="admin-product-block">
        <h2 className="admin-product-block-title">{t.products.seoBlockTitle}</h2>

        <div className="admin-locale-stack">
          {LOCALES.map((loc) => (
            <div key={loc} className="admin-locale-row">
              <div className="admin-locale-row-code" aria-hidden="true">
                {LOCALE_CODE[loc]}
              </div>
              <div className="admin-locale-row-body">
                <div className="admin-locale-pair">
                  <label className="admin-field">
                    <span>{t.products.seoTitleShort}</span>
                    <input
                      name={`seoTitle${FIELD_SUFFIX[loc]}`}
                      defaultValue={product?.seoTitle?.[loc] || ""}
                    />
                  </label>
                  <label className="admin-field">
                    <span>{t.products.imageAltShort}</span>
                    <input
                      name={`imageAlt${FIELD_SUFFIX[loc]}`}
                      defaultValue={product?.imageAlt?.[loc] || ""}
                    />
                  </label>
                </div>
                <label className="admin-field">
                  <span>{t.products.seoDescShort}</span>
                  <textarea
                    name={`seoDescription${FIELD_SUFFIX[loc]}`}
                    rows={2}
                    defaultValue={product?.seoDescription?.[loc] || ""}
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4 — Assignments + photo + publish */}
      <section className="admin-product-block">
        <h2 className="admin-product-block-title">
          {t.products.assignBlockTitle}
        </h2>

        <div className="admin-grid-2 admin-product-tight-grid">
          <label className="admin-field">
            <span>{t.products.accent}</span>
            <select name="accent" defaultValue={product?.accent ?? "rose"}>
              <option value="rose">rose</option>
              <option value="blush">blush</option>
              <option value="ivory">ivory</option>
              <option value="sage">sage</option>
            </select>
          </label>
          <label className="admin-field">
            <span>{t.products.sortOrder}</span>
            <input
              name="sortOrder"
              type="number"
              defaultValue={product?.sortOrder ?? 0}
            />
          </label>
        </div>

        <p className="admin-product-subhead">{t.products.occasionsShort}</p>
        <div className="admin-pill-checks">
          {categories.map((cat) => (
            <label key={cat.id} className="admin-pill-check">
              <input
                type="checkbox"
                name="categoryIds"
                value={cat.id}
                defaultChecked={selected.has(cat.id)}
              />
              <span>{label(cat.nameEn, cat.nameVi)}</span>
            </label>
          ))}
        </div>

        {attributes.length ? (
          <>
            <p className="admin-product-subhead">
              {t.products.attributesShort}
              {product?.aiStatus ? ` · ${product.aiStatus}` : ""}
            </p>
            <div className="admin-pill-checks">
              {attributes.map((attr) => (
                <label key={attr.id} className="admin-pill-check">
                  <input
                    type="checkbox"
                    name="attributeIds"
                    value={attr.id}
                    defaultChecked={selectedAttrs.has(attr.slug)}
                  />
                  <span>
                    {attr.kind}: {label(attr.nameEn, attr.nameVi)}
                  </span>
                </label>
              ))}
            </div>
          </>
        ) : null}

        <div className="admin-product-publish-row">
          <label className="admin-field">
            <span>{t.products.photoShort}</span>
            <input
              name="image"
              type="file"
              required={!product}
              accept="image/jpeg,image/png,image/webp"
            />
            <p className="admin-field-hint">{t.products.photoHint}</p>
          </label>
          {product?.image ? (
            <div className="admin-product-thumb-preview">
              <Image
                src={product.image}
                alt=""
                fill
                className="object-cover"
                unoptimized
              />
            </div>
          ) : null}
        </div>

        <div className="admin-city-sell-row">
          <label className="admin-sell-chip">
            <input
              type="checkbox"
              name="contentLocked"
              defaultChecked={product?.contentLocked}
            />
            <span>{t.products.lockShort}</span>
          </label>
          <label className="admin-sell-chip">
            <input
              type="checkbox"
              name="published"
              defaultChecked={product?.published ?? true}
            />
            <span>{t.products.publishedShort}</span>
          </label>
          <label className="admin-sell-chip">
            <input
              type="checkbox"
              name="googleShopping"
              defaultChecked={product?.googleShopping ?? true}
            />
            <span>{t.products.shoppingShort}</span>
          </label>
        </div>
      </section>

      <div className="admin-product-actions">
        <button type="submit" className="admin-btn">
          {t.products.save}
        </button>
        {product?.slug ? (
          <a
            href={`/${locale}/shop/${product.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="admin-btn secondary"
          >
            {t.common.openShop}
          </a>
        ) : null}
        <Link href={listHref} className="admin-btn secondary">
          {t.common.backToList}
        </Link>
      </div>
    </form>
  );
}

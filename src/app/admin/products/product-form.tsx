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

  const nameLabels = {
    en: t.common.nameEn,
    vi: t.common.nameVi,
    ru: t.common.nameRu,
    ko: t.common.nameKo,
    zh: t.common.nameZh,
  } as const;
  const tagLabels = {
    en: t.products.tagEn,
    vi: t.products.tagVi,
    ru: t.products.tagRu,
    ko: t.products.tagKo,
    zh: t.products.tagZh,
  } as const;
  const tagDefaults = {
    en: "Wrapped bouquet",
    vi: "Bó hoa gói giấy",
    ru: "",
    ko: "",
    zh: "",
  } as const;
  const blurbLabels = {
    en: t.products.blurbEn,
    vi: t.products.blurbVi,
    ru: t.products.blurbRu,
    ko: t.products.blurbKo,
    zh: t.products.blurbZh,
  } as const;
  const storyLabels = {
    en: t.products.storyEn,
    vi: t.products.storyVi,
    ru: t.products.storyRu,
    ko: t.products.storyKo,
    zh: t.products.storyZh,
  } as const;
  const seoTitleLabels = {
    en: t.products.seoTitleEn,
    vi: t.products.seoTitleVi,
    ru: t.products.seoTitleRu,
    ko: t.products.seoTitleKo,
    zh: t.products.seoTitleZh,
  } as const;
  const seoDescLabels = {
    en: t.products.seoDescriptionEn,
    vi: t.products.seoDescriptionVi,
    ru: t.products.seoDescriptionRu,
    ko: t.products.seoDescriptionKo,
    zh: t.products.seoDescriptionZh,
  } as const;
  const imageAltLabels = {
    en: t.products.imageAltEn,
    vi: t.products.imageAltVi,
    ru: t.products.imageAltRu,
    ko: t.products.imageAltKo,
    zh: t.products.imageAltZh,
  } as const;
  const fieldSuffix = {
    en: "En",
    vi: "Vi",
    ru: "Ru",
    ko: "Ko",
    zh: "Zh",
  } as const;

  const listParams = new URLSearchParams();
  if (returnQ.trim()) listParams.set("q", returnQ.trim());
  if (returnStatus && returnStatus !== "all") {
    listParams.set("status", returnStatus);
  }
  if (returnType && returnType !== "all") listParams.set("type", returnType);
  if (product?.id) listParams.set("focus", product.id);
  const listHref = `/admin/products${listParams.toString() ? `?${listParams}` : ""}`;

  return (
    <form
      action={saveProductAction}
      className="admin-card admin-product-form"
      encType="multipart/form-data"
    >
      {product?.id ? <input type="hidden" name="id" value={product.id} /> : null}
      <input type="hidden" name="existingImage" value={product?.image || ""} />
      <input type="hidden" name="returnQ" value={returnQ} />
      <input type="hidden" name="returnStatus" value={returnStatus} />
      <input type="hidden" name="returnType" value={returnType} />

      {/* Name + Tag paired per locale */}
      <section className="admin-product-block">
        <h2 className="admin-product-block-title">{t.products.copyBlockTitle}</h2>
        <div className="admin-locale-pairs">
          {LOCALES.map((loc) => (
            <div key={loc} className="admin-locale-pair">
              <label className="admin-field">
                <span>{nameLabels[loc]}</span>
                <input
                  name={`name${fieldSuffix[loc]}`}
                  required={loc === "en" || loc === "vi"}
                  defaultValue={product?.names[loc] || ""}
                />
              </label>
              <label className="admin-field">
                <span>{tagLabels[loc]}</span>
                <input
                  name={`tag${fieldSuffix[loc]}`}
                  defaultValue={product?.tags[loc] || tagDefaults[loc]}
                />
              </label>
            </div>
          ))}
        </div>
      </section>

      {/* Identity */}
      <section className="admin-product-block">
        <h2 className="admin-product-block-title">{t.products.identityBlockTitle}</h2>
        <div className="admin-grid-3">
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
        <p className="admin-field-hint">{t.products.skuHint}</p>
      </section>

      {/* Price + city sell — one compact block */}
      <section className="admin-product-block admin-product-price-block">
        <h2 className="admin-product-block-title">{t.products.priceCitiesTitle}</h2>
        <p className="admin-field-hint">
          {usesLadder ? t.products.basePriceHint : t.products.singlePriceHint}
        </p>

        {usesLadder ? (
          <>
            <input
              type="hidden"
              name="price"
              defaultValue={product?.price ?? 450000}
            />
            <div className="admin-price-size-row">
              {PRODUCT_SIZES.map((size) => {
                const field = sizeField(size.id);
                const baseVal = product?.sizePrices?.[size.id] ?? "";
                return (
                  <label key={size.id} className="admin-field admin-price-size-cell">
                    <span>
                      {size.short} ·{" "}
                      {locale === "vi" ? size.labelVi : size.labelEn}
                    </span>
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
            </div>
          </>
        ) : (
          <label className="admin-field admin-price-fixed">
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

        <div className="admin-city-sell-row admin-city-sell-row-inline">
          {cities.map((city) => {
            const stock = stockBySlug.get(city.slug);
            return (
              <label key={city.slug} className="admin-sell-chip">
                <input
                  type="checkbox"
                  name={`cityAvailable_${city.slug}`}
                  defaultChecked={stock?.available ?? true}
                />
                <span>
                  {cityLabel(city)} · {t.products.sellShort}
                </span>
              </label>
            );
          })}
        </div>
      </section>

      <section className="admin-product-block">
        <h2 className="admin-product-block-title">{t.products.shopMetaTitle}</h2>
        <div className="admin-grid-2">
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

        <p className="admin-product-subhead">{t.products.categories}</p>
        <p className="admin-field-hint">{t.products.categoriesHint}</p>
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
      </section>

      {/* Blurb + story: EN/VI pair rows, then other locales */}
      <section className="admin-product-block">
        <h2 className="admin-product-block-title">{t.products.copyLongTitle}</h2>
        <div className="admin-locale-pairs">
          {LOCALES.map((loc) => (
            <div
              key={loc}
              className="admin-locale-pair admin-locale-pair-stack"
            >
              <label className="admin-field">
                <span>{blurbLabels[loc]}</span>
                <textarea
                  name={`blurb${fieldSuffix[loc]}`}
                  rows={2}
                  defaultValue={product?.blurb[loc] || ""}
                />
              </label>
              <label className="admin-field">
                <span>{storyLabels[loc]}</span>
                <textarea
                  name={`story${fieldSuffix[loc]}`}
                  rows={3}
                  defaultValue={product?.story[loc] || ""}
                />
              </label>
            </div>
          ))}
        </div>
      </section>

      <section className="admin-product-block">
        <h2 className="admin-product-block-title">SEO</h2>
        <div className="admin-locale-pairs">
          {LOCALES.map((loc) => (
            <div
              key={loc}
              className="admin-locale-pair admin-locale-pair-stack"
            >
              <label className="admin-field">
                <span>{seoTitleLabels[loc]}</span>
                <input
                  name={`seoTitle${fieldSuffix[loc]}`}
                  defaultValue={product?.seoTitle?.[loc] || ""}
                />
              </label>
              <label className="admin-field">
                <span>{seoDescLabels[loc]}</span>
                <textarea
                  name={`seoDescription${fieldSuffix[loc]}`}
                  rows={2}
                  defaultValue={product?.seoDescription?.[loc] || ""}
                />
              </label>
              <label className="admin-field">
                <span>{imageAltLabels[loc]}</span>
                <input
                  name={`imageAlt${fieldSuffix[loc]}`}
                  defaultValue={product?.imageAlt?.[loc] || ""}
                />
              </label>
            </div>
          ))}
        </div>
      </section>

      {attributes.length ? (
        <section className="admin-product-block">
          <h2 className="admin-product-block-title">{t.products.attributes}</h2>
          <p className="admin-field-hint">
            {t.products.attributesHint}
            {product?.aiStatus
              ? ` · ${t.products.aiStatus}: ${product.aiStatus}`
              : ""}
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
        </section>
      ) : null}

      <section className="admin-product-block admin-product-publish-block">
        <div className="admin-product-publish-row">
          <label className="admin-field">
            <span>{t.products.photo}</span>
            <input
              name="image"
              type="file"
              accept="image/jpeg,image/png,image/webp"
            />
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
        <div className="admin-city-sell-row admin-city-sell-row-inline">
          <label className="admin-sell-chip">
            <input
              type="checkbox"
              name="contentLocked"
              defaultChecked={product?.contentLocked}
            />
            <span>{t.products.contentLocked}</span>
          </label>
          <label className="admin-sell-chip">
            <input
              type="checkbox"
              name="published"
              defaultChecked={product?.published ?? true}
            />
            <span>{t.products.publishedShop}</span>
          </label>
          <label className="admin-sell-chip">
            <input
              type="checkbox"
              name="googleShopping"
              defaultChecked={product?.googleShopping ?? true}
            />
            <span>{t.products.googleShopping}</span>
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

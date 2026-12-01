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
import { useSaleRegularPair } from "@/components/admin/admin-sale-regular-pair";
import { PRODUCT_SIZES, productUsesSizeLadder } from "@/lib/product-sizes";
import { PRODUCT_TYPES } from "@/lib/product-types";

type PricingCity = {
  slug: CityPriceSlug | string;
  nameEn: string;
  nameVi: string;
};

function LadderSizePriceCells({
  saleName,
  regularName,
  saleDefault,
  regularDefault,
}: {
  saleName: string;
  regularName: string;
  saleDefault: string | number;
  regularDefault: string | number;
}) {
  const { sale, regular, onSaleChange, onRegularChange } = useSaleRegularPair(
    saleDefault,
    regularDefault,
  );
  return (
    <>
      <td>
        <input
          name={saleName}
          type="number"
          min={0}
          step={1000}
          placeholder="—"
          value={sale}
          onChange={(e) => onSaleChange(e.target.value)}
          style={{ width: "100%", minWidth: 96 }}
        />
      </td>
      <td>
        <input
          name={regularName}
          type="number"
          min={0}
          step={1000}
          placeholder="—"
          value={regular}
          onChange={(e) => onRegularChange(e.target.value)}
          style={{ width: "100%", minWidth: 96 }}
          className="admin-input-was"
        />
      </td>
    </>
  );
}

function FixedSaleRegularFields({
  t,
  saleDefault,
  regularDefault,
}: {
  t: AdminDictionary;
  saleDefault: number;
  regularDefault: string | number;
}) {
  const { sale, regular, onSaleChange, onRegularChange } = useSaleRegularPair(
    saleDefault,
    regularDefault,
  );
  return (
    <div className="admin-grid-2">
      <label className="admin-field">
        <span>{t.products.saleShort}</span>
        <input
          name="price"
          type="number"
          min={0}
          step={1000}
          required
          value={sale}
          onChange={(e) => onSaleChange(e.target.value)}
        />
      </label>
      <label className="admin-field">
        <span>{t.products.wasShort}</span>
        <input
          name="compareAtPrice"
          type="number"
          min={0}
          step={1000}
          placeholder="—"
          value={regular}
          onChange={(e) => onRegularChange(e.target.value)}
          className="admin-input-was"
        />
      </label>
    </div>
  );
}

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

  const listParams = new URLSearchParams();
  if (returnQ.trim()) listParams.set("q", returnQ.trim());
  if (returnStatus && returnStatus !== "all") {
    listParams.set("status", returnStatus);
  }
  if (returnType && returnType !== "all") listParams.set("type", returnType);
  if (product?.id) listParams.set("focus", product.id);
  const listHref = `/admin/products${listParams.toString() ? `?${listParams}` : ""}`;

  return (
    <form action={saveProductAction} className="admin-card" encType="multipart/form-data">
      {product?.id ? <input type="hidden" name="id" value={product.id} /> : null}
      <input type="hidden" name="existingImage" value={product?.image || ""} />
      <input type="hidden" name="returnQ" value={returnQ} />
      <input type="hidden" name="returnStatus" value={returnStatus} />
      <input type="hidden" name="returnType" value={returnType} />

      <div className="admin-grid-2">
        <label className="admin-field">
          <span>{t.common.nameEn}</span>
          <input name="nameEn" required defaultValue={product?.names.en} />
        </label>
        <label className="admin-field">
          <span>{t.common.nameVi}</span>
          <input name="nameVi" required defaultValue={product?.names.vi} />
        </label>
        <label className="admin-field">
          <span>{t.common.nameRu}</span>
          <input name="nameRu" defaultValue={product?.names.ru || ""} />
        </label>
        <label className="admin-field">
          <span>{t.common.nameKo}</span>
          <input name="nameKo" defaultValue={product?.names.ko || ""} />
        </label>
        <label className="admin-field">
          <span>{t.common.nameZh}</span>
          <input name="nameZh" defaultValue={product?.names.zh || ""} />
        </label>
      </div>

      <div className="admin-grid-2">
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
      </div>
      <p className="admin-field-hint">{t.products.skuHint}</p>
      <div className="admin-grid-2">
        <label className="admin-field">
          <span>{t.common.slug}</span>
          <input
            name="slug"
            defaultValue={product?.slug}
            placeholder={t.products.slugPlaceholder}
          />
        </label>
      </div>
      <p style={{ fontSize: 13, opacity: 0.7, marginTop: -6, marginBottom: 14 }}>
        {usesLadder ? t.products.basePriceHint : t.products.singlePriceHint}
      </p>

      {usesLadder ? (
      <fieldset className="admin-section" style={{ marginBottom: 16 }}>
        <legend style={{ fontSize: 12, letterSpacing: "0.08em", textTransform: "uppercase", opacity: 0.7, marginBottom: 8 }}>
          {t.products.sizePricing}
        </legend>
        <p style={{ fontSize: 13, opacity: 0.7, marginTop: 0, marginBottom: 12 }}>
          {t.products.sizePricingHint}
        </p>
        <input
          type="hidden"
          name="price"
          defaultValue={product?.price ?? 450000}
        />
        <div style={{ overflowX: "auto" }}>
          <table className="admin-table" style={{ minWidth: 640 }}>
            <thead>
              <tr>
                <th>{t.products.sizeCol}</th>
                <th>{t.products.saleShort}</th>
                <th>{t.products.wasShort}</th>
                {cities.map((city) => (
                  <th key={city.slug}>{cityLabel(city)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PRODUCT_SIZES.map((size) => {
                const field = sizeField(size.id);
                const compareField =
                  size.id === "sm"
                    ? "compareAtSm"
                    : size.id === "md"
                      ? "compareAtMd"
                      : "compareAtLg";
                const baseVal = product?.sizePrices?.[size.id] ?? "";
                const wasRaw = product?.compareAtPrices?.[size.id];
                const wasVal =
                  wasRaw != null && wasRaw > 0
                    ? wasRaw
                    : baseVal !== "" && Number(baseVal) > 0
                      ? baseVal
                      : "";
                const cityKey =
                  size.id === "sm" ? "Sm" : size.id === "md" ? "Md" : "Lg";
                return (
                  <tr key={size.id}>
                    <td>
                      <strong>
                        {size.short} ·{" "}
                        {locale === "vi" ? size.labelVi : size.labelEn}
                      </strong>
                    </td>
                    <LadderSizePriceCells
                      saleName={field}
                      regularName={compareField}
                      saleDefault={baseVal === null ? "" : baseVal}
                      regularDefault={wasVal === null ? "" : wasVal}
                    />
                    {cities.map((city) => {
                      const stock = stockBySlug.get(city.slug);
                      const cityVal = stock?.sizePrices?.[size.id] ?? "";
                      return (
                        <td key={city.slug}>
                          <input
                            name={`cityPrice${cityKey}_${city.slug}`}
                            type="number"
                            min={0}
                            step={1000}
                            placeholder={t.products.sameAsBase}
                            defaultValue={cityVal === null ? "" : cityVal}
                            style={{ width: "100%", minWidth: 96 }}
                          />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div
          style={{
            marginTop: 14,
            display: "flex",
            flexWrap: "wrap",
            gap: 16,
          }}
        >
          {cities.map((city) => {
            const stock = stockBySlug.get(city.slug);
            return (
              <label
                key={city.slug}
                className="admin-field"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  marginBottom: 0,
                }}
              >
                <input
                  type="checkbox"
                  name={`cityAvailable_${city.slug}`}
                  defaultChecked={stock?.available ?? true}
                  style={{ width: "auto" }}
                />
                <span style={{ margin: 0 }}>
                  {t.products.cityAvailable}: {cityLabel(city)}
                </span>
              </label>
            );
          })}
        </div>
        <p style={{ fontSize: 12, opacity: 0.65, marginTop: 10, marginBottom: 0 }}>
          {t.products.cityPricingHint}
        </p>
      </fieldset>
      ) : (
      <fieldset className="admin-section" style={{ marginBottom: 16 }}>
        <legend style={{ fontSize: 12, letterSpacing: "0.08em", textTransform: "uppercase", opacity: 0.7, marginBottom: 8 }}>
          {t.products.singlePrice}
        </legend>
        <p style={{ fontSize: 13, opacity: 0.7, marginTop: 0, marginBottom: 12 }}>
          {t.products.singlePriceHint}
        </p>
        <FixedSaleRegularFields
          t={t}
          saleDefault={product?.price ?? 600000}
          regularDefault={
            product?.compareAtPrice != null && product.compareAtPrice > 0
              ? product.compareAtPrice
              : product?.price ?? 600000
          }
        />
        <div style={{ overflowX: "auto", marginTop: 14 }}>
          <table className="admin-table" style={{ minWidth: 420 }}>
            <thead>
              <tr>
                <th>{t.products.cityPricing}</th>
                <th>{t.products.saleShort}</th>
                <th>{t.products.sellShort}</th>
              </tr>
            </thead>
            <tbody>
              {cities.map((city) => {
                const stock = stockBySlug.get(city.slug);
                return (
                  <tr key={city.slug}>
                    <td>
                      <strong>{cityLabel(city)}</strong>
                    </td>
                    <td>
                      <input
                        name={`cityPrice_${city.slug}`}
                        type="number"
                        min={0}
                        step={1000}
                        placeholder={t.products.sameAsBase}
                        defaultValue={stock?.priceOverride ?? ""}
                        style={{ width: "100%", minWidth: 96 }}
                      />
                    </td>
                    <td>
                      <label className="admin-sell-chip">
                        <input
                          type="checkbox"
                          name={`cityAvailable_${city.slug}`}
                          defaultChecked={stock?.available ?? true}
                        />
                        <span>{t.products.sellShort}</span>
                      </label>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p style={{ fontSize: 12, opacity: 0.65, marginTop: 10, marginBottom: 0 }}>
          {t.products.cityFixedHint}
        </p>
      </fieldset>
      )}

      <div className="admin-grid-2">
        <label className="admin-field">
          <span>{t.products.tagEn}</span>
          <input name="tagEn" defaultValue={product?.tags.en ?? "Wrapped bouquet"} />
        </label>
        <label className="admin-field">
          <span>{t.products.tagVi}</span>
          <input name="tagVi" defaultValue={product?.tags.vi ?? "Bó hoa gói giấy"} />
        </label>
        <label className="admin-field">
          <span>{t.products.tagRu}</span>
          <input name="tagRu" defaultValue={product?.tags.ru || ""} />
        </label>
        <label className="admin-field">
          <span>{t.products.tagKo}</span>
          <input name="tagKo" defaultValue={product?.tags.ko || ""} />
        </label>
        <label className="admin-field">
          <span>{t.products.tagZh}</span>
          <input name="tagZh" defaultValue={product?.tags.zh || ""} />
        </label>
      </div>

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

      <fieldset style={{ marginBottom: 16, border: "none", padding: 0 }}>
        <legend style={{ fontSize: 12, letterSpacing: "0.08em", textTransform: "uppercase", opacity: 0.7, marginBottom: 8 }}>
          {t.products.categories}
        </legend>
        <p style={{ fontSize: 13, opacity: 0.7, marginTop: 0, marginBottom: 10 }}>
          {t.products.categoriesHint}
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          {categories.map((cat) => (
            <label
              key={cat.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: 13,
                border: "1px solid rgba(45,58,40,0.15)",
                borderRadius: 999,
                padding: "6px 12px",
              }}
            >
              <input
                type="checkbox"
                name="categoryIds"
                value={cat.id}
                defaultChecked={selected.has(cat.id)}
                style={{ width: "auto" }}
              />
              <span>{label(cat.nameEn, cat.nameVi)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className="admin-field">
        <span>{t.products.blurbEn}</span>
        <textarea name="blurbEn" rows={2} defaultValue={product?.blurb.en} />
      </label>
      <label className="admin-field">
        <span>{t.products.blurbVi}</span>
        <textarea name="blurbVi" rows={2} defaultValue={product?.blurb.vi} />
      </label>
      <label className="admin-field">
        <span>{t.products.blurbRu}</span>
        <textarea name="blurbRu" rows={2} defaultValue={product?.blurb.ru || ""} />
      </label>
      <label className="admin-field">
        <span>{t.products.blurbKo}</span>
        <textarea name="blurbKo" rows={2} defaultValue={product?.blurb.ko || ""} />
      </label>
      <label className="admin-field">
        <span>{t.products.blurbZh}</span>
        <textarea name="blurbZh" rows={2} defaultValue={product?.blurb.zh || ""} />
      </label>
      <label className="admin-field">
        <span>{t.products.storyEn}</span>
        <textarea name="storyEn" rows={4} defaultValue={product?.story.en} />
      </label>
      <label className="admin-field">
        <span>{t.products.storyVi}</span>
        <textarea name="storyVi" rows={4} defaultValue={product?.story.vi} />
      </label>
      <label className="admin-field">
        <span>{t.products.storyRu}</span>
        <textarea name="storyRu" rows={4} defaultValue={product?.story.ru || ""} />
      </label>
      <label className="admin-field">
        <span>{t.products.storyKo}</span>
        <textarea name="storyKo" rows={4} defaultValue={product?.story.ko || ""} />
      </label>
      <label className="admin-field">
        <span>{t.products.storyZh}</span>
        <textarea name="storyZh" rows={4} defaultValue={product?.story.zh || ""} />
      </label>

      <fieldset style={{ marginBottom: 16, border: "none", padding: 0 }}>
        <legend style={{ fontSize: 12, letterSpacing: "0.08em", textTransform: "uppercase", opacity: 0.7, marginBottom: 8 }}>
          SEO
        </legend>
        <div className="admin-grid-2">
          <label className="admin-field">
            <span>{t.products.seoTitleEn}</span>
            <input name="seoTitleEn" defaultValue={product?.seoTitle?.en || ""} />
          </label>
          <label className="admin-field">
            <span>{t.products.seoTitleVi}</span>
            <input name="seoTitleVi" defaultValue={product?.seoTitle?.vi || ""} />
          </label>
          <label className="admin-field">
            <span>{t.products.seoTitleRu}</span>
            <input name="seoTitleRu" defaultValue={product?.seoTitle?.ru || ""} />
          </label>
          <label className="admin-field">
            <span>{t.products.seoTitleKo}</span>
            <input name="seoTitleKo" defaultValue={product?.seoTitle?.ko || ""} />
          </label>
          <label className="admin-field">
            <span>{t.products.seoTitleZh}</span>
            <input name="seoTitleZh" defaultValue={product?.seoTitle?.zh || ""} />
          </label>
        </div>
        <label className="admin-field">
          <span>{t.products.seoDescriptionEn}</span>
          <textarea
            name="seoDescriptionEn"
            rows={2}
            defaultValue={product?.seoDescription?.en || ""}
          />
        </label>
        <label className="admin-field">
          <span>{t.products.seoDescriptionVi}</span>
          <textarea
            name="seoDescriptionVi"
            rows={2}
            defaultValue={product?.seoDescription?.vi || ""}
          />
        </label>
        <label className="admin-field">
          <span>{t.products.seoDescriptionRu}</span>
          <textarea
            name="seoDescriptionRu"
            rows={2}
            defaultValue={product?.seoDescription?.ru || ""}
          />
        </label>
        <label className="admin-field">
          <span>{t.products.seoDescriptionKo}</span>
          <textarea
            name="seoDescriptionKo"
            rows={2}
            defaultValue={product?.seoDescription?.ko || ""}
          />
        </label>
        <label className="admin-field">
          <span>{t.products.seoDescriptionZh}</span>
          <textarea
            name="seoDescriptionZh"
            rows={2}
            defaultValue={product?.seoDescription?.zh || ""}
          />
        </label>
        <div className="admin-grid-2">
          <label className="admin-field">
            <span>{t.products.imageAltEn}</span>
            <input name="imageAltEn" defaultValue={product?.imageAlt?.en || ""} />
          </label>
          <label className="admin-field">
            <span>{t.products.imageAltVi}</span>
            <input name="imageAltVi" defaultValue={product?.imageAlt?.vi || ""} />
          </label>
          <label className="admin-field">
            <span>{t.products.imageAltRu}</span>
            <input name="imageAltRu" defaultValue={product?.imageAlt?.ru || ""} />
          </label>
          <label className="admin-field">
            <span>{t.products.imageAltKo}</span>
            <input name="imageAltKo" defaultValue={product?.imageAlt?.ko || ""} />
          </label>
          <label className="admin-field">
            <span>{t.products.imageAltZh}</span>
            <input name="imageAltZh" defaultValue={product?.imageAlt?.zh || ""} />
          </label>
        </div>
      </fieldset>

      {attributes.length ? (
        <fieldset style={{ marginBottom: 16, border: "none", padding: 0 }}>
          <legend style={{ fontSize: 12, letterSpacing: "0.08em", textTransform: "uppercase", opacity: 0.7, marginBottom: 8 }}>
            {t.products.attributes}
          </legend>
          <p style={{ fontSize: 13, opacity: 0.7, marginTop: 0, marginBottom: 10 }}>
            {t.products.attributesHint}
            {product?.aiStatus ? ` · ${t.products.aiStatus}: ${product.aiStatus}` : ""}
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {attributes.map((attr) => (
              <label
                key={attr.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 13,
                  border: "1px solid rgba(45,58,40,0.15)",
                  borderRadius: 999,
                  padding: "6px 12px",
                }}
              >
                <input
                  type="checkbox"
                  name="attributeIds"
                  value={attr.id}
                  defaultChecked={selectedAttrs.has(attr.slug)}
                  style={{ width: "auto" }}
                />
                <span>
                  {attr.kind}: {label(attr.nameEn, attr.nameVi)}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      <label className="admin-field" style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <input
          type="checkbox"
          name="contentLocked"
          defaultChecked={product?.contentLocked}
          style={{ width: "auto" }}
        />
        <span style={{ margin: 0 }}>{t.products.contentLocked}</span>
      </label>

      <label className="admin-field">
        <span>{t.products.photo}</span>
        <input name="image" type="file" accept="image/jpeg,image/png,image/webp" />
      </label>
      {product?.image ? (
        <div style={{ position: "relative", width: 120, height: 160, marginBottom: 16 }}>
          <Image src={product.image} alt="" fill className="object-cover" unoptimized />
        </div>
      ) : null}

      <label className="admin-field" style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <input
          type="checkbox"
          name="published"
          defaultChecked={product?.published ?? true}
          style={{ width: "auto" }}
        />
        <span style={{ margin: 0 }}>{t.products.publishedShop}</span>
      </label>

      <label className="admin-field" style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <input
          type="checkbox"
          name="googleShopping"
          defaultChecked={product?.googleShopping ?? true}
          style={{ width: "auto" }}
        />
        <span style={{ margin: 0 }}>{t.products.googleShopping}</span>
      </label>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 8 }}>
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

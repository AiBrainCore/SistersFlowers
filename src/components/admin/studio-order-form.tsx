"use client";

import { useMemo, useState, type FormEvent } from "react";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { createStudioOrderAction } from "@/app/admin/actions";
import {
  AdminDeliveryAddressSearch,
  type AdminDeliveryQuoteView,
} from "@/components/admin/admin-delivery-address-search";
import { StudioDateField } from "@/components/admin/studio-date-field";
import { StudioCustomerFields } from "@/components/admin/studio-customer-fields";
import type { AdminDictionary, AdminLocale } from "@/i18n/admin-dictionaries";
import { InvoiceDetailsFields } from "@/components/invoice-details-fields";
import type { BillingDetails, BillingError } from "@/lib/invoices/billing";
import {
  ORDER_ACQUISITION_SOURCES,
  type OrderAcquisitionSource,
} from "@/lib/order-acquisition-source";

const acquisitionSourceLabelKeys = {
  google: "acquisitionSourceGoogle",
  instagram: "acquisitionSourceInstagram",
  facebook: "acquisitionSourceFacebook",
  tiktok: "acquisitionSourceTiktok",
  zalo: "acquisitionSourceZalo",
  referral: "acquisitionSourceReferral",
  hotel_partner: "acquisitionSourceHotelPartner",
  storefront: "acquisitionSourceStorefront",
  returning_customer: "acquisitionSourceReturning",
  website: "acquisitionSourceWebsite",
  other: "acquisitionSourceOther",
  unknown: "acquisitionSourceUnknown",
} satisfies Record<
  OrderAcquisitionSource,
  keyof AdminDictionary["orders"]
>;

type BranchOption = {
  id: string;
  nameEn: string;
  nameVi: string;
  slug: string;
  citySlug: string;
};

type Line = {
  key: string;
  name: string;
  nameVi?: string;
  qty: string;
  price: string;
  productSlug: string;
  catalogImage: string;
  photos: File[];
  previews: string[];
};

type CatalogHit = {
  slug: string;
  sku: string;
  nameVi: string;
  nameEn: string;
  nameRu: string;
  nameKo: string;
  nameZh: string;
  image: string;
  price: number;
};

function catalogHitName(product: CatalogHit, locale: AdminLocale) {
  if (locale === "vi") return product.nameVi;
  if (locale === "ru") return product.nameRu || product.nameEn || product.nameVi;
  if (locale === "ko") return product.nameKo || product.nameEn || product.nameVi;
  if (locale === "zh") return product.nameZh || product.nameEn || product.nameVi;
  return product.nameEn || product.nameVi;
}

function ymd(d: Date) {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function money(n: number, locale: AdminLocale) {
  return new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US").format(
    Math.max(0, Math.round(n)),
  );
}

function timeSlots() {
  const slots: string[] = [];
  for (let h = 0; h < 24; h++) {
    for (const m of [0, 15, 30, 45]) {
      slots.push(
        `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`,
      );
    }
  }
  return slots;
}

const TIME_SLOTS = timeSlots();

function nearestSlot(d = new Date()) {
  const total = d.getHours() * 60 + d.getMinutes();
  const rounded = Math.ceil(total / 15) * 15;
  const h = Math.floor((rounded % (24 * 60)) / 60);
  const m = rounded % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function salePrefix(slug: string) {
  if (slug.includes("danang")) return "DN";
  if (slug.includes("dalat")) return "DL";
  return "SF";
}

export function StudioOrderForm({
  locale,
  t,
  branches,
  error,
  savedBilling = [],
}: {
  locale: AdminLocale;
  t: AdminDictionary;
  branches: BranchOption[];
  error?: boolean | string;
  savedBilling?: Array<{ id: string; billing: BillingDetails }>;
}) {
  const billingError =
    typeof error === "string" && error.startsWith("billing_")
      ? t.billing.errors[error.slice(8) as BillingError]
      : undefined;
  const customerError =
    typeof error === "string" && error.startsWith("customer_")
      ? error.slice("customer_".length)
      : "";
  const createErrorMessage = customerError
    ? customerError in t.customers.crm
      ? t.customers.crm[customerError as keyof typeof t.customers.crm]
      : t.customers.crm.genericError
    : billingError
    ? billingError
    :
    error === "payment_required"
      ? t.studio.errPaymentRequired
      : error === "deposit_required"
        ? t.studio.errDepositRequired
        : error === "deposit_permission"
          ? t.studio.errDepositPermission
          : error === "source_required"
            ? t.orders.acquisitionSourceRequired
            : error === "quote_required"
              ? t.studio.quoteRequired
              : error
                ? t.studio.error
                : null;
  const [branchId, setBranchId] = useState(branches[0]?.id || "");
  const [lines, setLines] = useState<Line[]>([
    { key: "l1", name: "", qty: "1", price: "", productSlug: "", catalogImage: "", photos: [], previews: [] },
  ]);
  const [fulfillment, setFulfillment] = useState<"delivery" | "pickup">(
    "delivery",
  );
  const [paymentStatus, setPaymentStatus] = useState<"full" | "deposit" | "cod">(
    "full",
  );
  const [acquisitionSource, setAcquisitionSource] = useState<
    OrderAcquisitionSource | ""
  >("");
  const [cashReceived, setCashReceived] = useState(false);
  const [deliveryDate, setDeliveryDate] = useState(ymd(new Date()));
  const [deliveryTime, setDeliveryTime] = useState(nearestSlot());
  const [quote, setQuote] = useState<AdminDeliveryQuoteView | null>(null);
  const [deposit, setDeposit] = useState("");
  const [catalogQuery, setCatalogQuery] = useState<Record<string, string>>({});
  const [catalogHits, setCatalogHits] = useState<Record<string, CatalogHit[]>>({});
  const [photoBusyKey, setPhotoBusyKey] = useState<string | null>(null);
  const [photoNotice, setPhotoNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createNonce] = useState(
    () =>
      globalThis.crypto?.randomUUID?.() ||
      `sf-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );

  const branch = branches.find((b) => b.id === branchId) || branches[0];
  const orderNoPreview = `${salePrefix(branch?.slug || "")}-${ymd(new Date()).replace(/-/g, "").slice(2)}-###`;

  const subtotal = useMemo(
    () =>
      lines.reduce((sum, line) => {
        const q = Math.max(0, Number(line.qty) || 0);
        const p = Math.max(0, Number(line.price) || 0);
        return sum + q * p;
      }, 0),
    [lines],
  );
  const feeNum =
    fulfillment === "delivery" ? Math.max(0, quote?.feeVnd || 0) : 0;
  const deliveryReady = fulfillment !== "delivery" || Boolean(quote);
  const total = subtotal + feeNum;
  const depositRequired =
    paymentStatus === "cod"
      ? 0
      : paymentStatus === "full"
        ? total
        : Math.max(0, Number(deposit) || 0);
  const receivedNow = cashReceived ? depositRequired : 0;
  const remain =
    paymentStatus === "cod" ? total : Math.max(0, total - receivedNow);
  const balanceDue =
    paymentStatus === "deposit" ? Math.max(0, total - depositRequired) : 0;

  function addLine() {
    setLines((prev) => [
      ...prev,
      {
        key: `l${Date.now()}-${prev.length}`,
        name: "",
        qty: "1",
        price: "",
        productSlug: "",
        catalogImage: "",
        photos: [],
        previews: [],
      },
    ]);
  }

  function removeLine(key: string) {
    setLines((prev) => {
      if (prev.length <= 1) return prev;
      const target = prev.find((l) => l.key === key);
      target?.previews.forEach((url) => URL.revokeObjectURL(url));
      return prev.filter((l) => l.key !== key);
    });
  }

  function updateLine(key: string, patch: Partial<Line>) {
    setLines((prev) =>
      prev.map((l) => (l.key === key ? { ...l, ...patch } : l)),
    );
  }

  function isImageFile(file: File) {
    if (!file || file.size <= 0) return false;
    if (file.type.startsWith("image/")) return true;
    // iPhone often sends HEIC / camera captures with empty MIME or odd names
    if (/\.(jpe?g|png|webp|gif|heic|heif)$/i.test(file.name)) return true;
    return !file.type && file.size >= 64;
  }

  function fileLabel(file: File, index: number) {
    const raw = (file.name || "").trim();
    if (raw && raw !== "image" && raw !== "blob") {
      return raw.replace(/\.[^.]+$/, "") || `photo-${index + 1}`;
    }
    return `photo-${index + 1}`;
  }

  /** Shrink phone photos before POST — large HEIC/JPEG was causing silent drops / 502. */
  async function compressForUpload(file: File, index: number): Promise<File> {
    if (file.size < 450_000 && /image\/(jpeg|png|webp)/i.test(file.type)) {
      return file;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const maxEdge = 1280;
      const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
      const w = Math.max(1, Math.round(bitmap.width * scale));
      const h = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        bitmap.close();
        return file;
      }
      ctx.drawImage(bitmap, 0, 0, w, h);
      bitmap.close();
      const blob: Blob | null = await new Promise((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/jpeg", 0.78),
      );
      if (!blob || blob.size < 32) return file;
      return new File([blob], `${fileLabel(file, index)}.jpg`, {
        type: "image/jpeg",
      });
    } catch {
      // HEIC that the browser cannot decode — keep original for the server.
      return file;
    }
  }

  async function addLinePhotos(key: string, files: FileList | null) {
    if (!files?.length) return;
    const incoming = Array.from(files).filter(isImageFile);
    if (!incoming.length) {
      setPhotoNotice(t.studio.photoPickError);
      return;
    }

    const current = lines.find((l) => l.key === key);
    const startIndex = current?.photos.length || 0;
    const room = Math.max(0, 4 - startIndex);
    if (room <= 0) return;

    const accepted = incoming.slice(0, room);
    setPhotoBusyKey(key);
    setPhotoNotice(null);

    // Show previews immediately (before compress) so iPhone users see the tile.
    const slots = accepted.map((file) => ({
      raw: file,
      preview: URL.createObjectURL(file),
    }));

    setLines((prev) =>
      prev.map((line) => {
        if (line.key !== key) return line;
        return {
          ...line,
          photos: [...line.photos, ...slots.map((s) => s.raw)],
          previews: [...line.previews, ...slots.map((s) => s.preview)],
        };
      }),
    );

    try {
      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i];
        const slotIndex = startIndex + i;
        const compressed = await compressForUpload(slot.raw, slotIndex);
        if (compressed === slot.raw) continue;
        const nextPreview = URL.createObjectURL(compressed);
        setLines((prev) =>
          prev.map((line) => {
            if (line.key !== key) return line;
            if (slotIndex >= line.photos.length) {
              URL.revokeObjectURL(nextPreview);
              return line;
            }
            const photos = [...line.photos];
            const previews = [...line.previews];
            const oldPreview = previews[slotIndex];
            photos[slotIndex] = compressed;
            previews[slotIndex] = nextPreview;
            if (oldPreview) URL.revokeObjectURL(oldPreview);
            return { ...line, photos, previews };
          }),
        );
      }
    } finally {
      setPhotoBusyKey(null);
    }
  }

  function removeLinePhoto(key: string, index: number) {
    setLines((prev) =>
      prev.map((line) => {
        if (line.key !== key) return line;
        const photos = line.photos.filter((_, i) => i !== index);
        const previews = [...line.previews];
        const [removed] = previews.splice(index, 1);
        if (removed) URL.revokeObjectURL(removed);
        return { ...line, photos, previews };
      }),
    );
  }

  function setToday() {
    const now = new Date();
    setDeliveryDate(ymd(now));
    setDeliveryTime(nearestSlot(now));
  }

  function setTomorrow() {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    setDeliveryDate(ymd(d));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || photoBusyKey) return;
    if (fulfillment === "delivery" && !quote) {
      setPhotoNotice(t.studio.quoteRequired);
      return;
    }
    setSubmitting(true);
    setPhotoNotice(null);
    try {
      const form = event.currentTarget;
      const fd = new FormData(form);
      fd.set("createNonce", createNonce);
      lines.forEach((line, index) => {
        for (const file of line.photos) {
          fd.append(`linePhotos_${index}`, file);
        }
      });
      await createStudioOrderAction(fd);
    } catch (err) {
      // Successful create redirects — must not re-enable the button.
      if (isRedirectError(err)) throw err;
      console.error("[studio-order] create failed", err);
      setPhotoNotice(t.studio.error);
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className={submitting ? "studio-form studio-form-busy" : "studio-form"}
      aria-busy={submitting}
    >
      <input type="hidden" name="createNonce" value={createNonce} />
      {createErrorMessage ? (
        <p className="studio-form-error">{createErrorMessage}</p>
      ) : null}
      {photoNotice ? (
        <p className="studio-form-error">{photoNotice}</p>
      ) : null}
      {submitting ? (
        <p className="studio-form-busy-banner" role="status">
          {t.studio.creating}
        </p>
      ) : null}

      <section className="admin-section">
        <h2>{t.studio.orderNo}</h2>
        <p className="studio-orderno">
          <strong>{orderNoPreview}</strong>
          <span>{t.studio.orderNoHint}</span>
        </p>
        <label className="admin-field">
          <span>{t.studio.branch}</span>
          <select
            name="branchId"
            required
            value={branchId}
            onChange={(e) => {
              setBranchId(e.target.value);
              setQuote(null);
            }}
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {locale === "vi" ? b.nameVi : b.nameEn}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section className="admin-section">
        <h2>1. {t.studio.lines}</h2>
        {lines.map((line, index) => (
          <div key={line.key} className="studio-line">
            <div className="studio-line-head">
              <strong>
                {t.studio.item} {index + 1}
              </strong>
              {lines.length > 1 ? (
                <button
                  type="button"
                  className="admin-btn secondary"
                  onClick={() => removeLine(line.key)}
                >
                  ×
                </button>
              ) : null}
            </div>
            <label className="admin-field studio-catalog-search">
              <span>{t.studio.catalogSearch}</span>
              <input
                value={catalogQuery[line.key] || ""}
                placeholder={t.studio.catalogSearchPlaceholder}
                onChange={(e) => {
                  const value = e.target.value;
                  setCatalogQuery((prev) => ({ ...prev, [line.key]: value }));
                  if (value.trim().length < 2) {
                    setCatalogHits((prev) => ({ ...prev, [line.key]: [] }));
                    return;
                  }
                  void fetch(`/api/admin/products/search?q=${encodeURIComponent(value.trim())}`, {
                    cache: "no-store",
                  })
                    .then((res) => res.json())
                    .then((json: { products?: CatalogHit[] }) => {
                      setCatalogHits((prev) => ({ ...prev, [line.key]: json.products || [] }));
                    })
                    .catch(() => {
                      setCatalogHits((prev) => ({ ...prev, [line.key]: [] }));
                    });
                }}
              />
              {(catalogHits[line.key] || []).length ? (
                <ul className="studio-catalog-results">
                  {(catalogHits[line.key] || []).map((product) => (
                    <li key={product.slug}>
                      <button
                        type="button"
                        onClick={() => {
                          updateLine(line.key, {
                            name: catalogHitName(product, locale),
                            nameVi: product.nameVi,
                            price: String(product.price || ""),
                            productSlug: product.slug,
                            catalogImage: product.image,
                          });
                          setCatalogQuery((prev) => ({ ...prev, [line.key]: "" }));
                          setCatalogHits((prev) => ({ ...prev, [line.key]: [] }));
                        }}
                      >
                        {product.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={product.image} alt="" />
                        ) : null}
                        <span>
                          {product.sku} · {catalogHitName(product, locale)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : catalogQuery[line.key]?.trim().length >= 2 ? (
                <small>{t.studio.catalogSearchEmpty}</small>
              ) : null}
            </label>
            <input type="hidden" name="lineProductSlug" value={line.productSlug} />
            <label className="admin-field">
              <span>{t.studio.lineName}</span>
              <input
                name="lineName"
                required={index === 0}
                value={line.name}
                onChange={(e) => updateLine(line.key, { name: e.target.value, productSlug: "", catalogImage: "" })}
                placeholder={t.studio.lineNamePlaceholder}
              />
            </label>
            <label className="admin-field">
              <span>{t.invoices.vietnameseName}</span>
              <input
                name="lineNameVi"
                maxLength={250}
                value={line.nameVi || ""}
                onChange={(e) => updateLine(line.key, { nameVi: e.target.value })}
                aria-describedby={`line-name-vi-${line.key}`}
              />
              <small id={`line-name-vi-${line.key}`}>{t.invoices.vietnameseNameHint}</small>
            </label>
            <div className="admin-grid-2">
              <label className="admin-field">
                <span>{t.studio.lineQty}</span>
                <input
                  name="lineQty"
                  type="number"
                  min={1}
                  required={index === 0}
                  value={line.qty}
                  onChange={(e) => updateLine(line.key, { qty: e.target.value })}
                />
              </label>
              <label className="admin-field">
                <span>{t.studio.linePrice}</span>
                <input
                  name="linePrice"
                  type="number"
                  min={0}
                  step={1000}
                  required={index === 0}
                  value={line.price}
                  onChange={(e) =>
                    updateLine(line.key, { price: e.target.value })
                  }
                  placeholder="450000"
                />
              </label>
            </div>

            <div className="studio-photos">
              <p className="studio-photos-label">{t.studio.itemPhotos}</p>
              <p className="studio-photos-hint">{t.studio.itemPhotosHint}</p>
              {photoBusyKey === line.key ? (
                <p className="studio-photos-busy">{t.studio.photoPreparing}</p>
              ) : null}
              <div className="studio-photo-grid">
                {!line.photos.length && line.catalogImage ? (
                  <div className="studio-photo">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={line.catalogImage} alt="" />
                  </div>
                ) : null}
                {line.previews.map((src, i) => (
                  <div key={`${line.key}-photo-${i}`} className="studio-photo">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="" />
                    <button
                      type="button"
                      className="studio-photo-remove"
                      onClick={() => removeLinePhoto(line.key, i)}
                      aria-label="Remove"
                      disabled={photoBusyKey === line.key || submitting}
                    >
                      ×
                    </button>
                  </div>
                ))}
                {line.photos.length < 4 ? (
                  <label
                    className={`studio-photo studio-photo-add${
                      photoBusyKey === line.key || submitting ? " is-busy" : ""
                    }`}
                  >
                    <span aria-hidden>+</span>
                    <span className="studio-photo-add-label">
                      {photoBusyKey === line.key
                        ? t.studio.photoPreparing
                        : t.studio.addPhotos}
                    </span>
                    <input
                      type="file"
                      accept="image/*,.heic,.heif,image/heic,image/heif"
                      multiple
                      hidden
                      disabled={photoBusyKey === line.key || submitting}
                      onChange={(e) => {
                        void addLinePhotos(line.key, e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </label>
                ) : null}
              </div>
            </div>
          </div>
        ))}
        <button
          type="button"
          className="admin-btn secondary studio-add-line"
          onClick={addLine}
        >
          + {t.studio.addLine}
        </button>
      </section>

      <section className="admin-section">
        <h2>2. {t.studio.customer}</h2>
        <StudioCustomerFields t={t} />
        <label className="admin-field">
          <span>{t.orders.acquisitionSource}</span>
          <select
            name="acquisitionSource"
            value={acquisitionSource}
            onChange={(event) =>
              setAcquisitionSource(
                event.target.value as OrderAcquisitionSource | "",
              )
            }
            required
          >
            <option value="">{t.orders.acquisitionSourceChoose}</option>
            {ORDER_ACQUISITION_SOURCES.map((source) => (
              <option key={source} value={source}>
                {t.orders[acquisitionSourceLabelKeys[source]]}
              </option>
            ))}
          </select>
        </label>
        {acquisitionSource === "other" ? (
          <label className="admin-field">
            <span>{t.orders.acquisitionSourceOtherDetail}</span>
            <input
              name="acquisitionSourceDetail"
              maxLength={160}
              placeholder={t.orders.acquisitionSourceOtherPlaceholder}
            />
          </label>
        ) : null}
        <label className="admin-field">
          <span>{t.studio.card}</span>
          <textarea
            name="cardMessage"
            rows={2}
            placeholder={t.studio.cardPlaceholder}
          />
        </label>
        <label className="admin-field">
          <span>{t.studio.notes}</span>
          <textarea
            name="notes"
            rows={2}
            placeholder={t.studio.notesPlaceholder}
          />
        </label>
      </section>

      <section className="admin-section">
        <h2>3. {t.studio.receiver}</h2>
        <div className="admin-choice-row" style={{ marginBottom: 12 }}>
          <button type="button" className="admin-choice" onClick={setToday}>
            {t.studio.today}
          </button>
          <button type="button" className="admin-choice" onClick={setTomorrow}>
            {t.studio.tomorrow}
          </button>
        </div>
        <div className="admin-grid-2 studio-datetime-row">
          <label className="admin-field">
            <span>{t.studio.date}</span>
            <StudioDateField
              value={deliveryDate}
              onChange={setDeliveryDate}
            />
          </label>
          <label className="admin-field">
            <span>{t.studio.time}</span>
            <select
              name="deliveryTime"
              value={deliveryTime}
              onChange={(e) => setDeliveryTime(e.target.value)}
            >
              <option value="">{t.studio.timeAny}</option>
              {TIME_SLOTS.map((slot) => (
                <option key={slot} value={slot}>
                  {slot}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="admin-choice-row" style={{ marginBottom: 14 }}>
          <label
            className={`admin-choice ${fulfillment === "delivery" ? "on" : ""}`}
          >
            <input
              type="radio"
              name="fulfillment"
              value="delivery"
              checked={fulfillment === "delivery"}
              onChange={() => {
                setQuote(null);
                setFulfillment("delivery");
              }}
            />
            {t.studio.delivery}
          </label>
          <label
            className={`admin-choice ${fulfillment === "pickup" ? "on" : ""}`}
          >
            <input
              type="radio"
              name="fulfillment"
              value="pickup"
              checked={fulfillment === "pickup"}
              onChange={() => {
                setQuote(null);
                setFulfillment("pickup");
              }}
            />
            {t.studio.pickup}
          </label>
        </div>
        {fulfillment === "delivery" ? (
          <AdminDeliveryAddressSearch
            key={branch?.citySlug || "city"}
            locale={locale}
            t={t}
            citySlug={branch?.citySlug || ""}
            subtotal={subtotal}
            onQuote={(next) => setQuote(next)}
          />
        ) : (
          <>
            <input type="hidden" name="address" value="" />
            <input type="hidden" name="deliveryFee" value="0" />
            <p className="studio-photos-hint">{t.studio.pickupHint}</p>
          </>
        )}
        <div className="admin-grid-2">
          <label className="admin-field">
            <span>{t.studio.recipient}</span>
            <input name="recipientName" />
          </label>
          <label className="admin-field">
            <span>{t.studio.recipientPhone}</span>
            <input name="recipientPhone" inputMode="tel" />
          </label>
        </div>
      </section>

      <section className="admin-section">
        <h2>4. {t.studio.payment}</h2>
        <div className="admin-choice-row" style={{ marginBottom: 14 }}>
          {(
            [
              ["full", t.studio.fullPay],
              ["deposit", t.studio.depositRequired],
              ["cod", t.studio.codTrusted],
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className={`admin-choice ${paymentStatus === value ? "on" : ""}`}
            >
              <input
                type="radio"
                name="paymentStatus"
                value={value}
                checked={paymentStatus === value}
                onChange={() => {
                  setPaymentStatus(value);
                  setCashReceived(false);
                }}
              />
              {label}
            </label>
          ))}
        </div>
        {paymentStatus === "full" ? (
          <>
            <label className="admin-field">
              <span>{t.studio.fullAmount}</span>
              <input type="text" readOnly value={money(total, locale)} />
            </label>
            <input type="hidden" name="depositRequired" value={String(total)} />
            <label className="admin-choice" style={{ marginTop: 10 }}>
              <input
                type="checkbox"
                name="depositReceived"
                checked={cashReceived}
                onChange={(e) => setCashReceived(e.target.checked)}
              />
              {t.studio.paidAlreadyCash}
            </label>
            <input
              type="hidden"
              name="depositAmount"
              value={cashReceived ? String(total) : "0"}
            />
          </>
        ) : null}
        {paymentStatus === "deposit" ? (
          <>
            <label className="admin-field">
              <span>{t.studio.depositRequiredAmount}</span>
              <input
                type="number"
                name="depositRequired"
                min={1000}
                step={1000}
                required
                value={deposit}
                onChange={(e) => setDeposit(e.target.value)}
                placeholder="200000"
              />
            </label>
            {depositRequired > 0 && balanceDue > 0 ? (
              <p style={{ fontSize: 13, marginTop: 8 }}>
                {t.studio.balanceNext}: {money(balanceDue, locale)}đ
              </p>
            ) : null}
            <label className="admin-choice" style={{ marginTop: 10 }}>
              <input
                type="checkbox"
                name="depositReceived"
                checked={cashReceived}
                onChange={(e) => setCashReceived(e.target.checked)}
              />
              {t.studio.depositAlreadyCash}
            </label>
            <input
              type="hidden"
              name="depositAmount"
              value={cashReceived ? deposit || "0" : "0"}
            />
          </>
        ) : null}
        {paymentStatus === "cod" ? (
          <>
            <input type="hidden" name="depositRequired" value="0" />
            <input type="hidden" name="depositAmount" value="0" />
          </>
        ) : null}
      </section>

      <InvoiceDetailsFields
        copy={t.billing}
        locale={locale}
        staff
        saved={savedBilling}
        deliveryAddress={fulfillment === "delivery" ? quote?.display : undefined}
        canCopyAddress={fulfillment === "delivery"}
      />

      <div className="studio-sticky">
        <div>
          <div className="studio-sticky-total">
            {t.orders.total} {money(total, locale)}đ
          </div>
          <div className="studio-sticky-remain">
            {t.studio.remain} {money(remain, locale)}đ
          </div>
        </div>
        <button
          type="submit"
          className="admin-btn"
          disabled={submitting || Boolean(photoBusyKey) || !deliveryReady}
          aria-disabled={submitting || Boolean(photoBusyKey) || !deliveryReady}
        >
          {submitting ? t.studio.creating : t.studio.create}
        </button>
      </div>
    </form>
  );
}

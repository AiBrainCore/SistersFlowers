"use client";

import { useMemo, useState } from "react";
import { saveWorkshopAction } from "@/app/admin/workshops/actions";
import type { AdminDictionary } from "@/i18n/admin-dictionaries";
import { asLocalized, WORKSHOP_STATUSES } from "@/lib/workshops/types";
import { workshopAbsoluteUrl } from "@/lib/workshops/format";

type WorkshopFormModel = {
  id?: string;
  slug?: string;
  status?: string;
  accentColor?: string;
  organizerName?: string;
  citySlug?: string;
  venueName?: string;
  venueAddress?: string;
  venueAddressConfirmed?: boolean;
  mapsUrl?: string;
  coverImage?: string | null;
  coverAlt?: unknown;
  title?: unknown;
  excerpt?: unknown;
  description?: unknown;
  program?: unknown;
  whatYouGet?: unknown;
  terms?: unknown;
  cancelPolicy?: unknown;
  paymentNotes?: unknown;
  afterNotes?: unknown;
  certificateEnabled?: boolean;
  certificateName?: unknown;
  certificateDesc?: unknown;
  sortOrder?: number;
  sessions?: Array<{
    id: string;
    sessionDate: Date | string;
    startTime: string | null;
    capacity: number;
    sortOrder: number;
    label: unknown;
  }>;
  packages?: Array<{
    id: string;
    slug: string;
    name: unknown;
    description: unknown;
    priceVnd: number | null;
    priceConfirmed: boolean;
    adultsDefault: number;
    childrenDefault: number;
    treesIncluded: number;
    drinksIncluded: number;
    snacksIncluded: number;
    certificatesCount: number;
    childAgeMax: number | null;
    active: boolean;
    sortOrder: number;
  }>;
  partners?: Array<{
    id: string;
    name: string;
    url: string;
    logoUrl: string;
    sortOrder: number;
  }>;
  media?: Array<{
    id: string;
    kind: string;
    url: string;
  }>;
};

function locField(
  label: string,
  prefix: string,
  value: unknown,
  rows = 1,
) {
  const map = asLocalized(value);
  return (
    <div className="admin-grid-2" style={{ marginBottom: 8 }}>
      {(["en", "vi", "ru", "ko"] as const).map((lang) => (
        <label key={lang} className="admin-field">
          <span>
            {label} {lang.toUpperCase()}
          </span>
          {rows > 1 ? (
            <textarea
              name={`${prefix}_${lang}`}
              rows={rows}
              defaultValue={map[lang] || ""}
            />
          ) : (
            <input name={`${prefix}_${lang}`} defaultValue={map[lang] || ""} />
          )}
        </label>
      ))}
    </div>
  );
}

export function WorkshopForm({
  workshop,
  t,
}: {
  workshop?: WorkshopFormModel;
  t: AdminDictionary;
}) {
  const title = asLocalized(workshop?.title);
  const initialSessions = useMemo(
    () =>
      (workshop?.sessions || []).map((s) => {
        const label = asLocalized(s.label);
        const d =
          typeof s.sessionDate === "string"
            ? s.sessionDate.slice(0, 10)
            : s.sessionDate.toISOString().slice(0, 10);
        return {
          id: s.id,
          sessionDate: d,
          startTime: s.startTime || "",
          capacity: s.capacity,
          sortOrder: s.sortOrder,
          label_en: label.en || "",
          label_vi: label.vi || "",
        };
      }),
    [workshop?.sessions],
  );
  const initialPackages = useMemo(
    () =>
      (workshop?.packages || []).map((p) => {
        const name = asLocalized(p.name);
        const description = asLocalized(p.description);
        return {
          id: p.id,
          slug: p.slug,
          name_en: name.en || "",
          name_vi: name.vi || "",
          name_ru: name.ru || "",
          name_ko: name.ko || "",
          description_en: description.en || "",
          description_vi: description.vi || "",
          priceVnd: p.priceVnd,
          priceConfirmed: p.priceConfirmed,
          adultsDefault: p.adultsDefault,
          childrenDefault: p.childrenDefault,
          treesIncluded: p.treesIncluded,
          drinksIncluded: p.drinksIncluded,
          snacksIncluded: p.snacksIncluded,
          certificatesCount: p.certificatesCount,
          childAgeMax: p.childAgeMax,
          active: p.active,
          sortOrder: p.sortOrder,
        };
      }),
    [workshop?.packages],
  );
  const initialPartners = useMemo(
    () =>
      (workshop?.partners || []).map((p) => ({
        name: p.name,
        url: p.url,
        logoUrl: p.logoUrl,
      })),
    [workshop?.partners],
  );

  const [sessionsJson, setSessionsJson] = useState(
    JSON.stringify(initialSessions, null, 2),
  );
  const [packagesJson, setPackagesJson] = useState(
    JSON.stringify(initialPackages, null, 2),
  );
  const [partnersJson, setPartnersJson] = useState(
    JSON.stringify(initialPartners, null, 2),
  );
  const [slug, setSlug] = useState(workshop?.slug || "");
  const [clearCover, setClearCover] = useState(false);
  const publicEn = workshopAbsoluteUrl("en", slug || "your-slug");
  const publicVi = workshopAbsoluteUrl("vi", slug || "your-slug");

  return (
    <form
      action={saveWorkshopAction}
      className="admin-card"
      encType="multipart/form-data"
    >
      {workshop?.id ? <input type="hidden" name="id" value={workshop.id} /> : null}
      <input
        type="hidden"
        name="existingCover"
        value={clearCover ? "" : workshop?.coverImage || ""}
      />
      <input type="hidden" name="clearCover" value={clearCover ? "1" : ""} />
      <input type="hidden" name="sessionsJson" value={sessionsJson} />
      <input type="hidden" name="packagesJson" value={packagesJson} />
      <input type="hidden" name="partnersJson" value={partnersJson} />

      {workshop?.id ? (
        <div
          className="admin-card"
          style={{
            marginBottom: 16,
            background: "rgba(194,71,18,0.06)",
            border: "1px solid rgba(194,71,18,0.25)",
          }}
        >
          <p style={{ marginTop: 0, fontWeight: 600 }}>{t.workshops.publicUrl}</p>
          <p style={{ fontSize: 13, wordBreak: "break-all" }}>{publicEn}</p>
          <p style={{ fontSize: 13, wordBreak: "break-all" }}>{publicVi}</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="admin-btn secondary"
              onClick={() => navigator.clipboard.writeText(publicEn)}
            >
              {t.workshops.copyUrl} (EN)
            </button>
            <a
              className="admin-btn secondary"
              href={`/api/admin/workshops/qr?slug=${encodeURIComponent(slug)}&locale=en`}
            >
              {t.workshops.downloadQr}
            </a>
          </div>
          <p style={{ fontSize: 12, opacity: 0.75, marginBottom: 0 }}>
            {t.workshops.slugWarning}
          </p>
        </div>
      ) : null}

      {locField("Title", "title", workshop?.title)}
      <div className="admin-grid-2">
        <label className="admin-field">
          <span>{t.common.slug}</span>
          <input
            name="slug"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="christmas-in-bloom-2026"
          />
        </label>
        <label className="admin-field">
          <span>{t.workshops.status}</span>
          <select name="status" defaultValue={workshop?.status || "draft"}>
            {WORKSHOP_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="admin-grid-2">
        <label className="admin-field">
          <span>{t.workshops.accent}</span>
          <input
            name="accentColor"
            type="color"
            defaultValue={workshop?.accentColor || "#C24712"}
          />
        </label>
        <label className="admin-field">
          <span>{t.common.sort}</span>
          <input
            name="sortOrder"
            type="number"
            defaultValue={workshop?.sortOrder ?? 0}
          />
        </label>
      </div>

      <div className="admin-grid-2">
        <label className="admin-field">
          <span>Organizer</span>
          <input
            name="organizerName"
            defaultValue={workshop?.organizerName || "Sisters Flowers"}
          />
        </label>
        <label className="admin-field">
          <span>City</span>
          <select name="citySlug" defaultValue={workshop?.citySlug || "danang"}>
            <option value="danang">Da Nang</option>
            <option value="dalat">Da Lat</option>
          </select>
        </label>
      </div>

      <div className="admin-grid-2">
        <label className="admin-field">
          <span>{t.workshops.venue}</span>
          <input name="venueName" defaultValue={workshop?.venueName || ""} />
        </label>
        <label className="admin-field">
          <span>{t.workshops.mapsUrl}</span>
          <input name="mapsUrl" defaultValue={workshop?.mapsUrl || ""} />
        </label>
      </div>
      <label className="admin-field">
        <span>Address</span>
        <input name="venueAddress" defaultValue={workshop?.venueAddress || ""} />
      </label>
      <label className="admin-field" style={{ flexDirection: "row", gap: 8 }}>
        <input
          type="checkbox"
          name="venueAddressConfirmed"
          defaultChecked={workshop?.venueAddressConfirmed}
        />
        <span>{t.workshops.addressConfirmed}</span>
      </label>

      {locField("Excerpt", "excerpt", workshop?.excerpt, 2)}
      {locField("Description", "description", workshop?.description, 4)}
      {locField("Program", "program", workshop?.program, 3)}
      {locField("What you get", "whatYouGet", workshop?.whatYouGet, 3)}
      {locField("Terms", "terms", workshop?.terms, 3)}
      {locField("Cancel policy", "cancelPolicy", workshop?.cancelPolicy, 3)}
      {locField("Payment notes", "paymentNotes", workshop?.paymentNotes, 2)}
      {locField("After event notes", "afterNotes", workshop?.afterNotes, 3)}

      <h3 style={{ marginBottom: 8 }}>{t.workshops.certificate}</h3>
      <label className="admin-field" style={{ flexDirection: "row", gap: 8 }}>
        <input
          type="checkbox"
          name="certificateEnabled"
          defaultChecked={workshop?.certificateEnabled}
        />
        <span>{t.workshops.certificateEnabled}</span>
      </label>
      {locField("Certificate name", "certificateName", workshop?.certificateName)}
      {locField(
        "Certificate description",
        "certificateDesc",
        workshop?.certificateDesc,
        3,
      )}

      <h3>{t.workshops.cover}</h3>
      {workshop?.coverImage && !clearCover ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={workshop.coverImage}
          alt=""
          style={{ maxWidth: 280, borderRadius: 12, marginBottom: 8 }}
        />
      ) : null}
      <label className="admin-field">
        <span>Upload cover</span>
        <input type="file" name="cover" accept="image/*" />
      </label>
      {workshop?.coverImage ? (
        <button
          type="button"
          className="admin-btn secondary"
          onClick={() => setClearCover(true)}
        >
          Remove cover
        </button>
      ) : null}
      {locField("Cover alt", "coverAlt", workshop?.coverAlt)}

      <h3>{t.workshops.gallery}</h3>
      <label className="admin-field">
        <span>Add images or PDF booklets</span>
        <input type="file" name="gallery" accept="image/*,application/pdf" multiple />
      </label>
      {workshop?.media?.length ? (
        <ul style={{ fontSize: 13 }}>
          {workshop.media.map((m) => (
            <li key={m.id}>
              [{m.kind}] {m.url}
            </li>
          ))}
        </ul>
      ) : null}

      <h3>{t.workshops.sessions}</h3>
      <p style={{ fontSize: 12, opacity: 0.7 }}>{t.workshops.pendingHint}</p>
      <label className="admin-field">
        <span>Sessions JSON</span>
        <textarea
          rows={10}
          value={sessionsJson}
          onChange={(e) => setSessionsJson(e.target.value)}
          style={{ fontFamily: "ui-monospace, monospace", fontSize: 12 }}
        />
      </label>

      <h3>{t.workshops.packages}</h3>
      <label className="admin-field">
        <span>Packages JSON</span>
        <textarea
          rows={14}
          value={packagesJson}
          onChange={(e) => setPackagesJson(e.target.value)}
          style={{ fontFamily: "ui-monospace, monospace", fontSize: 12 }}
        />
      </label>

      <h3>{t.workshops.partners}</h3>
      <label className="admin-field">
        <span>Partners JSON</span>
        <textarea
          rows={6}
          value={partnersJson}
          onChange={(e) => setPartnersJson(e.target.value)}
          style={{ fontFamily: "ui-monospace, monospace", fontSize: 12 }}
        />
      </label>

      <div style={{ marginTop: 16 }}>
        <button type="submit" className="admin-btn">
          {t.workshops.save}
        </button>
      </div>
      {!workshop?.id && title.en ? (
        <p style={{ fontSize: 12, opacity: 0.65 }}>
          Suggested slug from title: {title.en}
        </p>
      ) : null}
    </form>
  );
}

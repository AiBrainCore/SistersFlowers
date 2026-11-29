"use client";

import { useState, useTransition } from "react";
import type { AdminLocale } from "@/i18n/admin-dictionaries";
import type { CardCalibration } from "@/lib/cards/types";
import {
  generateCalibrationPdfsAction,
  saveCardCalibrationAction,
} from "@/app/admin/cards/actions";

function downloadBase64(filename: string, base64: string) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const blob = new Blob([bytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function CardCalibrateForm({
  locale,
  initial,
  labels,
}: {
  locale: AdminLocale;
  initial: CardCalibration;
  labels: {
    printerKey: string;
    hostKey: string;
    gapWidthMm: string;
    outerMarginMm: string;
    gapSafetyMm: string;
    pass1OffsetXMm: string;
    pass1OffsetYMm: string;
    pass2OffsetXMm: string;
    pass2OffsetYMm: string;
    notes: string;
    save: string;
    saved: string;
    downloadCal: string;
    generating: string;
    physicalNote: string;
  };
}) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  return (
    <div className="admin-card" style={{ maxWidth: 720 }}>
      <form
        action={(fd) => {
          setMessage("");
          setError("");
          startTransition(async () => {
            const res = await saveCardCalibrationAction(fd);
            if (!res.ok) {
              setError(res.error);
              return;
            }
            setMessage(labels.saved);
          });
        }}
      >
        <div className="admin-grid-2">
          <label className="admin-field">
            <span>{labels.printerKey}</span>
            <input
              name="printerKey"
              defaultValue={initial.printerKey}
              required
            />
          </label>
          <label className="admin-field">
            <span>{labels.hostKey}</span>
            <input name="hostKey" defaultValue={initial.hostKey} required />
          </label>
          <label className="admin-field">
            <span>{labels.gapWidthMm}</span>
            <input
              name="gapWidthMm"
              type="number"
              step="0.5"
              defaultValue={initial.gapWidthMm}
              required
            />
          </label>
          <label className="admin-field">
            <span>{labels.outerMarginMm}</span>
            <input
              name="outerMarginMm"
              type="number"
              step="0.5"
              defaultValue={initial.outerMarginMm}
              required
            />
          </label>
          <label className="admin-field">
            <span>{labels.gapSafetyMm}</span>
            <input
              name="gapSafetyMm"
              type="number"
              step="0.5"
              defaultValue={initial.gapSafetyMm}
              required
            />
          </label>
          <label className="admin-field">
            <span>{labels.pass1OffsetXMm}</span>
            <input
              name="pass1OffsetXMm"
              type="number"
              step="0.1"
              defaultValue={initial.pass1OffsetXMm}
            />
          </label>
          <label className="admin-field">
            <span>{labels.pass1OffsetYMm}</span>
            <input
              name="pass1OffsetYMm"
              type="number"
              step="0.1"
              defaultValue={initial.pass1OffsetYMm}
            />
          </label>
          <label className="admin-field">
            <span>{labels.pass2OffsetXMm}</span>
            <input
              name="pass2OffsetXMm"
              type="number"
              step="0.1"
              defaultValue={initial.pass2OffsetXMm}
            />
          </label>
          <label className="admin-field">
            <span>{labels.pass2OffsetYMm}</span>
            <input
              name="pass2OffsetYMm"
              type="number"
              step="0.1"
              defaultValue={initial.pass2OffsetYMm}
            />
          </label>
        </div>
        <label className="admin-field" style={{ marginTop: 12, display: "block" }}>
          <span>{labels.notes}</span>
          <textarea name="notes" rows={3} defaultValue={initial.notes} />
        </label>
        <div style={{ display: "flex", gap: 10, marginTop: 16, flexWrap: "wrap" }}>
          <button type="submit" className="admin-btn" disabled={pending}>
            {labels.save}
          </button>
          <button
            type="button"
            className="admin-btn secondary"
            disabled={pending}
            onClick={() => {
              setError("");
              startTransition(async () => {
                const res = await generateCalibrationPdfsAction();
                if (!res.ok) {
                  setError(res.error);
                  return;
                }
                downloadBase64(res.files.pass1.filename, res.files.pass1.base64);
                downloadBase64(res.files.pass2.filename, res.files.pass2.base64);
              });
            }}
          >
            {pending ? labels.generating : labels.downloadCal}
          </button>
        </div>
      </form>
      {message ? <p style={{ color: "#2f4a3a" }}>{message}</p> : null}
      {error ? <p style={{ color: "#c24712" }}>{error}</p> : null}
      <p style={{ fontSize: 13, color: "#5c574f", marginTop: 16 }}>
        {labels.physicalNote}
        {locale === "vi" ? "" : ""}
      </p>
    </div>
  );
}

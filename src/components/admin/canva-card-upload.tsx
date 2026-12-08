"use client";

import { useState, useTransition } from "react";
import {
  CANVA_SHEET_HEIGHT_MM,
  CANVA_SHEET_WIDTH_MM,
  CARD_HEIGHT_MM,
  CARD_WIDTH_MM,
} from "@/lib/cards/geometry";

type PrintMode = "single355" | "two600";

type Labels = {
  canvaTitle: string;
  canvaIntro: string;
  canvaChoose: string;
  canvaMode: string;
  canvaModeSingle: string;
  canvaModeSingleHelp: string;
  canvaModeTwo: string;
  canvaModeTwoHelp: string;
  canvaGap: string;
  canvaSwap: string;
  canvaGenerate: string;
  canvaGenerating: string;
  canvaDownloadPass1: string;
  canvaDownloadPass2: string;
  canvaDownloadSingle: string;
  canvaHint: string;
  canvaFlip: string;
};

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

export function CanvaCardUpload({ labels }: { labels: Labels }) {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [mode, setMode] = useState<PrintMode>("two600");
  const [gapWidthMm, setGapWidthMm] = useState(1);
  const [swapHalves, setSwapHalves] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [files, setFiles] = useState<{
    single?: { filename: string; base64: string };
    pass1?: { filename: string; base64: string };
    pass2?: { filename: string; base64: string };
  }>({});

  function onPick(next: File | null) {
    setError("");
    setFiles({});
    setNote("");
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(next);
    setPreviewUrl(next ? URL.createObjectURL(next) : null);
  }

  function generate() {
    if (!file) {
      setError("file required");
      return;
    }
    setError("");
    startTransition(async () => {
      const body = new FormData();
      body.set("file", file);
      body.set("mode", mode);
      body.set("gapWidthMm", String(gapWidthMm));
      body.set("swapHalves", swapHalves ? "1" : "0");
      body.set("dpi", "300");
      const res = await fetch("/api/admin/cards/canva-split", {
        method: "POST",
        body,
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        mode?: string;
        meta?: { noteEn?: string };
        files?: {
          single?: { filename: string; base64: string };
          pass1?: { filename: string; base64: string };
          pass2?: { filename: string; base64: string };
        };
      };
      if (!res.ok || !data.ok || !data.files) {
        setError(data.error || "split failed");
        return;
      }
      setFiles(data.files);
      setNote(data.meta?.noteEn || "");
      if (data.files.single) {
        downloadBase64(data.files.single.filename, data.files.single.base64);
      }
      if (data.files.pass1) {
        downloadBase64(data.files.pass1.filename, data.files.pass1.base64);
      }
      if (data.files.pass2) {
        downloadBase64(data.files.pass2.filename, data.files.pass2.base64);
      }
    });
  }

  return (
    <section
      className="admin-card"
      style={{ marginBottom: 28, borderColor: "#c24712" }}
    >
      <h2 style={{ marginTop: 0, fontFamily: "serif", fontSize: 22 }}>
        {labels.canvaTitle}
      </h2>
      <p style={{ color: "#5c574f", lineHeight: 1.55, maxWidth: 720 }}>
        {labels.canvaIntro}
      </p>

      <fieldset style={{ border: "none", padding: 0, margin: "16px 0 0" }}>
        <legend
          style={{
            fontSize: 13,
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            color: "#5c574f",
            marginBottom: 8,
          }}
        >
          {labels.canvaMode}
        </legend>
        <div
          style={{
            display: "grid",
            gap: 10,
            maxWidth: 720,
          }}
        >
          <label
            style={{
              display: "flex",
              gap: 10,
              alignItems: "flex-start",
              padding: "12px 14px",
              border:
                mode === "single355"
                  ? "2px solid #c24712"
                  : "1px solid #d9cfc4",
              background: mode === "single355" ? "#fff4eb" : "#fff",
              cursor: "pointer",
            }}
          >
            <input
              type="radio"
              name="canva-print-mode"
              checked={mode === "single355"}
              onChange={() => {
                setMode("single355");
                setFiles({});
                setNote("");
              }}
              style={{ marginTop: 3 }}
            />
            <span>
              <strong>{labels.canvaModeSingle}</strong>
              <span
                style={{
                  display: "block",
                  marginTop: 4,
                  fontSize: 13,
                  color: "#5c574f",
                  lineHeight: 1.45,
                }}
              >
                {labels.canvaModeSingleHelp}
              </span>
            </span>
          </label>
          <label
            style={{
              display: "flex",
              gap: 10,
              alignItems: "flex-start",
              padding: "12px 14px",
              border:
                mode === "two600" ? "2px solid #c24712" : "1px solid #d9cfc4",
              background: mode === "two600" ? "#fff4eb" : "#fff",
              cursor: "pointer",
            }}
          >
            <input
              type="radio"
              name="canva-print-mode"
              checked={mode === "two600"}
              onChange={() => {
                setMode("two600");
                setFiles({});
                setNote("");
              }}
              style={{ marginTop: 3 }}
            />
            <span>
              <strong>{labels.canvaModeTwo}</strong>
              <span
                style={{
                  display: "block",
                  marginTop: 4,
                  fontSize: 13,
                  color: "#5c574f",
                  lineHeight: 1.45,
                }}
              >
                {labels.canvaModeTwoHelp}
              </span>
            </span>
          </label>
        </div>
      </fieldset>

      <label className="admin-field" style={{ marginTop: 16 }}>
        <span>{labels.canvaChoose}</span>
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
          onChange={(e) => onPick(e.target.files?.[0] ?? null)}
        />
      </label>

      {previewUrl ? (
        <div
          style={{
            marginTop: 16,
            overflowX: "auto",
            border: "1px solid #d9cfc4",
            background: "#fff8f0",
            padding: 8,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewUrl}
            alt="Canva preview"
            style={{
              display: "block",
              width: "100%",
              maxWidth: 720,
              height: "auto",
            }}
          />
        </div>
      ) : null}

      {mode === "two600" ? (
        <div className="admin-grid-2" style={{ marginTop: 16, maxWidth: 520 }}>
          <label className="admin-field">
            <span>{labels.canvaGap}</span>
            <input
              type="number"
              min={0}
              max={40}
              step={0.5}
              value={gapWidthMm}
              onChange={(e) => setGapWidthMm(Number(e.target.value) || 0)}
            />
          </label>
          <label
            className="admin-field"
            style={{
              display: "flex",
              alignItems: "flex-end",
              gap: 8,
              paddingBottom: 8,
            }}
          >
            <input
              type="checkbox"
              checked={swapHalves}
              onChange={(e) => setSwapHalves(e.target.checked)}
            />
            <span>{labels.canvaSwap}</span>
          </label>
        </div>
      ) : null}

      <p style={{ fontSize: 13, color: "#5c574f", marginTop: 12 }}>
        {labels.canvaHint}
      </p>
      {mode === "two600" ? (
        <p style={{ fontSize: 13, color: "#5c574f" }}>{labels.canvaFlip}</p>
      ) : (
        <p style={{ fontSize: 13, color: "#5c574f" }}>
          {CANVA_SHEET_WIDTH_MM}&nbsp;×&nbsp;{CANVA_SHEET_HEIGHT_MM} mm · one
          feed (max). Full {CARD_WIDTH_MM}&nbsp;×&nbsp;{CARD_HEIGHT_MM} mm Canva
          will scale down.
        </p>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 16 }}>
        <button
          type="button"
          className="admin-btn"
          disabled={!file || pending}
          onClick={generate}
        >
          {pending ? labels.canvaGenerating : labels.canvaGenerate}
        </button>
        {files.single ? (
          <button
            type="button"
            className="admin-btn secondary"
            onClick={() =>
              downloadBase64(files.single!.filename, files.single!.base64)
            }
          >
            {labels.canvaDownloadSingle}
          </button>
        ) : null}
        {files.pass1 ? (
          <button
            type="button"
            className="admin-btn secondary"
            onClick={() =>
              downloadBase64(files.pass1!.filename, files.pass1!.base64)
            }
          >
            {labels.canvaDownloadPass1}
          </button>
        ) : null}
        {files.pass2 ? (
          <button
            type="button"
            className="admin-btn secondary"
            onClick={() =>
              downloadBase64(files.pass2!.filename, files.pass2!.base64)
            }
          >
            {labels.canvaDownloadPass2}
          </button>
        ) : null}
      </div>

      {error ? (
        <p style={{ color: "#b42318", marginTop: 12 }} role="alert">
          {error}
        </p>
      ) : null}
      {note ? (
        <p style={{ fontSize: 12, color: "#5c574f", marginTop: 12 }}>{note}</p>
      ) : null}
    </section>
  );
}

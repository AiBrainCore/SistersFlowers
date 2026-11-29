"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import type { AdminLocale } from "@/i18n/admin-dictionaries";
import {
  CARD_WIDTH_MM,
  CARD_HEIGHT_MM,
  layoutRegions,
} from "@/lib/cards/geometry";
import { CARD_TEMPLATES, CARD_COLOR_HEX, getCardTemplate } from "@/lib/cards/templates";
import type {
  CardAlign,
  CardCalibration,
  CardJobInput,
  CardSideCopy,
  CardTemplateId,
  CardTextColor,
  OverflowWarning,
} from "@/lib/cards/types";
import {
  checkCardOverflowAction,
  generateCardPdfsAction,
} from "@/app/admin/cards/actions";

type Step = "template" | "text" | "preview" | "print";

type Labels = {
  stepTemplate: string;
  stepText: string;
  stepPreview: string;
  stepPrint: string;
  next: string;
  back: string;
  leftText: string;
  rightText: string;
  align: string;
  color: string;
  overflowTitle: string;
  previewHint: string;
  gapLabel: string;
  pass1Zone: string;
  pass2Zone: string;
  printIntro: string;
  printPass1: string;
  waitDry: string;
  flipInstruct: string;
  confirmFlip: string;
  printPass2: string;
  bothSent: string;
  downloadPass1: string;
  downloadPass2: string;
  downloadBoth: string;
  calibrateLink: string;
  digitalNote: string;
  stageNote: string;
  emptyOk: string;
  generating: string;
  colorInk: string;
  colorForest: string;
  colorCrimson: string;
  tagline: string;
  alignLeft: string;
  alignCenter: string;
  alignRight: string;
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

function SideFields({
  side,
  value,
  onChange,
  label,
  labels,
}: {
  side: "left" | "right";
  value: CardSideCopy;
  onChange: (next: CardSideCopy) => void;
  label: string;
  labels: Labels;
}) {
  return (
    <div className="admin-card" style={{ margin: 0 }}>
      <h3 style={{ marginTop: 0, fontFamily: "serif", fontSize: 20 }}>{label}</h3>
      <p style={{ fontSize: 12, color: "#5c574f", marginTop: 0 }}>{labels.emptyOk}</p>
      <label className="admin-field">
        <span>{side === "left" ? labels.leftText : labels.rightText}</span>
        <textarea
          rows={4}
          value={value.text}
          onChange={(e) => onChange({ ...value, text: e.target.value })}
          style={{ width: "100%", minHeight: 96 }}
        />
      </label>
      <label className="admin-field" style={{ marginTop: 12 }}>
        <span>{labels.tagline}</span>
        <input
          type="text"
          value={value.tagline}
          onChange={(e) => onChange({ ...value, tagline: e.target.value })}
          placeholder="- FROM … WITH LOVE -"
        />
      </label>
      <div className="admin-grid-2" style={{ marginTop: 12 }}>
        <label className="admin-field">
          <span>{labels.align}</span>
          <select
            value={value.align}
            onChange={(e) =>
              onChange({ ...value, align: e.target.value as CardAlign })
            }
          >
            <option value="left">{labels.alignLeft}</option>
            <option value="center">{labels.alignCenter}</option>
            <option value="right">{labels.alignRight}</option>
          </select>
        </label>
        <label className="admin-field">
          <span>{labels.color}</span>
          <select
            value={value.color}
            onChange={(e) =>
              onChange({ ...value, color: e.target.value as CardTextColor })
            }
          >
            <option value="ink">{labels.colorInk}</option>
            <option value="forest">{labels.colorForest}</option>
            <option value="crimson">{labels.colorCrimson}</option>
          </select>
        </label>
      </div>
    </div>
  );
}

function CardPreview({
  job,
  calibration,
  locale,
  labels,
  showGuides,
}: {
  job: CardJobInput;
  calibration: CardCalibration;
  locale: AdminLocale;
  labels: Labels;
  showGuides: boolean;
}) {
  const regions = layoutRegions(calibration);
  const template = getCardTemplate(job.templateId);
  // Scale 600mm → CSS width
  const widthPx = 720;
  const scale = widthPx / CARD_WIDTH_MM;
  const heightPx = CARD_HEIGHT_MM * scale;

  const panel = (side: "left" | "right") => {
    const box = side === "left" ? regions.leftContent : regions.rightContent;
    const copy = side === "left" ? job.left : job.right;
    const size =
      (side === "left" ? template.leftSizeMm : template.rightSizeMm) * scale;
    const frame = template.showOrnateFrame;
    return (
      <div
        style={{
          position: "absolute",
          left: box.x * scale,
          top: box.y * scale,
          width: box.w * scale,
          height: box.h * scale,
          display: "flex",
          flexDirection: "column",
          alignItems:
            copy.align === "left"
              ? "flex-start"
              : copy.align === "right"
                ? "flex-end"
                : "center",
          justifyContent: "center",
          padding: frame ? 14 : 8,
          boxSizing: "border-box",
          textAlign: copy.align,
          color: CARD_COLOR_HEX[copy.color],
          fontFamily: template.font === "serif" ? "Georgia, serif" : "system-ui, sans-serif",
          fontSize: Math.max(10, size),
          fontWeight: template.id === "ornate" || template.id === "modern" ? 700 : 400,
          whiteSpace: "pre-wrap",
          lineHeight: 1.35,
          overflow: "hidden",
          // Open toward the centre gap — one interrupted plaque, not two stamps.
          borderTop: frame
            ? `2px solid ${CARD_COLOR_HEX[copy.color]}`
            : undefined,
          borderBottom: frame
            ? `2px solid ${CARD_COLOR_HEX[copy.color]}`
            : undefined,
          borderLeft:
            frame && side === "left"
              ? `2px solid ${CARD_COLOR_HEX[copy.color]}`
              : "none",
          borderRight:
            frame && side === "right"
              ? `2px solid ${CARD_COLOR_HEX[copy.color]}`
              : "none",
          borderRadius:
            frame && side === "left"
              ? "28px 0 0 28px"
              : frame && side === "right"
                ? "0 28px 28px 0"
                : 0,
        }}
      >
        <div>{copy.text}</div>
        {copy.tagline.trim() ? (
          <div
            style={{
              marginTop: 8,
              fontSize: Math.max(9, template.taglineSizeMm * scale),
              fontWeight: 400,
              fontStyle: "italic",
            }}
          >
            {copy.tagline}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div style={{ overflowX: "auto" }}>
      <p style={{ fontSize: 13, color: "#5c574f" }}>{labels.previewHint}</p>
      <div
        style={{
          position: "relative",
          width: widthPx,
          height: heightPx,
          background: "#fff8f0",
          border: "1px solid #d9cfc4",
          boxShadow: "0 8px 24px rgba(0,0,0,0.06)",
        }}
      >
        {panel("left")}
        {panel("right")}
        {showGuides ? (
          <>
            <div
              title={labels.gapLabel}
              style={{
                position: "absolute",
                left: regions.gapStartMm * scale,
                top: 0,
                width: regions.gapWidthMm * scale,
                height: "100%",
                background: "repeating-linear-gradient(135deg,#f0e6da 0 6px,#e8dccf 6px 12px)",
                borderLeft: "1px dashed #c24712",
                borderRight: "1px dashed #c24712",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 10,
                color: "#c24712",
                letterSpacing: "0.06em",
                textTransform: "uppercase",
              }}
            >
              {labels.gapLabel}
            </div>
            <div
              style={{
                position: "absolute",
                left: 4,
                bottom: 4,
                fontSize: 10,
                color: "#c24712",
                background: "rgba(255,255,255,0.85)",
                padding: "2px 6px",
              }}
            >
              {labels.pass1Zone}
            </div>
            <div
              style={{
                position: "absolute",
                right: 4,
                bottom: 4,
                fontSize: 10,
                color: "#c24712",
                background: "rgba(255,255,255,0.85)",
                padding: "2px 6px",
              }}
            >
              {labels.pass2Zone}
            </div>
          </>
        ) : null}
      </div>
      <p style={{ fontSize: 12, color: "#5c574f", marginTop: 8 }}>
        {CARD_WIDTH_MM} × {CARD_HEIGHT_MM} mm ·{" "}
        {locale === "vi" ? template.nameVi : template.nameEn}
      </p>
    </div>
  );
}

export function CardsWizard({
  locale,
  calibration,
  labels,
}: {
  locale: AdminLocale;
  calibration: CardCalibration;
  labels: Labels;
}) {
  const [step, setStep] = useState<Step>("template");
  const [templateId, setTemplateId] = useState<CardTemplateId>("ornate");
  const [left, setLeft] = useState<CardSideCopy>(
    CARD_TEMPLATES[0]!.leftDefault,
  );
  const [right, setRight] = useState<CardSideCopy>(
    CARD_TEMPLATES[0]!.rightDefault,
  );
  const [warnings, setWarnings] = useState<OverflowWarning[]>([]);
  const [pending, startTransition] = useTransition();
  const [pass1Done, setPass1Done] = useState(false);
  const [flipConfirmed, setFlipConfirmed] = useState(false);
  const [pass2Done, setPass2Done] = useState(false);
  const [files, setFiles] = useState<{
    pass1?: { filename: string; base64: string };
    pass2?: { filename: string; base64: string };
  }>({});
  const [digitalNote, setDigitalNote] = useState("");
  const [error, setError] = useState("");

  const job: CardJobInput = useMemo(
    () => ({ templateId, left, right }),
    [templateId, left, right],
  );

  useEffect(() => {
    const t = getCardTemplate(templateId);
    setLeft(t.leftDefault);
    setRight(t.rightDefault);
  }, [templateId]);

  useEffect(() => {
    let cancelled = false;
    startTransition(async () => {
      const res = await checkCardOverflowAction(job);
      if (cancelled || !res.ok) return;
      setWarnings(res.warnings);
    });
    return () => {
      cancelled = true;
    };
  }, [job]);

  function selectTemplate(id: CardTemplateId) {
    setTemplateId(id);
    setStep("text");
    setPass1Done(false);
    setPass2Done(false);
    setFlipConfirmed(false);
    setFiles({});
  }

  function generatePdfs() {
    setError("");
    startTransition(async () => {
      const res = await generateCardPdfsAction(job);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setWarnings(res.warnings);
      setFiles(res.files);
      setDigitalNote(
        locale === "vi"
          ? res.verifiedDigital.noteVi
          : res.verifiedDigital.noteEn,
      );
    });
  }

  const steps: { id: Step; label: string }[] = [
    { id: "template", label: labels.stepTemplate },
    { id: "text", label: labels.stepText },
    { id: "preview", label: labels.stepPreview },
    { id: "print", label: labels.stepPrint },
  ];

  return (
    <div>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 8,
          marginBottom: 20,
        }}
      >
        {steps.map((s, i) => (
          <button
            key={s.id}
            type="button"
            className="admin-btn secondary admin-btn-sm"
            style={{
              opacity: step === s.id ? 1 : 0.65,
              borderColor: step === s.id ? "#c24712" : undefined,
            }}
            onClick={() => {
              if (s.id === "template" || (s.id === "text" && templateId)) {
                setStep(s.id);
              }
              if (s.id === "preview" && templateId) setStep("preview");
              if (s.id === "print" && templateId) setStep("print");
            }}
          >
            {i + 1}. {s.label}
          </button>
        ))}
        <Link
          href="/admin/cards/calibrate"
          className="admin-btn secondary admin-btn-sm"
          style={{ marginLeft: "auto" }}
        >
          {labels.calibrateLink}
        </Link>
      </div>

      {step === "template" ? (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))",
            gap: 16,
          }}
        >
          {CARD_TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => selectTemplate(t.id)}
              className="admin-card"
              style={{
                textAlign: "left",
                cursor: "pointer",
                border:
                  templateId === t.id
                    ? "2px solid #c24712"
                    : "1px solid #e5ddd3",
                background: "#fffaf4",
              }}
            >
              <div
                style={{
                  height: 72,
                  borderRadius: 8,
                  background: t.thumbSrc
                    ? `center / cover no-repeat url(${t.thumbSrc})`
                    : `linear-gradient(90deg,#fff 0 42%,#f0e6da 42% 58%,#fff 58% 100%)`,
                  border: "1px solid #e5ddd3",
                  marginBottom: 12,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "0 16px",
                  color: t.thumbSrc ? "transparent" : t.accent,
                  fontFamily: t.font === "serif" ? "Georgia, serif" : "system-ui",
                  fontSize: 11,
                  fontWeight: 700,
                }}
              >
                {!t.thumbSrc ? (
                  <>
                    <span
                      style={{
                        border: t.showOrnateFrame
                          ? `1.5px solid ${t.accent}`
                          : undefined,
                        borderRadius: 10,
                        padding: "4px 6px",
                        maxWidth: "40%",
                        overflow: "hidden",
                      }}
                    >
                      {t.leftDefault.text.slice(0, 14)}
                    </span>
                    <span style={{ opacity: 0.45, fontSize: 9 }}>gap</span>
                    <span
                      style={{
                        border: t.showOrnateFrame
                          ? `1.5px solid ${t.accent}`
                          : undefined,
                        borderRadius: 10,
                        padding: "4px 6px",
                        maxWidth: "40%",
                        overflow: "hidden",
                      }}
                    >
                      {t.rightDefault.text.slice(0, 14)}
                    </span>
                  </>
                ) : null}
              </div>
              <strong style={{ fontFamily: "serif", fontSize: 20 }}>
                {locale === "vi" ? t.nameVi : t.nameEn}
              </strong>
              <p style={{ fontSize: 13, color: "#5c574f", marginBottom: 0 }}>
                {locale === "vi" ? t.blurbVi : t.blurbEn}
              </p>
            </button>
          ))}
        </div>
      ) : null}

      {step === "text" ? (
        <div>
          <div
            className="admin-grid-2"
            style={{ gap: 16, alignItems: "start" }}
          >
            <SideFields
              side="left"
              value={left}
              onChange={setLeft}
              label={
                locale === "vi"
                  ? getCardTemplate(templateId).leftLabelVi
                  : getCardTemplate(templateId).leftLabelEn
              }
              labels={labels}
            />
            <SideFields
              side="right"
              value={right}
              onChange={setRight}
              label={
                locale === "vi"
                  ? getCardTemplate(templateId).rightLabelVi
                  : getCardTemplate(templateId).rightLabelEn
              }
              labels={labels}
            />
          </div>
          {warnings.length > 0 ? (
            <div
              className="admin-card"
              style={{
                marginTop: 16,
                borderColor: "#c24712",
                borderWidth: 1,
                borderStyle: "solid",
              }}
            >
              <strong>{labels.overflowTitle}</strong>
              <ul style={{ marginBottom: 0 }}>
                {warnings.map((w) => (
                  <li key={w.side}>
                    {locale === "vi" ? w.messageVi : w.messageEn}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
            <button
              type="button"
              className="admin-btn secondary"
              onClick={() => setStep("template")}
            >
              {labels.back}
            </button>
            <button
              type="button"
              className="admin-btn"
              onClick={() => setStep("preview")}
            >
              {labels.next}
            </button>
          </div>
        </div>
      ) : null}

      {step === "preview" ? (
        <div>
          <CardPreview
            job={job}
            calibration={calibration}
            locale={locale}
            labels={labels}
            showGuides
          />
          {warnings.length > 0 ? (
            <div
              className="admin-card"
              style={{
                marginTop: 16,
                borderColor: "#c24712",
                borderWidth: 1,
                borderStyle: "solid",
              }}
            >
              <strong>{labels.overflowTitle}</strong>
              <ul style={{ marginBottom: 0 }}>
                {warnings.map((w) => (
                  <li key={w.side}>
                    {locale === "vi" ? w.messageVi : w.messageEn}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
            <button
              type="button"
              className="admin-btn secondary"
              onClick={() => setStep("text")}
            >
              {labels.back}
            </button>
            <button
              type="button"
              className="admin-btn"
              onClick={() => {
                setStep("print");
                if (!files.pass1) generatePdfs();
              }}
            >
              {labels.next}
            </button>
          </div>
        </div>
      ) : null}

      {step === "print" ? (
        <div className="admin-card" style={{ maxWidth: 720 }}>
          <p style={{ marginTop: 0 }}>{labels.stageNote}</p>
          <ol style={{ lineHeight: 1.7, paddingLeft: 20 }}>
            <li>{labels.printIntro}</li>
            <li>
              <button
                type="button"
                className="admin-btn"
                disabled={pending || !files.pass1}
                onClick={() => {
                  if (!files.pass1) {
                    generatePdfs();
                    return;
                  }
                  downloadBase64(files.pass1.filename, files.pass1.base64);
                  setPass1Done(true);
                }}
              >
                {pending ? labels.generating : labels.printPass1}
              </button>
              <span style={{ marginLeft: 8, fontSize: 13 }}>
                ({labels.downloadPass1})
              </span>
            </li>
            {pass1Done ? (
              <>
                <li>{labels.waitDry}</li>
                <li>{labels.flipInstruct}</li>
                <li>
                  <label
                    style={{
                      display: "inline-flex",
                      gap: 8,
                      alignItems: "center",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={flipConfirmed}
                      onChange={(e) => setFlipConfirmed(e.target.checked)}
                    />
                    {labels.confirmFlip}
                  </label>
                </li>
                <li>
                  <button
                    type="button"
                    className="admin-btn"
                    disabled={!flipConfirmed || pending || !files.pass2}
                    onClick={() => {
                      if (!files.pass2) return;
                      downloadBase64(files.pass2.filename, files.pass2.base64);
                      setPass2Done(true);
                    }}
                  >
                    {labels.printPass2}
                  </button>
                  <span style={{ marginLeft: 8, fontSize: 13 }}>
                    ({labels.downloadPass2})
                  </span>
                </li>
              </>
            ) : null}
          </ol>

          {pass2Done ? (
            <p
              style={{
                background: "#fff4eb",
                border: "1px solid #e7cbb8",
                padding: 12,
                borderRadius: 8,
              }}
            >
              {labels.bothSent}
            </p>
          ) : null}

          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 12 }}>
            <button
              type="button"
              className="admin-btn secondary"
              disabled={pending}
              onClick={() => generatePdfs()}
            >
              {pending ? labels.generating : labels.downloadBoth}
            </button>
            {files.pass1 && files.pass2 ? (
              <>
                <button
                  type="button"
                  className="admin-btn secondary admin-btn-sm"
                  onClick={() =>
                    downloadBase64(files.pass1!.filename, files.pass1!.base64)
                  }
                >
                  PDF 1
                </button>
                <button
                  type="button"
                  className="admin-btn secondary admin-btn-sm"
                  onClick={() =>
                    downloadBase64(files.pass2!.filename, files.pass2!.base64)
                  }
                >
                  PDF 2
                </button>
              </>
            ) : null}
            <button
              type="button"
              className="admin-btn secondary"
              onClick={() => setStep("preview")}
            >
              {labels.back}
            </button>
          </div>

          {digitalNote ? (
            <p style={{ fontSize: 13, color: "#5c574f", marginTop: 16 }}>
              <strong>{labels.digitalNote}</strong> {digitalNote}
            </p>
          ) : null}
          {error ? (
            <p style={{ color: "#c24712", marginTop: 12 }}>{error}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

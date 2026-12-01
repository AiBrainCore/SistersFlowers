"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import { saveJournalPostAction } from "@/app/admin/actions";
import type { AdminDictionary } from "@/i18n/admin-dictionaries";
import type { JournalPostPublic } from "@/lib/journal";
import { JournalRichEditor } from "@/components/admin/journal-rich-editor";
import { isJournalHtml, markdownLiteToHtml } from "@/lib/journal-html";

function asEditorHtml(body: string | undefined) {
  if (!body) return "";
  return isJournalHtml(body) ? body : markdownLiteToHtml(body);
}

export function JournalForm({
  post,
  t,
}: {
  post?: JournalPostPublic;
  t: AdminDictionary;
}) {
  const [lang, setLang] = useState<"en" | "vi" | "ru" | "ko" | "zh">("en");
  const [preview, setPreview] = useState(false);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [clearCover, setClearCover] = useState(false);

  const bodyEn = asEditorHtml(post?.bodyEn);
  const bodyVi = asEditorHtml(post?.bodyVi);
  const bodyRu = asEditorHtml(post?.bodyRu);
  const bodyKo = asEditorHtml(post?.bodyKo);
  const bodyZh = asEditorHtml(post?.bodyZh);
  const bodyByLang = {
    en: bodyEn,
    vi: bodyVi,
    ru: bodyRu,
    ko: bodyKo,
    zh: bodyZh,
  } as const;
  const slugHint = post?.slug || "draft";

  const shownCover = useMemo(() => {
    if (clearCover) return null;
    if (coverPreview) return coverPreview;
    return post?.coverImage || null;
  }, [clearCover, coverPreview, post?.coverImage]);

  return (
    <form
      action={saveJournalPostAction}
      className="admin-card"
      encType="multipart/form-data"
    >
      {post?.id ? <input type="hidden" name="id" value={post.id} /> : null}
      <input
        type="hidden"
        name="existingCover"
        value={clearCover ? "" : post?.coverImage || ""}
      />
      <input type="hidden" name="clearCover" value={clearCover ? "1" : ""} />

      <div className="admin-grid-2">
        <label className="admin-field">
          <span>{t.journal.titleEn}</span>
          <input name="titleEn" required defaultValue={post?.titleEn} />
        </label>
        <label className="admin-field">
          <span>{t.journal.titleVi}</span>
          <input name="titleVi" required defaultValue={post?.titleVi} />
        </label>
        <label className="admin-field">
          <span>Title RU</span>
          <input name="titleRu" defaultValue={post?.titleRu || ""} />
        </label>
        <label className="admin-field">
          <span>Title KO</span>
          <input name="titleKo" defaultValue={post?.titleKo || ""} />
        </label>
        <label className="admin-field">
          <span>Title ZH</span>
          <input name="titleZh" defaultValue={post?.titleZh || ""} />
        </label>
      </div>

      <div className="admin-grid-2">
        <label className="admin-field">
          <span>{t.common.slug}</span>
          <input
            name="slug"
            defaultValue={post?.slug}
            placeholder={t.journal.slugPlaceholder}
          />
        </label>
        <label className="admin-field">
          <span>{t.common.sort}</span>
          <input
            name="sortOrder"
            type="number"
            defaultValue={post?.sortOrder ?? 0}
          />
        </label>
      </div>

      <div className="admin-grid-2">
        <label className="admin-field">
          <span>{t.journal.kind}</span>
          <select name="kind" defaultValue={post?.kind ?? "tip"}>
            <option value="tip">{t.journal.kindTip}</option>
            <option value="story">{t.journal.kindStory}</option>
            <option value="news">{t.journal.kindNews}</option>
            <option value="partnership">{t.journal.kindPartnership}</option>
          </select>
        </label>
        <label className="admin-field">
          <span>{t.journal.cityScope}</span>
          <select name="cityScope" defaultValue={post?.cityScope ?? "both"}>
            <option value="both">{t.journal.cityBoth}</option>
            <option value="danang">Da Nang</option>
            <option value="dalat">Da Lat</option>
          </select>
        </label>
      </div>

      <fieldset
        style={{
          border: "1px solid rgba(45,58,40,0.12)",
          borderRadius: 12,
          padding: 14,
          marginBottom: 16,
          background: "#fffaf5",
        }}
      >
        <legend
          style={{
            fontSize: 12,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            opacity: 0.75,
            padding: "0 6px",
          }}
        >
          {t.journal.cover}
        </legend>
        <p style={{ fontSize: 13, opacity: 0.7, marginTop: 0 }}>
          {t.journal.coverHint}
        </p>
        {shownCover ? (
          <div
            style={{
              position: "relative",
              width: "100%",
              maxWidth: 420,
              aspectRatio: "16 / 9",
              marginBottom: 12,
              borderRadius: 12,
              overflow: "hidden",
              background: "#eee",
            }}
          >
            <Image
              src={shownCover}
              alt={post?.coverAltEn || ""}
              fill
              className="object-cover"
              unoptimized
            />
          </div>
        ) : (
          <p style={{ fontSize: 13, opacity: 0.55 }}>{t.journal.coverEmpty}</p>
        )}
        <label className="admin-field">
          <span>{t.journal.coverChange}</span>
          <input
            name="cover"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) {
                setCoverPreview(null);
                return;
              }
              setClearCover(false);
              setCoverPreview(URL.createObjectURL(file));
            }}
          />
        </label>
        <div className="admin-grid-2">
          <label className="admin-field">
            <span>Cover alt EN</span>
            <input name="coverAltEn" defaultValue={post?.coverAltEn || ""} />
          </label>
          <label className="admin-field">
            <span>Cover alt VI</span>
            <input name="coverAltVi" defaultValue={post?.coverAltVi || ""} />
          </label>
        </div>
        {post?.coverImage || coverPreview ? (
          <label
            className="admin-field"
            style={{ display: "flex", alignItems: "center", gap: 8 }}
          >
            <input
              type="checkbox"
              checked={clearCover}
              onChange={(e) => {
                setClearCover(e.target.checked);
                if (e.target.checked) setCoverPreview(null);
              }}
              style={{ width: "auto" }}
            />
            <span style={{ margin: 0 }}>{t.journal.coverRemove}</span>
          </label>
        ) : null}
      </fieldset>

      <label className="admin-field">
        <span>{t.journal.excerptEn}</span>
        <textarea name="excerptEn" rows={2} defaultValue={post?.excerptEn} />
      </label>
      <label className="admin-field">
        <span>{t.journal.excerptVi}</span>
        <textarea name="excerptVi" rows={2} defaultValue={post?.excerptVi} />
      </label>
      <label className="admin-field">
        <span>Excerpt RU</span>
        <textarea name="excerptRu" rows={2} defaultValue={post?.excerptRu || ""} />
      </label>
      <label className="admin-field">
        <span>Excerpt KO</span>
        <textarea name="excerptKo" rows={2} defaultValue={post?.excerptKo || ""} />
      </label>
      <label className="admin-field">
        <span>Excerpt ZH</span>
        <textarea name="excerptZh" rows={2} defaultValue={post?.excerptZh || ""} />
      </label>

      <div
        style={{
          display: "flex",
          gap: 8,
          marginBottom: 10,
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        {(
          [
            ["en", "English"],
            ["vi", "Tiếng Việt"],
            ["ru", "Русский"],
            ["ko", "한국어"],
            ["zh", "中文"],
          ] as const
        ).map(([code, label]) => (
          <button
            key={code}
            type="button"
            className="admin-btn secondary"
            onClick={() => setLang(code)}
            style={{ opacity: lang === code ? 1 : 0.55 }}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          className="admin-btn secondary"
          onClick={() => setPreview((v) => !v)}
        >
          {preview ? "Edit" : "Preview"}
        </button>
        <span style={{ fontSize: 12, opacity: 0.65 }}>{t.journal.imageTip}</span>
      </div>

      {(
        [
          ["en", t.journal.bodyEn, bodyEn, "English article body…"],
          ["vi", t.journal.bodyVi, bodyVi, "Nội dung bài tiếng Việt…"],
          ["ru", "Body RU", bodyRu, "Текст статьи на русском…"],
          ["ko", "Body KO", bodyKo, "한국어 본문…"],
          ["zh", "Body ZH", bodyZh, "中文正文…"],
        ] as const
      ).map(([code, label, html, placeholder]) => (
        <div
          key={code}
          style={{ display: lang === code && !preview ? "block" : "none" }}
        >
          <p style={{ fontSize: 12, opacity: 0.7, marginBottom: 6 }}>{label}</p>
          <JournalRichEditor
            name={`body${code[0].toUpperCase()}${code.slice(1)}`}
            locale={code === "vi" ? "vi" : "en"}
            initialHtml={html}
            placeholder={placeholder}
            postSlug={slugHint}
          />
        </div>
      ))}

      {preview ? (
        <div
          className="admin-card"
          style={{ background: "#fffaf5", marginBottom: 16 }}
        >
          <p
            style={{
              fontSize: 11,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              opacity: 0.6,
            }}
          >
            Preview · {lang.toUpperCase()}
          </p>
          <div
            className="journal-article-body"
            dangerouslySetInnerHTML={{
              __html: bodyByLang[lang],
            }}
          />
          <p style={{ fontSize: 12, opacity: 0.55, marginTop: 8 }}>
            Live preview uses last saved HTML until you save again.
          </p>
        </div>
      ) : null}

      <fieldset style={{ border: "none", padding: 0, marginBottom: 16 }}>
        <legend
          style={{
            fontSize: 12,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            opacity: 0.7,
            marginBottom: 8,
          }}
        >
          SEO
        </legend>
        <div className="admin-grid-2">
          <label className="admin-field">
            <span>SEO title EN</span>
            <input name="seoTitleEn" defaultValue={post?.seoTitleEn || ""} />
          </label>
          <label className="admin-field">
            <span>SEO title VI</span>
            <input name="seoTitleVi" defaultValue={post?.seoTitleVi || ""} />
          </label>
          <label className="admin-field">
            <span>SEO title RU</span>
            <input name="seoTitleRu" defaultValue={post?.seoTitleRu || ""} />
          </label>
          <label className="admin-field">
            <span>SEO title KO</span>
            <input name="seoTitleKo" defaultValue={post?.seoTitleKo || ""} />
          </label>
          <label className="admin-field">
            <span>SEO title ZH</span>
            <input name="seoTitleZh" defaultValue={post?.seoTitleZh || ""} />
          </label>
        </div>
        <label className="admin-field">
          <span>Meta description EN</span>
          <textarea
            name="seoDescriptionEn"
            rows={2}
            defaultValue={post?.seoDescriptionEn || ""}
          />
        </label>
        <label className="admin-field">
          <span>Meta description VI</span>
          <textarea
            name="seoDescriptionVi"
            rows={2}
            defaultValue={post?.seoDescriptionVi || ""}
          />
        </label>
        <label className="admin-field">
          <span>Meta description RU</span>
          <textarea
            name="seoDescriptionRu"
            rows={2}
            defaultValue={post?.seoDescriptionRu || ""}
          />
        </label>
        <label className="admin-field">
          <span>Meta description KO</span>
          <textarea
            name="seoDescriptionKo"
            rows={2}
            defaultValue={post?.seoDescriptionKo || ""}
          />
        </label>
        <label className="admin-field">
          <span>Meta description ZH</span>
          <textarea
            name="seoDescriptionZh"
            rows={2}
            defaultValue={post?.seoDescriptionZh || ""}
          />
        </label>
        <div className="admin-grid-2">
          <label className="admin-field">
            <span>Cover alt RU</span>
            <input name="coverAltRu" defaultValue={post?.coverAltRu || ""} />
          </label>
          <label className="admin-field">
            <span>Cover alt KO</span>
            <input name="coverAltKo" defaultValue={post?.coverAltKo || ""} />
          </label>
          <label className="admin-field">
            <span>Cover alt ZH</span>
            <input name="coverAltZh" defaultValue={post?.coverAltZh || ""} />
          </label>
        </div>
      </fieldset>

      <label
        className="admin-field"
        style={{ display: "flex", alignItems: "center", gap: 8 }}
      >
        <input
          type="checkbox"
          name="published"
          defaultChecked={post?.published ?? false}
          style={{ width: "auto" }}
        />
        <span style={{ margin: 0 }}>{t.journal.published}</span>
      </label>

      <button type="submit" className="admin-btn">
        {t.journal.save}
      </button>
    </form>
  );
}

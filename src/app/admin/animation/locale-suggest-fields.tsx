"use client";

import { useState } from "react";
import { STUDIO_LOCALES, suggestStudioLocales, type StudioLocale } from "@/features/animation-studio/locale-suggest";

const SUFFIX: Record<StudioLocale, "En" | "Vi" | "Ru" | "Ko" | "Zh"> = {
  en: "En",
  vi: "Vi",
  ru: "Ru",
  ko: "Ko",
  zh: "Zh",
};

export function LocaleSuggestFields({
  labels,
  includeSynopsis,
}: {
  labels: {
    sourceLanguage: string;
    suggestTranslations: string;
    translationReview: string;
    translationNeedsReview: string;
    confirmTranslations: string;
    paidTranslationOff: string;
    allowPaidTranslation: string;
    titleLabel: string;
    synopsis: string;
  };
  includeSynopsis?: boolean;
}) {
  const [source, setSource] = useState<StudioLocale>("vi");
  const [title, setTitle] = useState("");
  const [synopsis, setSynopsis] = useState("");
  const [titles, setTitles] = useState<Record<StudioLocale, string>>({ en: "", vi: "", ru: "", ko: "", zh: "" });
  const [synopses, setSynopses] = useState<Record<StudioLocale, string>>({ en: "", vi: "", ru: "", ko: "", zh: "" });
  const [needsReview, setNeedsReview] = useState(false);

  function suggest() {
    const nextTitle = suggestStudioLocales(source, title);
    const nextSynopsis = suggestStudioLocales(source, synopsis);
    setTitles(nextTitle.values);
    setSynopses(nextSynopsis.values);
    setNeedsReview(nextTitle.needsReview || nextSynopsis.needsReview);
  }

  return (
    <div className="admin-animation-stack">
      <label className="admin-field">
        <span>{labels.sourceLanguage}</span>
        <select value={source} onChange={(event) => setSource(event.target.value as StudioLocale)}>
          {STUDIO_LOCALES.map((locale) => (
            <option key={locale} value={locale}>{locale}</option>
          ))}
        </select>
      </label>
      <label className="admin-field">
        <span>{labels.titleLabel}</span>
        <input value={title} onChange={(event) => setTitle(event.target.value)} required />
      </label>
      {includeSynopsis ? (
        <label className="admin-field">
          <span>{labels.synopsis}</span>
          <textarea value={synopsis} onChange={(event) => setSynopsis(event.target.value)} required />
        </label>
      ) : null}
      <button className="admin-btn secondary" type="button" onClick={suggest}>{labels.suggestTranslations}</button>
      <p>{labels.translationReview}</p>
      {needsReview ? <p>{labels.translationNeedsReview}</p> : null}
      <p>{labels.paidTranslationOff}</p>
      <label className="admin-animation-inline">
        <input type="checkbox" name="allowPaidTranslation" disabled />
        <span>{labels.allowPaidTranslation}</span>
      </label>
      {STUDIO_LOCALES.map((locale) => (
        <label className="admin-field" key={`title-${locale}`}>
          <span>{labels.titleLabel} {locale.toUpperCase()}</span>
          <input
            name={`title${SUFFIX[locale]}`}
            value={titles[locale]}
            onChange={(event) => setTitles((current) => ({ ...current, [locale]: event.target.value }))}
            required
          />
        </label>
      ))}
      {includeSynopsis ? STUDIO_LOCALES.map((locale) => (
        <label className="admin-field" key={`synopsis-${locale}`}>
          <span>{labels.synopsis} {locale.toUpperCase()}</span>
          <input
            name={`synopsis${SUFFIX[locale]}`}
            value={synopses[locale]}
            onChange={(event) => setSynopses((current) => ({ ...current, [locale]: event.target.value }))}
            required
          />
        </label>
      )) : null}
      <label className="admin-animation-inline">
        <input type="checkbox" required />
        <span>{labels.confirmTranslations}</span>
      </label>
    </div>
  );
}

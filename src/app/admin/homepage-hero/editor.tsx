"use client";

import { startTransition, useActionState, useEffect, useMemo, useRef, type FormEvent } from "react";
import { localeNativeLabels, locales, type Locale } from "@/i18n/config";
import type { AdminDictionary } from "@/i18n/admin-dictionaries";
import {
  HOME_HERO_TEMPLATES,
  type HomeHeroCampaign,
  type HomeHeroSettings,
} from "@/lib/homepage-hero";
import {
  HOME_HERO_CITIES,
  HOME_HERO_COPY_FIELDS,
  HOME_HERO_COPY_MAX,
  HOME_HERO_HREF_MAX,
  HOME_HERO_NAME_MAX,
  HOME_HERO_POSITION_MAX,
  HOME_HERO_REQUIRED_COPY_FIELDS,
  homeHeroVietnamInput,
} from "@/lib/homepage-hero-validation";
import { deleteHomeHeroCampaign, saveHomeHeroCampaign, saveHomeHeroLayout, type HomeHeroActionState } from "./actions";
import styles from "./hero-admin.module.css";

type Labels = Pick<AdminDictionary, "homeHero" | "common" | "nav">;

function submitWithoutReset(
  event: FormEvent<HTMLFormElement>, dispatch: (form: FormData) => void,
) {
  // React resets uncontrolled inputs after a fulfilled action, even when it
  // returns a validation error. Retain all five translations on failed saves.
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  startTransition(() => dispatch(form));
}

function Status({ state, t }: { state: HomeHeroActionState; t: Labels }) {
  const issue = state.issue;
  return issue
    ? <p role="alert" className="admin-banner-err">
      {issue.locale && `${localeNativeLabels[issue.locale]} · `}
      {issue.field && `${t.homeHero.fields[issue.field]}: `}
      {t.homeHero[issue.code]}
    </p>
    : state.saved ? <p role="status" className="admin-banner-ok">{t.common.saved}</p> : null;
}

export function LayoutEditor({
  settings, t,
}: { settings: Omit<HomeHeroSettings, "campaigns">; t: Labels }) {
  const [state, dispatch, pending] = useActionState(saveHomeHeroLayout, {});
  const c = t.homeHero;
  return (
    <section className={`admin-card ${styles.card}`}>
      <h2>{c.layout}</h2>
      <form action={dispatch} onSubmit={(event) => submitWithoutReset(event, dispatch)} aria-busy={pending}>
        <fieldset disabled={pending} className={styles.form}>
          <label className="admin-field">
            <span>{c.template}</span>
            <select name="template" defaultValue={settings.template}>
              {HOME_HERO_TEMPLATES.map((template) => <option key={template} value={template}>{c.templates[template]}</option>)}
            </select>
          </label>
          <label className={styles.check}><input name="autoplay" type="checkbox" defaultChecked={settings.autoplay} /> {c.autoplay}</label>
          <label className={styles.check}><input name="christmasEnabled" type="checkbox" defaultChecked={settings.christmasEnabled} /> {c.christmas}</label>
          <button type="submit" className="admin-btn">{t.common.save}</button>
        </fieldset>
        <Status state={state} t={t} />
      </form>
    </section>
  );
}

export function CampaignEditor({
  campaign, locale, t, newlySaved,
}: { campaign?: HomeHeroCampaign; locale: Locale; t: Labels; newlySaved: boolean }) {
  const campaignId = campaign?.id ?? null;
  const save = useMemo(() => saveHomeHeroCampaign.bind(null, campaignId), [campaignId]);
  const remove = useMemo(() => deleteHomeHeroCampaign.bind(null, campaignId ?? ""), [campaignId]);
  const [state, dispatch, pending] = useActionState(save, {});
  const [deleteState, dispatchDelete, deleting] = useActionState(remove, {});
  const formRef = useRef<HTMLFormElement>(null);
  const c = t.homeHero;
  const busy = pending || deleting;

  useEffect(() => {
    if (!state.saved) return;
    for (const key of ["desktopPhoto", "mobilePhoto", "clearMobile"]) {
      const field = formRef.current?.elements.namedItem(key);
      if (field instanceof HTMLInputElement) {
        if (field.type === "file") field.value = "";
        else field.checked = false;
      }
    }
  }, [state]);

  return (
    <section id="campaign-editor" className={`admin-card ${styles.card}`}>
      <h2>{campaign ? c.editCampaign : c.addCampaign}</h2>
      <form ref={formRef} action={dispatch} noValidate aria-busy={busy}
        onSubmit={(event) => submitWithoutReset(event, dispatch)}>
        <fieldset disabled={busy} className={styles.form}>
          <div className={styles.fields}>
            <label className="admin-field">
              <span>{c.name}</span>
              <input name="name" defaultValue={campaign?.name} required maxLength={HOME_HERO_NAME_MAX} />
            </label>
            <label className="admin-field">
              <span>{c.href}</span>
              <input name="href" defaultValue={campaign?.href} placeholder="/shop" required maxLength={HOME_HERO_HREF_MAX} aria-describedby="hero-href-hint" />
              <small id="hero-href-hint">{c.hrefHint}</small>
            </label>
            <label className="admin-field">
              <span>{c.city}</span>
              <select name="city" defaultValue={campaign?.city ?? "all"}>
                {HOME_HERO_CITIES.map((city) => <option key={city} value={city}>
                  {city === "all" ? t.nav.cityBoth : city === "danang" ? t.nav.cityDaNang : t.nav.cityDaLat}
                </option>)}
              </select>
            </label>
            <label className="admin-field">
              <span>{c.sort}</span>
              <input name="position" type="number" min="0" max={HOME_HERO_POSITION_MAX} step="1"
                required defaultValue={campaign?.position ?? 0} aria-describedby="hero-sort-hint" />
              <small id="hero-sort-hint">{c.sortHint}</small>
            </label>
            <label className="admin-field">
              <span>{c.startsAt}</span>
              <input name="startsAt" type="datetime-local" step="1" defaultValue={homeHeroVietnamInput(campaign?.startsAt ?? "")} aria-describedby="hero-schedule-hint" />
            </label>
            <label className="admin-field">
              <span>{c.endsAt}</span>
              <input name="endsAt" type="datetime-local" step="1" defaultValue={homeHeroVietnamInput(campaign?.endsAt ?? "")} aria-describedby="hero-schedule-hint" />
            </label>
          </div>
          <p id="hero-schedule-hint" className={styles.hint}>{c.scheduleHint}</p>
          <label className={styles.check}><input type="checkbox" name="active" defaultChecked={campaign?.active ?? false} /> {t.common.active}</label>
          <p id="hero-photo-hint" className={styles.hint}>{c.photoHint}</p>
          <div className={styles.fields}>
            {(["desktop", "mobile"] as const).map((placement) => {
              const label = placement === "desktop" ? c.desktopPhoto : c.mobilePhoto;
              const src = placement === "desktop" ? campaign?.desktopImage : campaign?.mobileImage;
              return <div key={placement}>
                <label className="admin-field">
                  <span>{label}</span>
                  <input type="file" name={`${placement}Photo`} accept="image/jpeg,image/png,image/webp"
                    required={placement === "desktop" && !src} aria-describedby="hero-photo-hint" />
                </label>
                {src ? <a href={src} target="_blank" rel="noreferrer" className={styles.photoLink}>
                  {t.common.view} · {label}
                </a> : null}
                {placement === "mobile" && src ? <label className={styles.check}>
                  <input type="checkbox" name="clearMobile" /> {c.clearMobile}
                </label> : null}
              </div>;
            })}
          </div>
          <p className={styles.hint}>{c.copyIntro}</p>
          {locales.map((language) => (
            <details key={language} className={styles.copyGroup} open={language === locale || state.issue?.locale === language}>
              <summary lang={language}>{localeNativeLabels[language]}</summary>
              <div className={styles.fields}>
                {HOME_HERO_COPY_FIELDS.map((field) => {
                  const props = {
                    name: `${language}.${field}`,
                    lang: language,
                    defaultValue: campaign?.copy[language][field],
                    maxLength: HOME_HERO_COPY_MAX[field],
                    required: HOME_HERO_REQUIRED_COPY_FIELDS.some((key) => key === field),
                  };
                  return <label className="admin-field" key={field}>
                    <span>{c.fields[field]}</span>
                    {field === "body" ? <textarea {...props} rows={3} /> : <input {...props} />}
                  </label>;
                })}
              </div>
            </details>
          ))}
          <button type="submit" className="admin-btn">{t.common.save}</button>
        </fieldset>
        <Status state={state.saved || state.issue ? state : newlySaved ? { saved: true } : {}} t={t} />
      </form>
      {campaign ? (
        <form action={dispatchDelete} className={styles.deleteForm} aria-busy={deleting}
          onSubmit={(event) => { if (!window.confirm(c.deleteConfirm)) event.preventDefault(); }}>
          <button type="submit" className="admin-btn secondary" disabled={busy}>{t.common.delete}</button>
          <Status state={deleteState} t={t} />
        </form>
      ) : null}
    </section>
  );
}

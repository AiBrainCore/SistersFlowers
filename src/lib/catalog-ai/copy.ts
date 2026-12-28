import { createHash } from "node:crypto";

export const COPY_FIELDS = ["name", "tag", "blurb", "story", "seoTitle", "seoDescription", "imageAlt"] as const;
export const BASE_LOCALES = ["En", "Vi"] as const;
export const TARGET_LOCALES = ["Ru", "Ko", "Zh"] as const;
export const COPY_LOCALES = [...BASE_LOCALES, ...TARGET_LOCALES] as const;

export type CopyField = (typeof COPY_FIELDS)[number];
export type CopyLocale = (typeof COPY_LOCALES)[number];
export type CopyKey = `${CopyField}${CopyLocale}`;
export type CopyValues = Record<CopyKey, string>;

export const COPY_KEYS: CopyKey[] = COPY_FIELDS.flatMap((field) =>
  COPY_LOCALES.map((locale) => `${field}${locale}` as CopyKey),
);

export const COPY_LIMITS: Record<CopyField, number> = {
  name: 120,
  tag: 80,
  blurb: 400,
  story: 900,
  seoTitle: 90,
  seoDescription: 220,
  imageAlt: 200,
};

/** Fingerprints of copy that AI wrote. A changed value means staff took it over. */
export type CopyOwnership = Partial<Record<CopyKey, { value: string; source: string }>>;

export function fingerprint(...parts: string[]) {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 24);
}

export function normalizeCopy(value: unknown) {
  return typeof value === "string" ? value.replace(/\r\n/g, "\n").trim() : "";
}

export function readCopy(row: Partial<Record<CopyKey, string | null>>): CopyValues {
  const out = {} as CopyValues;
  for (const key of COPY_KEYS) out[key] = normalizeCopy(row[key]);
  return out;
}

export function parseOwnership(raw: unknown): CopyOwnership {
  const out: CopyOwnership = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const key of COPY_KEYS) {
    const entry = (raw as Record<string, unknown>)[key] as { value?: unknown; source?: unknown } | undefined;
    if (entry && typeof entry.value === "string" && typeof entry.source === "string") {
      out[key] = { value: entry.value, source: entry.source };
    }
  }
  return out;
}

export function isAiOwned(values: CopyValues, owned: CopyOwnership, key: CopyKey) {
  const entry = owned[key];
  return Boolean(entry && values[key] && entry.value === fingerprint(values[key]));
}

export function isStaffOwned(values: CopyValues, owned: CopyOwnership, key: CopyKey) {
  return Boolean(values[key]) && !isAiOwned(values, owned, key);
}

/** Drop ownership of fields staff edited or cleared. */
export function pruneOwnership(values: CopyValues, owned: CopyOwnership): CopyOwnership {
  const out: CopyOwnership = {};
  for (const key of COPY_KEYS) {
    if (isAiOwned(values, owned, key)) out[key] = owned[key];
  }
  return out;
}

export type CopyTask = { key: CopyKey; source: string };

function pendingTask(values: CopyValues, owned: CopyOwnership, key: CopyKey, source: string): CopyTask | null {
  if (isStaffOwned(values, owned, key)) return null;
  if (isAiOwned(values, owned, key) && owned[key]!.source === source) return null;
  return { key, source };
}

/** Context that generated EN/VI copy depends on: staff names, product type, and photo. */
export function generationContext(
  values: CopyValues,
  owned: CopyOwnership,
  product: { productType: string; imageHash: string },
) {
  const name = (key: CopyKey) => (isStaffOwned(values, owned, key) ? values[key] : "");
  return fingerprint("ctx", product.productType, product.imageHash, name("nameEn"), name("nameVi"));
}

/** EN/VI fields AI should write now. */
export function planBaseCopy(values: CopyValues, owned: CopyOwnership, context: string): CopyTask[] {
  const tasks: CopyTask[] = [];
  for (const field of COPY_FIELDS) {
    for (const locale of BASE_LOCALES) {
      const key = `${field}${locale}` as CopyKey;
      const other = `${field}${locale === "En" ? "Vi" : "En"}` as CopyKey;
      const source = isStaffOwned(values, owned, other)
        ? fingerprint("pair", other, values[other])
        : fingerprint("gen", context);
      const task = pendingTask(values, owned, key, source);
      if (task) tasks.push(task);
    }
  }
  return tasks;
}

/** RU/KO/ZH fields whose EN/VI original is new or changed. */
export function planTranslations(values: CopyValues, owned: CopyOwnership): CopyTask[] {
  const tasks: CopyTask[] = [];
  for (const field of COPY_FIELDS) {
    const en = values[`${field}En`];
    const vi = values[`${field}Vi`];
    if (!en && !vi) continue;
    const source = fingerprint("tr", en, vi);
    for (const locale of TARGET_LOCALES) {
      const task = pendingTask(values, owned, `${field}${locale}`, source);
      if (task) tasks.push(task);
    }
  }
  return tasks;
}

export function splitKey(key: CopyKey): { field: CopyField; locale: CopyLocale } {
  return { field: key.slice(0, -2) as CopyField, locale: key.slice(-2) as CopyLocale };
}

export function applyCopy(
  values: CopyValues,
  owned: CopyOwnership,
  tasks: CopyTask[],
  written: Partial<Record<CopyKey, string>>,
) {
  const nextValues = { ...values };
  const nextOwned = { ...owned };
  for (const task of tasks) {
    const value = normalizeCopy(written[task.key]);
    nextValues[task.key] = value;
    nextOwned[task.key] = { value: fingerprint(value), source: task.source };
  }
  return { values: nextValues, owned: nextOwned };
}

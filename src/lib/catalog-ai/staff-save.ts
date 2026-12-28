import { COPY_KEYS, normalizeCopy, pruneOwnership, type CopyKey, type CopyOwnership, type CopyValues } from "./copy";

export type FormSnapshot = {
  copy: Partial<Record<CopyKey, string>>;
  attributes: string[];
  categories: string[];
};

export function parseSnapshot(raw: unknown): FormSnapshot | null {
  if (typeof raw !== "string" || !raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<FormSnapshot>;
    if (!parsed || typeof parsed.copy !== "object" || !Array.isArray(parsed.attributes) || !Array.isArray(parsed.categories)) {
      return null;
    }
    return {
      copy: parsed.copy,
      attributes: parsed.attributes.map(String),
      categories: parsed.categories.map(String),
    };
  } catch {
    return null;
  }
}

/**
 * Keep a value AI wrote after the form was opened when staff left that field untouched.
 */
export function mergeStaffCopy(current: CopyValues, submitted: CopyValues, snapshot: FormSnapshot | null) {
  const merged = { ...submitted };
  if (!snapshot) return merged;
  for (const key of COPY_KEYS) {
    const opened = normalizeCopy(snapshot.copy[key]);
    if (submitted[key] === opened && current[key] !== opened) merged[key] = current[key];
  }
  return merged;
}

const sameSet = (a: string[], b: string[]) => {
  const left = new Set(a);
  const right = new Set(b);
  return left.size === right.size && [...left].every((id) => right.has(id));
};

export type AttributeRow = { attributeId: string; kind: string; confidence: number };

/** Untouched groups keep their current rows; edited groups become staff choices. */
export function mergeStaffAttributes(opts: {
  current: AttributeRow[];
  submitted: string[];
  snapshot: string[] | null;
  kindOf: Map<string, string>;
  staffGroups: string[];
}) {
  const groups = new Set(opts.staffGroups);
  const rows: AttributeRow[] = [];
  const kinds = new Set<string>([
    ...opts.current.map((row) => row.kind),
    ...opts.submitted.map((id) => opts.kindOf.get(id) || ""),
    ...(opts.snapshot || []).map((id) => opts.kindOf.get(id) || ""),
  ]);
  kinds.delete("");
  for (const kind of kinds) {
    const inKind = (id: string) => opts.kindOf.get(id) === kind;
    const current = opts.current.filter((row) => row.kind === kind);
    const submitted = [...new Set(opts.submitted.filter(inKind))];
    const opened = opts.snapshot ? opts.snapshot.filter(inKind) : current.map((row) => row.attributeId);
    if (sameSet(submitted, opened)) {
      rows.push(...current);
      continue;
    }
    groups.add(kind);
    for (const attributeId of submitted) rows.push({ attributeId, kind, confidence: 1 });
  }
  return { rows, staffGroups: [...groups] };
}

export function mergeStaffCategories(opts: {
  current: string[];
  submitted: string[];
  snapshot: string[] | null;
  occasionIds: Set<string>;
  aiCategories: string[];
  staffGroups: string[];
}) {
  const groups = new Set(opts.staffGroups);
  const isOccasion = (id: string) => opts.occasionIds.has(id);
  const opened = opts.snapshot ?? opts.current;
  const pick = (ids: string[], occasion: boolean) => [...new Set(ids.filter((id) => isOccasion(id) === occasion))];

  const otherSubmitted = pick(opts.submitted, false);
  const other = sameSet(otherSubmitted, pick(opened, false)) ? pick(opts.current, false) : otherSubmitted;

  const occasionSubmitted = pick(opts.submitted, true);
  let occasions = pick(opts.current, true);
  let aiCategories = opts.aiCategories.filter((id) => occasions.includes(id));
  if (!sameSet(occasionSubmitted, pick(opened, true))) {
    occasions = occasionSubmitted;
    aiCategories = [];
    groups.add("occasion");
  }
  return { categoryIds: [...other, ...occasions], aiCategories, staffGroups: [...groups] };
}

export function reconcileCopy(
  current: CopyValues,
  submitted: CopyValues,
  snapshot: FormSnapshot | null,
  owned: CopyOwnership,
) {
  const values = mergeStaffCopy(current, submitted, snapshot);
  return { values, owned: pruneOwnership(values, owned) };
}

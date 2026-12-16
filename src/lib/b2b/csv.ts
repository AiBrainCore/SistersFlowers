import {
  B2B_CSV_MAX_BYTES,
  B2B_CSV_MAX_ROWS,
  B2B_SEGMENTS,
  type B2bSegment,
  type B2bSourceType,
} from "@/lib/b2b/types";
import { isHttpUrl, normalizeB2bEmail } from "@/lib/b2b/email";

export type B2bCsvColumnKey =
  | "companyName"
  | "email"
  | "segment"
  | "department"
  | "sourceType"
  | "sourceUrl"
  | "firstScreening"
  | "skip";

export type B2bCsvRowDraft = {
  line: number;
  companyName: string;
  email: string;
  emailNormalized: string | null;
  segment: B2bSegment;
  department: string;
  sourceType: B2bSourceType;
  sourceUrl: string;
  firstScreening: boolean;
};

export type B2bCsvPreviewIssue = {
  line: number;
  code:
    | "missing_company"
    | "missing_email"
    | "invalid_email"
    | "invalid_source_url"
    | "duplicate_in_file"
    | "exists_in_db";
  detail?: string;
};

export type B2bCsvPreview = {
  headers: string[];
  mapping: Record<number, B2bCsvColumnKey>;
  valid: B2bCsvRowDraft[];
  issues: B2bCsvPreviewIssue[];
  totalDataRows: number;
};

const DEFAULT_HEADER_MAP: Record<string, B2bCsvColumnKey> = {
  pavadinimas: "companyName",
  name: "companyName",
  company: "companyName",
  companyname: "companyName",
  "el.paštas": "email",
  "el. pastas": "email",
  email: "email",
  tipas: "segment",
  type: "segment",
  segment: "segment",
  kontaktas: "department",
  department: "department",
  contact: "department",
  "šaltinio tipas": "sourceType",
  "saltinio tipas": "sourceType",
  sourcetype: "sourceType",
  "šaltinio nuoroda": "sourceUrl",
  "saltinio nuoroda": "sourceUrl",
  sourceurl: "sourceUrl",
  source: "sourceUrl",
  "pirmoji atranka": "firstScreening",
  firstscreening: "firstScreening",
  screening: "firstScreening",
};

function stripBom(text: string) {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function detectDelimiter(headerLine: string) {
  const commas = (headerLine.match(/,/g) || []).length;
  const semis = (headerLine.match(/;/g) || []).length;
  return semis > commas ? ";" : ",";
}

function parseCsvWithDelimiter(raw: string, delimiter: "," | ";"): string[][] {
  const text = stripBom(raw);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
        continue;
      }
      if (ch === '"') {
        inQuotes = false;
        continue;
      }
      cell += ch;
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      continue;
    }
    if (ch === delimiter) {
      row.push(cell);
      cell = "";
      continue;
    }
    if (ch === "\n") {
      row.push(cell);
      cell = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
      continue;
    }
    if (ch === "\r") continue;
    cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

export function parseB2bCsv(raw: string): string[][] {
  const stripped = stripBom(raw);
  const firstLine = stripped.split(/\r?\n/, 1)[0] || "";
  const delimiter = detectDelimiter(firstLine) as "," | ";";
  return parseCsvWithDelimiter(raw, delimiter);
}

function normHeader(h: string) {
  return h
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ");
}

export function guessColumnMapping(headers: string[]): Record<number, B2bCsvColumnKey> {
  const mapping: Record<number, B2bCsvColumnKey> = {};
  headers.forEach((header, index) => {
    const key = DEFAULT_HEADER_MAP[normHeader(header)];
    mapping[index] = key || "skip";
  });
  // Fallback positional for the documented format when headers unknown.
  if (!Object.values(mapping).includes("companyName") && headers.length >= 2) {
    mapping[0] = "companyName";
    mapping[1] = "email";
    if (headers[2] !== undefined) mapping[2] = "segment";
    if (headers[3] !== undefined) mapping[3] = "department";
    if (headers[4] !== undefined) mapping[4] = "sourceType";
    if (headers[5] !== undefined) mapping[5] = "sourceUrl";
    if (headers[6] !== undefined) mapping[6] = "firstScreening";
  }
  return mapping;
}

function mapSegment(raw: string): B2bSegment {
  const v = raw.trim().toLowerCase();
  if (!v) return "other";
  if (v.includes("hotel") || v.includes("khách sạn") || v.includes("khach san")) {
    return "hotel";
  }
  if (v.includes("apart")) return "apartment";
  if (v.includes("rest")) return "restaurant";
  if (v.includes("cafe") || v.includes("cà phê") || v.includes("ca phe")) {
    return "cafe";
  }
  if ((B2B_SEGMENTS as readonly string[]).includes(v)) return v as B2bSegment;
  return "other";
}

function mapSourceType(raw: string): B2bSourceType {
  const v = raw.trim().toLowerCase();
  if (v === "website" || v === "web") return "website";
  if (v === "csv") return "csv";
  if (v === "manual") return "manual";
  if (!v) return "csv";
  return "other";
}

function parseBoolTag(raw: string): boolean {
  const v = raw.trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "y" || v === "x" || v === "taip";
}

export function assertCsvLimits(bytes: number, dataRowCount: number) {
  if (bytes > B2B_CSV_MAX_BYTES) {
    throw new Error(`csv_too_large:${B2B_CSV_MAX_BYTES}`);
  }
  if (dataRowCount > B2B_CSV_MAX_ROWS) {
    throw new Error(`csv_too_many_rows:${B2B_CSV_MAX_ROWS}`);
  }
}

export function buildCsvPreview(input: {
  raw: string;
  existingNormalizedEmails: Set<string>;
  mapping?: Record<number, B2bCsvColumnKey>;
  defaultCitySlug?: string;
}): B2bCsvPreview {
  const bytes = Buffer.byteLength(input.raw, "utf8");
  const table = parseB2bCsv(input.raw);
  if (!table.length) {
    return { headers: [], mapping: {}, valid: [], issues: [], totalDataRows: 0 };
  }
  const headers = table[0]!.map((h) => h.trim());
  const dataRows = table.slice(1);
  assertCsvLimits(bytes, dataRows.length);

  const mapping = input.mapping || guessColumnMapping(headers);
  const issues: B2bCsvPreviewIssue[] = [];
  const valid: B2bCsvRowDraft[] = [];
  const seenInFile = new Set<string>();

  dataRows.forEach((cols, idx) => {
    const line = idx + 2; // 1-based with header
    const get = (key: B2bCsvColumnKey) => {
      const colIndex = Object.entries(mapping).find(([, k]) => k === key)?.[0];
      if (colIndex === undefined) return "";
      return (cols[Number(colIndex)] || "").trim();
    };

    const companyName = get("companyName");
    const emailRaw = get("email");
    const segment = mapSegment(get("segment"));
    const department = get("department");
    const sourceType = mapSourceType(get("sourceType"));
    const sourceUrl = get("sourceUrl");
    const firstScreening = parseBoolTag(get("firstScreening"));

    if (!companyName) {
      issues.push({ line, code: "missing_company" });
      return;
    }
    if (!emailRaw) {
      issues.push({ line, code: "missing_email" });
      return;
    }
    const emailNormalized = normalizeB2bEmail(emailRaw);
    if (!emailNormalized) {
      issues.push({ line, code: "invalid_email", detail: emailRaw });
      return;
    }
    if (!isHttpUrl(sourceUrl)) {
      issues.push({ line, code: "invalid_source_url", detail: sourceUrl });
      return;
    }
    if (seenInFile.has(emailNormalized)) {
      issues.push({ line, code: "duplicate_in_file", detail: emailNormalized });
      return;
    }
    seenInFile.add(emailNormalized);
    if (input.existingNormalizedEmails.has(emailNormalized)) {
      issues.push({ line, code: "exists_in_db", detail: emailNormalized });
      return;
    }

    valid.push({
      line,
      companyName,
      email: emailRaw.trim(),
      emailNormalized,
      segment,
      department,
      sourceType,
      sourceUrl,
      firstScreening,
    });
  });

  return {
    headers,
    mapping,
    valid,
    issues,
    totalDataRows: dataRows.length,
  };
}

/** Neutralize spreadsheet formula injection for CSV export cells. */
export function csvSafeCell(value: string) {
  const raw = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(raw)) return `'${raw}`;
  if (/[",\n\r;]/.test(raw)) return `"${raw.replace(/"/g, '""')}"`;
  return raw;
}

export function contactsToCsv(
  rows: Array<{
    companyName: string;
    email: string;
    segment: string;
    department: string;
    sourceType: string;
    sourceUrl: string;
    firstScreening: boolean;
  }>,
) {
  const header = [
    "Pavadinimas",
    "El. paštas",
    "Tipas",
    "Kontaktas",
    "Šaltinio tipas",
    "Šaltinio nuoroda",
    "Pirmoji atranka",
  ].join(",");
  const lines = rows.map((r) =>
    [
      csvSafeCell(r.companyName),
      csvSafeCell(r.email),
      csvSafeCell(r.segment),
      csvSafeCell(r.department),
      csvSafeCell(r.sourceType),
      csvSafeCell(r.sourceUrl),
      r.firstScreening ? "1" : "",
    ].join(","),
  );
  return `\uFEFF${[header, ...lines].join("\n")}\n`;
}

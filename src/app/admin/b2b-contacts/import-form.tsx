"use client";

import { useState, useTransition } from "react";
import {
  commitB2bCsvFromClientAction,
  previewB2bCsvFromClientAction,
} from "@/app/admin/b2b-contacts/actions";

type PreviewPayload = Awaited<ReturnType<typeof previewB2bCsvFromClientAction>>;

export function B2bImportForm({
  labels,
}: {
  labels: {
    importPreview: string;
    importConfirm: string;
    validRows: string;
    issueRows: string;
    city: string;
    cityUnknown: string;
    cityDanang: string;
    cityDalat: string;
  };
}) {
  const [raw, setRaw] = useState("");
  const [preview, setPreview] = useState<PreviewPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [citySlug, setCitySlug] = useState("");
  const [pending, startTransition] = useTransition();

  return (
    <div className="admin-card" style={{ maxWidth: 900 }}>
      <label className="admin-field">
        <span>CSV</span>
        <input
          type="file"
          accept=".csv,text/csv,text/plain"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            file.text().then((text) => {
              setRaw(text);
              setPreview(null);
              setResult(null);
              setError(null);
            });
          }}
        />
      </label>

      <label className="admin-field" style={{ marginTop: 12 }}>
        <span>{labels.city}</span>
        <select
          value={citySlug}
          onChange={(e) => setCitySlug(e.target.value)}
        >
          <option value="">{labels.cityUnknown}</option>
          <option value="danang">{labels.cityDanang}</option>
          <option value="dalat">{labels.cityDalat}</option>
        </select>
      </label>

      <div style={{ display: "flex", gap: 12, marginTop: 16, flexWrap: "wrap" }}>
        <button
          type="button"
          className="admin-btn"
          disabled={!raw || pending}
          onClick={() => {
            startTransition(async () => {
              setError(null);
              setResult(null);
              const next = await previewB2bCsvFromClientAction(raw);
              if ("error" in next && next.error) {
                setError(next.error);
                setPreview(null);
                return;
              }
              setPreview(next);
            });
          }}
        >
          {labels.importPreview}
        </button>
        <button
          type="button"
          className="admin-btn admin-btn-primary"
          disabled={!preview || !("valid" in preview) || preview.valid.length === 0 || pending}
          onClick={() => {
            startTransition(async () => {
              setError(null);
              const next = await commitB2bCsvFromClientAction(raw, citySlug);
              if ("error" in next && next.error) {
                setError(next.error);
                return;
              }
              setResult(`imported=${next.imported};dup=${next.skippedDuplicate}`);
              setPreview(null);
              setRaw("");
            });
          }}
        >
          {labels.importConfirm}
        </button>
      </div>

      {error ? (
        <p style={{ color: "#8b3a3a", marginTop: 12 }}>{error}</p>
      ) : null}
      {result ? (
        <p style={{ color: "#5c6b52", marginTop: 12 }}>{result}</p>
      ) : null}

      {preview && "valid" in preview ? (
        <div style={{ marginTop: 20 }}>
          <p>
            <strong>{labels.validRows}:</strong> {preview.valid.length} /{" "}
            {preview.totalDataRows}
          </p>
          <p>
            <strong>{labels.issueRows}:</strong> {preview.issues.length}
          </p>
          {preview.issues.length ? (
            <ul style={{ fontSize: 13, lineHeight: 1.6 }}>
              {preview.issues.slice(0, 40).map((issue) => (
                <li key={`${issue.line}-${issue.code}`}>
                  L{issue.line}: {issue.code}
                  {issue.detail ? ` (${issue.detail})` : ""}
                </li>
              ))}
            </ul>
          ) : null}
          {preview.valid.length ? (
            <div style={{ overflowX: "auto", marginTop: 12 }}>
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>L</th>
                    <th>Company</th>
                    <th>Email</th>
                    <th>Segment</th>
                    <th>Dept</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.valid.slice(0, 30).map((row) => (
                    <tr key={row.line}>
                      <td>{row.line}</td>
                      <td>{row.companyName}</td>
                      <td>{row.email}</td>
                      <td>{row.segment}</td>
                      <td>{row.department}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

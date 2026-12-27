"use client";

import { useEffect, useId, useRef, useState } from "react";
import { searchCustomersAction } from "@/app/admin/customers/actions";
import type { AdminDictionary } from "@/i18n/admin-dictionaries";
import s from "@/app/admin/customers/customers.module.css";

export type CustomerOption = {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  registered: boolean;
};

export function CustomerPicker({
  copy,
  name = "customerId",
  required = false,
  disabled = false,
  onSelect,
}: {
  copy: AdminDictionary["customers"]["crm"];
  name?: string;
  required?: boolean;
  disabled?: boolean;
  onSelect?: (customer: CustomerOption | null) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<CustomerOption[]>([]);
  const [selected, setSelected] = useState<CustomerOption | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const sequence = useRef(0);

  useEffect(() => {
    if (!open || selected || disabled) return;
    const requests = sequence;
    const current = ++requests.current;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(false);
      setOptions([]);
      searchCustomersAction(query)
        .then((result) => {
          if (sequence.current === current) setOptions(result);
        })
        .catch(() => {
          if (sequence.current === current) {
            setOptions([]);
            setError(true);
          }
        })
        .finally(() => {
          if (sequence.current === current) setLoading(false);
        });
    }, 200);
    return () => {
      window.clearTimeout(timer);
      requests.current++;
    };
  }, [query, open, selected, disabled]);

  function choose(customer: CustomerOption | null) {
    setSelected(customer);
    setOpen(false);
    setQuery("");
    onSelect?.(customer);
  }

  return (
    <div className={s.picker}>
      <input type="hidden" name={name} value={selected?.id || ""} disabled={disabled} />
      {selected ? (
        <div className={s.selected}>
          <div>
            <strong>{selected.name || "—"}</strong>
            <div className={s.muted}>
              {[selected.phone, selected.email].filter(Boolean).join(" · ")}
            </div>
            {selected.registered ? <div className={s.muted}>{copy.accountNotice}</div> : null}
          </div>
          <button
            type="button"
            className="admin-btn secondary"
            disabled={disabled}
            onClick={() => choose(null)}
          >
            {copy.clearCustomer}
          </button>
        </div>
      ) : (
        <>
          <label htmlFor={id}>{copy.existingCustomer}</label>
          <input
            id={id}
            type="search"
            value={query}
            disabled={disabled}
            placeholder={copy.findCustomer}
            autoComplete="off"
            aria-controls={`${id}-results`}
            onFocus={() => {
              if (!open) setLoading(true);
              setOpen(true);
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setLoading(true);
              setOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault();
              if (e.key === "Escape") setOpen(false);
            }}
          />
          {required ? (
            <input
              className={s.required}
              tabIndex={-1}
              aria-hidden="true"
              required
              disabled={disabled}
              value=""
              onChange={() => {}}
              onInvalid={(e) => {
                e.preventDefault();
                document.getElementById(id)?.focus();
                setOpen(true);
              }}
            />
          ) : null}
          {open && !disabled ? (
            <div id={`${id}-results`} className={s.options} aria-live="polite">
              {loading ? (
                <p className={s.muted}>{copy.searching}</p>
              ) : error ? (
                <p role="alert">{copy.genericError}</p>
              ) : options.length ? (
                options.map((c) => (
                  <button
                    type="button"
                    key={c.id}
                    className={s.option}
                    onClick={() => choose(c)}
                  >
                    <strong>{c.name || "—"}</strong>
                    <span className={s.muted}>
                      {[c.phone, c.email].filter(Boolean).join(" · ")}
                    </span>
                  </button>
                ))
              ) : (
                <p className={s.muted}>{copy.noResults}</p>
              )}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

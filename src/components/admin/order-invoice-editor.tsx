"use client";

import { createContext, useContext, useId, useState, type ReactNode } from "react";
import s from "./order-payment-compact.module.css";

const CancelContext = createContext<() => void>(() => {});

export function OrderInvoiceEditor({
  children,
  actions,
  editLabel,
  initialOpen = false,
  revision,
  error,
}: {
  children: ReactNode;
  actions: ReactNode;
  editLabel?: string;
  initialOpen?: boolean;
  revision: number;
  error?: string;
}) {
  const [open, setOpen] = useState(initialOpen);
  const [reset, setReset] = useState(0);
  const id = useId();
  const [previous, setPrevious] = useState({ revision, error });
  if (previous.revision !== revision || previous.error !== error) {
    setPrevious({ revision, error });
    setOpen(Boolean(error));
    setReset((r) => r + 1);
  }

  return (
    <>
      <div className={s.invoiceActions}>
        {editLabel ? (
          <button
            type="button"
            className={s.editButton}
            aria-expanded={open}
            aria-controls={id}
            onClick={() => {
              if (open) setReset((r) => r + 1);
              setOpen(!open);
            }}
          >
            {editLabel}
            <span className={s.editChevron} aria-hidden="true">▾</span>
          </button>
        ) : null}
        {actions}
      </div>
      {editLabel ? (
        <div id={id} className={s.invoiceEditorBody} hidden={!open}>
          <CancelContext.Provider
            value={() => {
              setOpen(false);
              setReset((r) => r + 1);
            }}
          >
            <div key={reset}>{children}</div>
          </CancelContext.Provider>
        </div>
      ) : null}
    </>
  );
}

export function OrderInvoiceCancel({ label }: { label: string }) {
  const cancel = useContext(CancelContext);
  return (
    <button type="button" className="admin-btn secondary admin-btn-sm" onClick={cancel}>
      {label}
    </button>
  );
}

"use client";

import { useId, useState, type ReactNode } from "react";
import s from "./order-payment-compact.module.css";

export function OrderInvoiceEditor({
  children,
  actions,
  editLabel,
  initialOpen = false,
}: {
  children: ReactNode;
  actions: ReactNode;
  editLabel?: string;
  initialOpen?: boolean;
}) {
  const [open, setOpen] = useState(initialOpen);
  const [revision, setRevision] = useState(0);
  const id = useId();

  return (
    <>
      <div className={s.invoiceActions}>
        {actions}
        {editLabel ? (
          <button
            type="button"
            className={s.editButton}
            aria-expanded={open}
            aria-controls={id}
            onClick={() => setOpen((v) => !v)}
          >
            {editLabel}
          </button>
        ) : null}
      </div>
      {editLabel ? (
        <div
          id={id}
          className={s.invoiceEditorBody}
          hidden={!open}
          ref={(node) => {
            if (!node) return;
            const cancel = () => {
              setOpen(false);
              setRevision((r) => r + 1);
            };
            node.addEventListener("invoice-cancel", cancel);
            return () => node.removeEventListener("invoice-cancel", cancel);
          }}
        >
          <div key={revision}>{children}</div>
        </div>
      ) : null}
    </>
  );
}

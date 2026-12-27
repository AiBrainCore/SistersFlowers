"use client";

import { useId, useState } from "react";
import { useFormStatus } from "react-dom";
import { linkCustomerOrderAction } from "@/app/admin/customers/actions";
import { CustomerPicker } from "./customer-picker";
import type { AdminDictionary } from "@/i18n/admin-dictionaries";
import s from "@/app/admin/customers/customers.module.css";

function Submit({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="admin-btn" disabled={pending}>
      {children}
    </button>
  );
}

export function CustomerLinkForm({
  order,
  copy,
  labels,
  returnState,
}: {
  order: {
    id: string;
    customerName: string;
    phone: string;
    email: string | null;
  };
  copy: AdminDictionary["customers"]["crm"];
  labels: { name: string; phone: string; email: string };
  returnState: { view: string; q: string; page: number };
}) {
  const [mode, setMode] = useState<"existing" | "new">("existing");
  const id = useId();
  return (
    <details className={s.details}>
      <summary>{copy.link}</summary>
      <form action={linkCustomerOrderAction} className={s.form}>
        <input type="hidden" name="orderId" value={order.id} />
        <input type="hidden" name="mode" value={mode} />
        <input type="hidden" name="view" value={returnState.view} />
        <input type="hidden" name="q" value={returnState.q} />
        <input type="hidden" name="page" value={returnState.page} />
        <div className={s.modes} role="group" aria-label={copy.link}>
          <button
            type="button"
            className={`admin-btn ${mode === "existing" ? "" : "secondary"}`}
            aria-pressed={mode === "existing"}
            onClick={() => setMode("existing")}
          >
            {copy.existingCustomer}
          </button>
          <button
            type="button"
            className={`admin-btn ${mode === "new" ? "" : "secondary"}`}
            aria-pressed={mode === "new"}
            onClick={() => setMode("new")}
          >
            {copy.newCustomer}
          </button>
        </div>
        {mode === "existing" ? (
          <CustomerPicker copy={copy} required />
        ) : (
          <>
            <p className={s.muted}>{copy.nameOnlyHint}</p>
            <div className={s.fields}>
              <label htmlFor={`${id}-name`}>
                {labels.name}
                <input id={`${id}-name`} name="name" required maxLength={160} defaultValue={order.customerName} />
              </label>
              <label htmlFor={`${id}-phone`}>
                {labels.phone}
                <input id={`${id}-phone`} name="phone" type="tel" defaultValue={order.phone === "—" ? "" : order.phone} />
              </label>
              <label htmlFor={`${id}-email`}>
                {labels.email}
                <input id={`${id}-email`} name="email" type="email" defaultValue={order.email || ""} />
              </label>
            </div>
          </>
        )}
        <div>
          <Submit>{mode === "new" ? copy.createAndLink : copy.confirmLink}</Submit>
        </div>
      </form>
    </details>
  );
}

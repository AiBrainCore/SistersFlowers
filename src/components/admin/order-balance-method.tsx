"use client";

import { useState, useTransition } from "react";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { setStudioBalanceMethodAction } from "@/app/admin/actions";

export function OrderBalanceMethod({
  orderId,
  value,
  label,
  cashLabel,
  savedLabel,
  errorLabel,
}: {
  orderId: string;
  value: string;
  label: string;
  cashLabel: string;
  savedLabel: string;
  errorLabel: string;
}) {
  const [method, setMethod] = useState(value === "cash" ? "cash" : "vietqr");
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");
  const [pending, startTransition] = useTransition();

  return (
    <label className="admin-field admin-order-pay-field">
      <span>{label}</span>
      <select
        name="balanceMethod"
        value={method}
        disabled={pending}
        onChange={(event) => {
          const next = event.target.value === "cash" ? "cash" : "vietqr";
          const previous = method;
          setMethod(next);
          setStatus("idle");
          const data = new FormData();
          data.set("id", orderId);
          data.set("balanceMethod", next);
          startTransition(async () => {
            try {
              await setStudioBalanceMethodAction(data);
              setStatus("saved");
            } catch (error) {
              if (isRedirectError(error)) {
                setStatus("saved");
                throw error;
              }
              setMethod(previous);
              setStatus("error");
            }
          });
        }}
      >
        <option value="vietqr">VietQR</option>
        <option value="cash">{cashLabel}</option>
      </select>
      {status === "saved" ? (
        <span className="admin-order-detail-muted">{savedLabel}</span>
      ) : null}
      {status === "error" ? (
        <span className="admin-banner-err">{errorLabel}</span>
      ) : null}
    </label>
  );
}

"use client";

import { useTransition } from "react";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { cancelOrderAction } from "@/app/admin/actions";

export function OrderCancelButton({
  orderId,
  label,
  confirmLabel,
}: {
  orderId: string;
  label: string;
  confirmLabel: string;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      className="admin-btn secondary admin-btn-sm admin-order-cancel"
      disabled={pending}
      onClick={() => {
        if (!window.confirm(confirmLabel)) return;
        startTransition(async () => {
          const fd = new FormData();
          fd.set("id", orderId);
          try {
            await cancelOrderAction(fd);
          } catch (err) {
            if (isRedirectError(err)) throw err;
            console.error("[orders] cancel failed", err);
          }
        });
      }}
    >
      {label}
    </button>
  );
}

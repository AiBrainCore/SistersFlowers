"use client";

import { useTransition } from "react";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { cancelOrderAction } from "@/app/admin/actions";

export function OrderCancelButton({
  orderId,
  label,
  confirmLabel,
  icon = false,
}: {
  orderId: string;
  label: string;
  confirmLabel: string;
  /** Compact trash/X control for list cards. */
  icon?: boolean;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      className={
        icon
          ? "admin-order-icon-btn admin-order-icon-danger"
          : "admin-btn secondary admin-btn-sm admin-order-cancel"
      }
      disabled={pending}
      aria-label={label}
      title={label}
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
      {icon ? (
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="3 6 5 6 21 6" />
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
          <line x1="10" y1="11" x2="10" y2="17" />
          <line x1="14" y1="11" x2="14" y2="17" />
        </svg>
      ) : (
        label
      )}
    </button>
  );
}

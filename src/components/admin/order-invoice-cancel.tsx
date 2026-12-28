"use client";

export function OrderInvoiceCancel({ label }: { label: string }) {
  return (
    <button
      type="button"
      className="admin-btn secondary admin-btn-sm"
      onClick={(e) => {
        e.currentTarget.closest("form")?.dispatchEvent(new Event("invoice-cancel", { bubbles: true }));
      }}
    >
      {label}
    </button>
  );
}

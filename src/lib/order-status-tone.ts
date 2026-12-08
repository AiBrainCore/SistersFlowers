/** Left status rail colors for admin order cards. */
export type OrderStatusTone =
  | "new"
  | "progress"
  | "ready"
  | "done"
  | "cancelled"
  | "muted";

export function orderStatusTone(
  status: string,
  source: string,
): OrderStatusTone {
  const s = (status || "").toLowerCase();
  if (s === "cancelled" || s === "exception") return "cancelled";

  if (source === "studio") {
    if (s === "new") return "new";
    if (s === "making") return "progress";
    if (s === "ready") return "ready";
    if (s === "delivered") return "done";
    return "muted";
  }

  if (
    s === "new" ||
    s === "awaiting_delivery_quote" ||
    s === "awaiting_payment"
  ) {
    return "new";
  }
  if (
    s === "confirmed" ||
    s === "preparing" ||
    s === "acknowledged" ||
    s === "payment_accepted"
  ) {
    return "progress";
  }
  if (
    s === "ready" ||
    s === "ready_for_pickup" ||
    s === "ready_pickup" ||
    s === "ready_for_dispatch" ||
    s === "ready_ship" ||
    s === "out_for_delivery" ||
    s === "dispatched"
  ) {
    return "ready";
  }
  if (s === "delivered" || s === "completed") return "done";
  return "muted";
}

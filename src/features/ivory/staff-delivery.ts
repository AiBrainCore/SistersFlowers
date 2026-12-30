export const STAFF_DELIVERY_STATES = ["pending","accepted","rejected","unconfirmed"] as const;
export type StaffDeliveryState = typeof STAFF_DELIVERY_STATES[number];

export function staffDeliveryPayload(status: StaffDeliveryState) {
  return {kind:"staff_delivery",status};
}

export function staffDeliveryState(payload: unknown): StaffDeliveryState | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const p=payload as {kind?:unknown;status?:unknown};
  return p.kind==="staff_delivery" && STAFF_DELIVERY_STATES.some(s=>s===p.status) ? p.status as StaffDeliveryState : undefined;
}

/** A completed provider request is not a read receipt. Never automatically retry uncertain delivery. */
export async function resolveStaffDelivery(send:()=>Promise<boolean>): Promise<StaffDeliveryState> {
  try {return await send() ? "accepted" : "rejected";}
  catch {return "unconfirmed";}
}

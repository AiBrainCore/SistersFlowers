/**
 * Order activity helpers: field-level edit diffs, actor display,
 * and a unified readable history feed (staff audit + real status transitions).
 */

export type FieldChange = {
  field: string;
  from: string;
  to: string;
};

const SENSITIVE_FIELDS = new Set(["password", "token", "secret", "credential"]);

function normalizeValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") return String(value);
  return String(value).trim();
}

/** Compare plain order header fields; skip secrets and unchanged values. */
export function diffOrderFields(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  fields: string[],
): FieldChange[] {
  const changes: FieldChange[] = [];
  for (const field of fields) {
    if (SENSITIVE_FIELDS.has(field.toLowerCase())) continue;
    const from = normalizeValue(before[field]);
    const to = normalizeValue(after[field]);
    if (from === to) continue;
    changes.push({ field, from: from || "—", to: to || "—" });
  }
  return changes;
}

export function summarizeFieldChanges(changes: FieldChange[], max = 4): string {
  if (!changes.length) return "";
  const names = changes.slice(0, max).map((c) => c.field);
  const extra = changes.length > max ? ` +${changes.length - max}` : "";
  return names.join(", ") + extra;
}

/**
 * Display name from statusHistory.actor.
 * Legacy: `staff:<cuid>:<name>` → name only. Never show raw cuid to staff UI.
 */
export function displayActor(actor: string | null | undefined): string {
  const raw = (actor || "").trim();
  if (!raw) return "SYSTEM";
  if (raw === "system" || raw.toLowerCase() === "system") return "SYSTEM";
  const staffMatch = /^staff:(?:[^:]+:)?(.+)$/.exec(raw);
  if (staffMatch) return staffMatch[1].trim() || "Staff";
  return raw;
}

/** Human-facing status label for activity UI (board language, not raw DB). */
export function activityStatusLabel(
  status: string | null | undefined,
  opts: {
    source: string;
    /** Prefer board Waiting for studio/shop early statuses after Accept removal. */
    boardAware?: boolean;
  },
): string {
  const s = (status || "").trim();
  if (!s) return "—";
  const boardAware = opts.boardAware !== false;

  if (opts.source === "studio") {
    if (s === "new" && boardAware) return "Waiting";
    if (s === "making") return "Making";
    if (s === "ready") return "Ready";
    if (s === "delivered") return "Delivered";
    if (s === "cancelled") return "Cancelled";
    return s;
  }

  if (s === "confirmed" && boardAware) return "Waiting";
  if (s === "preparing") return "Making";
  if (s === "ready_for_pickup" || s === "ready_for_dispatch") return "Ready";
  if (s === "delivered" || s === "completed") return "Delivered";
  if (s === "cancelled") return "Cancelled";
  if (
    (s === "new" ||
      s === "awaiting_payment" ||
      s === "pending_payment" ||
      s === "awaiting_bank") &&
    boardAware
  ) {
    return "New";
  }
  return s;
}

export type ActivityEventKind =
  | "create"
  | "status"
  | "payment"
  | "update"
  | "cancel"
  | "alert"
  | "other";

export type ActivityEvent = {
  id: string;
  at: Date;
  kind: ActivityEventKind;
  title: string;
  actor: string;
  role?: string | null;
  /** Real status transition only. */
  fromStatus?: string | null;
  toStatus?: string | null;
  changes?: FieldChange[];
  note?: string | null;
  system?: boolean;
};

type AuditRow = {
  id: string;
  createdAt: Date;
  action: string;
  summary: string;
  staffName?: string | null;
  staffEmail?: string | null;
  role?: string | null;
  meta?: unknown;
};

type HistoryRow = {
  id: string;
  createdAt: Date;
  fromStatus: string | null;
  toStatus: string;
  note: string | null;
  actor: string;
};

function metaChanges(meta: unknown): FieldChange[] | undefined {
  if (!meta || typeof meta !== "object") return undefined;
  const obj = meta as {
    changes?: unknown;
    from?: unknown;
    to?: unknown;
  };
  if (Array.isArray(obj.changes)) {
    return obj.changes
      .filter(
        (c): c is FieldChange =>
          !!c &&
          typeof c === "object" &&
          typeof (c as FieldChange).field === "string",
      )
      .map((c) => ({
        field: String(c.field),
        from: String(c.from ?? "—"),
        to: String(c.to ?? "—"),
      }));
  }
  if (obj.from !== undefined || obj.to !== undefined) {
    return [
      {
        field: "status",
        from: String(obj.from ?? "—"),
        to: String(obj.to ?? "—"),
      },
    ];
  }
  return undefined;
}

function kindFromAction(action: string): ActivityEventKind {
  if (action === "order.create") return "create";
  if (action === "order.status") return "status";
  if (action === "order.payment") return "payment";
  if (action === "order.update") return "update";
  if (action === "order.cancel") return "cancel";
  if (action.startsWith("order.alert")) return "alert";
  return "other";
}

/**
 * Unified feed: prefer StaffAuditLog; include statusHistory only for real
 * transitions (from !== to) or create (from null), skipping edit/payment noise.
 */
export function buildOrderActivityFeed(input: {
  source: string;
  audit: AuditRow[];
  history: HistoryRow[];
}): ActivityEvent[] {
  const events: ActivityEvent[] = [];

  for (const row of input.audit) {
    const actor =
      row.staffName || row.staffEmail || (row.staffName === null ? "SYSTEM" : "—");
    const changes = metaChanges(row.meta);
    events.push({
      id: `audit:${row.id}`,
      at: row.createdAt,
      kind: kindFromAction(row.action),
      title: row.summary,
      actor,
      role: row.role,
      changes,
      system: !row.staffName && !row.staffEmail,
    });
  }

  for (const h of input.history) {
    const realTransition =
      h.fromStatus === null || h.fromStatus !== h.toStatus;
    if (!realTransition) continue;

    // Skip if audit already covers this minute + status pair loosely
    const duplicate = events.some(
      (e) =>
        e.kind === "status" &&
        Math.abs(e.at.getTime() - h.createdAt.getTime()) < 5000 &&
        e.toStatus === h.toStatus,
    );
    if (duplicate) continue;

    events.push({
      id: `hist:${h.id}`,
      at: h.createdAt,
      kind: h.fromStatus === null ? "create" : "status",
      title:
        h.fromStatus === null
          ? h.note || "Order created"
          : `Status ${activityStatusLabel(h.fromStatus, { source: input.source })} → ${activityStatusLabel(h.toStatus, { source: input.source })}`,
      actor: displayActor(h.actor),
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      note: h.note,
      system: displayActor(h.actor) === "SYSTEM",
    });
  }

  events.sort((a, b) => b.at.getTime() - a.at.getTime());
  return events;
}

/** Fields tracked on detail edit. */
export const ORDER_EDIT_TRACKED_FIELDS = [
  "customerName",
  "phone",
  "email",
  "address",
  "zone",
  "deliveryDate",
  "deliveryTime",
  "productionDate",
  "fulfillment",
  "recipientName",
  "recipientPhone",
  "notes",
  "cardMessage",
  "hotelName",
  "roomNumber",
  "anonymousSender",
  "paymentStatus",
  "depositAmount",
  "deliveryFee",
  "subtotal",
  "deliveryTotal",
] as const;

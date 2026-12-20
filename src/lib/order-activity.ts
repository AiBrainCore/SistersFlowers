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
const BOARD_LABELS: Record<string, Record<string, string>> = {
  vi: {
    waiting: "Chờ làm",
    making: "Đang làm",
    ready: "Sẵn sàng",
    delivered: "Đã giao",
    cancelled: "Đã huỷ",
    new: "Mới",
  },
  en: {
    waiting: "Waiting",
    making: "Making",
    ready: "Ready",
    delivered: "Delivered",
    cancelled: "Cancelled",
    new: "New",
  },
  ru: {
    waiting: "Ожидает",
    making: "В работе",
    ready: "Готов",
    delivered: "Доставлен",
    cancelled: "Отменён",
    new: "Новый",
  },
  ko: {
    waiting: "대기",
    making: "제작 중",
    ready: "준비됨",
    delivered: "전달됨",
    cancelled: "취소됨",
    new: "신규",
  },
  zh: {
    waiting: "待制作",
    making: "制作中",
    ready: "已就绪",
    delivered: "已交付",
    cancelled: "已取消",
    new: "新订单",
  },
};

function boardKey(status: string, source: string, boardAware: boolean) {
  if (source === "studio") {
    if (status === "new" && boardAware) return "waiting";
    if (status === "making") return "making";
    if (status === "ready") return "ready";
    if (status === "delivered") return "delivered";
    if (status === "cancelled") return "cancelled";
    return null;
  }
  if (status === "confirmed" && boardAware) return "waiting";
  if (status === "preparing") return "making";
  if (status === "ready_for_pickup" || status === "ready_for_dispatch" || status === "ready") {
    return "ready";
  }
  if (status === "delivered" || status === "completed") return "delivered";
  if (status === "cancelled") return "cancelled";
  if (
    boardAware &&
    (status === "new" ||
      status === "awaiting_payment" ||
      status === "pending_payment" ||
      status === "awaiting_bank")
  ) {
    return "new";
  }
  return null;
}

export function activityStatusLabel(
  status: string | null | undefined,
  opts: {
    source: string;
    /** Prefer board Waiting for studio/shop early statuses after Accept removal. */
    boardAware?: boolean;
    locale?: string;
  },
): string {
  const s = (status || "").trim();
  if (!s) return "—";
  const boardAware = opts.boardAware !== false;
  const key = boardKey(s, opts.source, boardAware);
  if (!key) return s;
  const locale = opts.locale && BOARD_LABELS[opts.locale] ? opts.locale : "en";
  return BOARD_LABELS[locale][key] || BOARD_LABELS.en[key];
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
    const statusChange = changes?.find((change) => change.field === "status");
    events.push({
      id: `audit:${row.id}`,
      at: row.createdAt,
      kind: kindFromAction(row.action),
      title: row.summary,
      actor,
      role: row.role,
      fromStatus: statusChange?.from,
      toStatus: statusChange?.to,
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
        (e.kind === "status" || e.kind === "create") &&
        Math.abs(e.at.getTime() - h.createdAt.getTime()) < 15000 &&
        (e.toStatus === h.toStatus ||
          e.changes?.some(
            (change) => change.field === "status" && change.to === h.toStatus,
          )),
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

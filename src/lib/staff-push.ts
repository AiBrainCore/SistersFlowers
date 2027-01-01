import { existsSync, readFileSync } from "fs";
import { join } from "path";
import {
  sendNotification,
  setVapidDetails,
} from "web-push";
import { prisma } from "@/lib/db";
import { siteUrl } from "@/lib/seo";
import type { CityScope, StaffRole } from "@/lib/staff-roles";

export type StaffPushTarget = {
  role: StaffRole | string;
  cityScope: CityScope | string;
  active: boolean;
};

/**
 * Owners always; managers + florists when city matches (or scope is both).
 */
export function staffShouldReceiveOrderPush(
  staff: StaffPushTarget,
  citySlug: string | null | undefined,
): boolean {
  if (!staff.active) return false;
  if (staff.role === "owner") return true;
  if (staff.role !== "florist" && staff.role !== "manager") return false;
  if (staff.cityScope === "both") return true;
  if (!citySlug) return false;
  return staff.cityScope === citySlug;
}

export function canEnableStaffPush(role: StaffRole | string): boolean {
  return role === "owner" || role === "manager" || role === "florist";
}

/** Ivory inbox is manager+. Florists cannot open the chat, so they are not pushed. */
export function staffShouldReceiveIvoryHandoffPush(
  staff: StaffPushTarget,
  citySlug: string | null | undefined,
): boolean {
  if (!staff.active) return false;
  if (staff.role === "owner") return true;
  if (staff.role !== "manager") return false;
  if (!citySlug) return staff.cityScope === "both";
  if (staff.cityScope === "both") return true;
  return staff.cityScope === citySlug;
}

function stripEnvValue(raw: string | undefined | null) {
  let value = String(raw || "").trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }
  return value;
}

/**
 * Read env by dynamic key so `next build` cannot inline a stale empty
 * VAPID_* value. Also merge on-disk env files — systemd/npm often never
 * forwards VAPID_* into the Next process even when Mac apply wrote them.
 */
function runtimeEnv(name: string) {
  const bag = process.env as Record<string, string | undefined>;
  const fromProc = stripEnvValue(bag[name]);
  if (fromProc) return fromProc;
  const fromFile = stripEnvValue(readDotEnvMap()[name]);
  if (fromFile) {
    // Hydrate process.env so later callers / native addons see the same value.
    bag[name] = fromFile;
  }
  return fromFile;
}

let dotEnvCache: { at: number; map: Record<string, string> } | null = null;

function envFileCandidates() {
  const cwd = process.cwd();
  return [
    "/var/www/sisters-flowers/secrets/vapid.env",
    "/var/www/sisters-flowers/.env",
    join(cwd, "secrets/vapid.env"),
    join(cwd, ".env"),
    process.env.ENV_FILE?.trim() || "",
  ].filter(Boolean);
}

function parseEnvText(text: string) {
  const map: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("export ")) line = line.slice(7).trim();
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    map[key] = stripEnvValue(line.slice(eq + 1));
  }
  return map;
}

function readDotEnvMap(): Record<string, string> {
  const now = Date.now();
  if (dotEnvCache && now - dotEnvCache.at < 10_000) return dotEnvCache.map;

  const map: Record<string, string> = {};
  const tried: string[] = [];
  for (const path of envFileCandidates()) {
    if (!existsSync(path)) {
      tried.push(`${path}:missing`);
      continue;
    }
    try {
      const parsed = parseEnvText(readFileSync(path, "utf8"));
      // Merge: later files fill blanks; dedicated vapid.env listed first so it wins.
      for (const [key, value] of Object.entries(parsed)) {
        if (!value) continue;
        if (!map[key]) map[key] = value;
      }
      tried.push(
        `${path}:ok(pub=${Boolean(parsed.VAPID_PUBLIC_KEY)},priv=${Boolean(parsed.VAPID_PRIVATE_KEY)})`,
      );
    } catch (error) {
      tried.push(`${path}:error`);
      console.warn("[staff-push] could not read env file", path, error);
    }
  }

  if (!map.VAPID_PUBLIC_KEY || !map.VAPID_PRIVATE_KEY) {
    console.warn(
      "[staff-push] VAPID still missing after disk merge",
      JSON.stringify({
        cwd: process.cwd(),
        tried,
        procPub: Boolean(
          stripEnvValue(
            (process.env as Record<string, string | undefined>).VAPID_PUBLIC_KEY,
          ),
        ),
        procPriv: Boolean(
          stripEnvValue(
            (process.env as Record<string, string | undefined>)
              .VAPID_PRIVATE_KEY,
          ),
        ),
      }),
    );
  }

  dotEnvCache = { at: now, map };
  return map;
}

/** Admin diagnostics — never returns key material. */
export function getVapidStatus() {
  const cfg = vapidConfig();
  const fileMap = readDotEnvMap();
  return {
    configured: Boolean(cfg),
    hasPublic: Boolean(cfg?.publicKey || fileMap.VAPID_PUBLIC_KEY),
    hasPrivate: Boolean(cfg?.privateKey || fileMap.VAPID_PRIVATE_KEY),
    cwd: process.cwd(),
    candidates: envFileCandidates().map((path) => ({
      path,
      exists: existsSync(path),
    })),
  };
}

function vapidConfig() {
  const publicKey = runtimeEnv("VAPID_PUBLIC_KEY");
  const privateKey = runtimeEnv("VAPID_PRIVATE_KEY");
  const subject =
    runtimeEnv("VAPID_SUBJECT") || "mailto:info@sistersflowers.vn";
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject };
}

export function getVapidPublicKey(): string | null {
  return vapidConfig()?.publicKey || null;
}

function ensureWebPushConfigured() {
  const cfg = vapidConfig();
  if (!cfg) return null;
  try {
    setVapidDetails(cfg.subject, cfg.publicKey, cfg.privateKey);
  } catch (error) {
    console.error("[staff-push] invalid VAPID details", error);
    return null;
  }
  return cfg;
}

export type StaffNotifyLocale = "vi" | "en";

export type NewOrderPushInput = {
  orderId: string;
  reference: string;
  saleCode?: string | null;
  customerName: string;
  citySlug?: string | null;
  source: "shop" | "studio" | "workshop";
  fulfillment?: string | null;
  /** VND total (deliveryTotal). */
  total?: number | null;
  deliveryDate?: string | null;
  deliveryTime?: string | null;
  /** When set, only this staff account’s devices are targeted. */
  onlyStaffId?: string | null;
};

export type PaymentPushInput = {
  orderId: string;
  reference: string;
  saleCode?: string | null;
  customerName: string;
  citySlug?: string | null;
  /** deposit | paid */
  paymentStatus: "deposit" | "paid";
  /** Amount received in this confirmation. */
  amount: number;
  total: number;
  remain: number;
};

function cityLabel(slug: string | null | undefined) {
  if (slug === "dalat") return "Đà Lạt";
  if (slug === "danang") return "Đà Nẵng";
  return slug?.trim() || "";
}

function formatVndShort(amount: number) {
  try {
    return new Intl.NumberFormat("vi-VN").format(Math.round(amount)) + "₫";
  } catch {
    return `${Math.round(amount)}₫`;
  }
}

function normalizeNotifyLocale(value: string | null | undefined): StaffNotifyLocale {
  return value === "en" ? "en" : "vi";
}

export function buildPushPayload(
  input: NewOrderPushInput,
  locale: StaffNotifyLocale = "vi",
) {
  const code = (input.saleCode || input.reference).trim();
  const city = cityLabel(input.citySlug);
  const en = locale === "en";
  const sourceLabel =
    input.source === "studio"
      ? en
        ? "Studio"
        : "Studio"
      : input.source === "workshop"
        ? en
          ? "Workshop"
          : "Workshop"
        : en
          ? "Web"
          : "Web";
  const fulfillment =
    input.fulfillment === "pickup"
      ? en
        ? "Pickup"
        : "Nhận tại studio"
      : input.fulfillment
        ? en
          ? "Delivery"
          : "Giao hàng"
        : "";
  const when = [input.deliveryDate?.trim(), input.deliveryTime?.trim()]
    .filter(Boolean)
    .join(" ");
  const total =
    typeof input.total === "number" && Number.isFinite(input.total)
      ? formatVndShort(input.total)
      : "";

  const title = en ? `New order · ${code}` : `Đơn mới · ${code}`;
  const bodyParts = [
    input.customerName.trim() || (en ? "Guest" : "Khách"),
    total,
    when,
    fulfillment,
    city,
    sourceLabel,
  ].filter(Boolean);

  return {
    title,
    body: bodyParts.join(" · "),
    url:
      input.orderId === "test"
        ? "/admin/orders"
        : `/admin/orders/${input.orderId}`,
    tag: `order-${input.orderId}`,
  };
}

export function buildPaymentPushPayload(
  input: PaymentPushInput,
  locale: StaffNotifyLocale = "vi",
) {
  const code = (input.saleCode || input.reference).trim();
  const en = locale === "en";
  const paidLabel =
    input.paymentStatus === "paid"
      ? en
        ? "PAID"
        : "ĐÃ THANH TOÁN"
      : en
        ? "DEPOSIT"
        : "CỌC";
  const title = `${paidLabel} · ${code}`;
  const remain =
    input.remain > 0
      ? en
        ? `remain ${formatVndShort(input.remain)}`
        : `còn ${formatVndShort(input.remain)}`
      : en
        ? "fully paid"
        : "đủ tiền";
  const body = [
    input.customerName.trim() || (en ? "Guest" : "Khách"),
    formatVndShort(input.amount),
    remain,
    cityLabel(input.citySlug),
  ]
    .filter(Boolean)
    .join(" · ");
  return {
    title,
    body,
    url: `/admin/orders/${input.orderId}`,
    tag: `pay-${input.orderId}`,
  };
}

export async function notifyStaffNewOrderPush(input: NewOrderPushInput) {
  if (!ensureWebPushConfigured()) {
    console.warn(
      "[staff-push] skipped — missing VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY on this server",
    );
    return {
      sent: 0,
      failed: 0,
      skipped: "missing_vapid" as const,
      devices: 0,
      staffTargeted: 0,
      staffWithDevices: 0,
      staffReached: 0,
      lastStatusCode: 0,
    };
  }

  const citySlug = input.citySlug?.trim() || null;
  const onlyStaffId = input.onlyStaffId?.trim() || null;
  const staffRows = await prisma.staffUser.findMany({
    where: onlyStaffId
      ? { id: onlyStaffId, active: true }
      : {
          active: true,
          OR: [
            { role: "owner" },
            {
              role: { in: ["florist", "manager"] },
              ...(citySlug
                ? { OR: [{ cityScope: citySlug }, { cityScope: "both" }] }
                : { cityScope: "both" }),
            },
          ],
        },
    select: {
      id: true,
      role: true,
      cityScope: true,
      active: true,
      notifyLocale: true,
      pushSubscriptions: {
        select: { id: true, endpoint: true, p256dh: true, auth: true },
      },
    },
  });

  const targets = onlyStaffId
    ? staffRows
    : staffRows.filter((row) => staffShouldReceiveOrderPush(row, citySlug));
  return sendLocalizedPush({
    targets,
    citySlug,
    orderId: input.orderId,
    code: input.saleCode || input.reference,
    build: (locale) => buildPushPayload(input, locale),
  });
}

export type IvoryHandoffPushInput = {
  conversationId: string;
  citySlug: string;
  channel: string;
};

export function buildIvoryHandoffPushPayload(
  input: IvoryHandoffPushInput,
  locale: StaffNotifyLocale = "vi",
) {
  const en = locale === "en";
  const city =
    input.citySlug === "dalat"
      ? en
        ? "Da Lat"
        : "Đà Lạt"
      : input.citySlug === "danang"
        ? en
          ? "Da Nang"
          : "Đà Nẵng"
        : "";
  return {
    title: en ? "Ivory wants the studio" : "Ivory cần studio",
    body: en
      ? `A customer wants to talk to ${city || "the studio"}.`
      : `Khách muốn nói chuyện với ${city || "studio"}.`,
    url: `/admin/ivory/${input.conversationId}`,
    tag: `ivory-${input.conversationId}`,
  };
}

export async function notifyStaffIvoryHandoffPush(input: IvoryHandoffPushInput) {
  if (!ensureWebPushConfigured()) {
    console.warn("[staff-push] ivory skipped — missing VAPID on this server");
    return {
      sent: 0,
      failed: 0,
      skipped: "missing_vapid" as const,
      devices: 0,
      staffTargeted: 0,
      staffWithDevices: 0,
      staffReached: 0,
      lastStatusCode: 0,
    };
  }

  const citySlug = input.citySlug.trim();
  const staffRows = await prisma.staffUser.findMany({
    where: {
      active: true,
      OR: [
        { role: "owner" },
        {
          role: "manager",
          OR: [{ cityScope: citySlug }, { cityScope: "both" }],
        },
      ],
    },
    select: {
      id: true,
      role: true,
      cityScope: true,
      active: true,
      notifyLocale: true,
      pushSubscriptions: {
        select: { id: true, endpoint: true, p256dh: true, auth: true },
      },
    },
  });

  const targets = staffRows.filter((row) =>
    staffShouldReceiveIvoryHandoffPush(row, citySlug),
  );
  return sendLocalizedPush({
    targets,
    citySlug,
    orderId: input.conversationId,
    code: input.channel,
    build: (locale) => buildIvoryHandoffPushPayload(input, locale),
  });
}

export async function notifyStaffPaymentPush(input: PaymentPushInput) {
  if (!ensureWebPushConfigured()) {
    console.warn(
      "[staff-push] payment skipped — missing VAPID on this server",
    );
    return {
      sent: 0,
      failed: 0,
      skipped: "missing_vapid" as const,
      devices: 0,
      staffTargeted: 0,
      staffWithDevices: 0,
      staffReached: 0,
      lastStatusCode: 0,
    };
  }

  const citySlug = input.citySlug?.trim() || null;
  const staffRows = await prisma.staffUser.findMany({
    where: {
      active: true,
      OR: [
        { role: "owner" },
        {
          role: { in: ["florist", "manager"] },
          ...(citySlug
            ? { OR: [{ cityScope: citySlug }, { cityScope: "both" }] }
            : { cityScope: "both" }),
        },
      ],
    },
    select: {
      id: true,
      role: true,
      cityScope: true,
      active: true,
      notifyLocale: true,
      pushSubscriptions: {
        select: { id: true, endpoint: true, p256dh: true, auth: true },
      },
    },
  });

  const targets = staffRows.filter((row) =>
    staffShouldReceiveOrderPush(row, citySlug),
  );
  return sendLocalizedPush({
    targets,
    citySlug,
    orderId: input.orderId,
    code: input.saleCode || input.reference,
    build: (locale) => buildPaymentPushPayload(input, locale),
  });
}

async function sendLocalizedPush(input: {
  targets: Array<{
    id: string;
    role: string;
    cityScope: string;
    active: boolean;
    notifyLocale: string;
    pushSubscriptions: Array<{
      id: string;
      endpoint: string;
      p256dh: string;
      auth: string;
    }>;
  }>;
  citySlug: string | null;
  orderId: string;
  code: string;
  build: (locale: StaffNotifyLocale) => {
    title: string;
    body: string;
    url: string;
    tag: string;
  };
}) {
  const staffTargeted = input.targets.length;
  const staffWithDevices = input.targets.filter(
    (row) => row.pushSubscriptions.length > 0,
  ).length;
  const devices = input.targets.reduce(
    (sum, row) => sum + row.pushSubscriptions.length,
    0,
  );
  if (devices === 0) {
    console.warn(
      "[staff-push] no device subscriptions for targets",
      JSON.stringify({
        citySlug: input.citySlug,
        staff: input.targets.map((t) => ({ id: t.id, role: t.role })),
      }),
    );
    return {
      sent: 0,
      failed: 0,
      skipped: "no_subscribers" as const,
      devices: 0,
      staffTargeted,
      staffWithDevices: 0,
      staffReached: 0,
      lastStatusCode: 0,
    };
  }

  let sent = 0;
  let failed = 0;
  const staleIds: string[] = [];
  const reachedStaff = new Set<string>();
  let lastStatusCode = 0;

  await Promise.all(
    input.targets.flatMap((staff) => {
      const locale = normalizeNotifyLocale(staff.notifyLocale);
      const payload = input.build(locale);
      const body = JSON.stringify({
        title: payload.title,
        body: payload.body,
        url: payload.url,
        tag: payload.tag,
      });
      return staff.pushSubscriptions.map(async (sub) => {
        try {
          await sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            body,
            {
              TTL: 60 * 60,
              urgency: "high",
              // A stalled push endpoint must not block staff order creation
              // (which awaits this notification before returning a result).
              timeout: 5000,
            },
          );
          sent += 1;
          reachedStaff.add(staff.id);
        } catch (error) {
          failed += 1;
          const statusCode =
            error && typeof error === "object" && "statusCode" in error
              ? Number((error as { statusCode?: number }).statusCode)
              : 0;
          lastStatusCode = statusCode || lastStatusCode;
          if (
            statusCode === 404 ||
            statusCode === 410 ||
            statusCode === 401 ||
            statusCode === 403
          ) {
            staleIds.push(sub.id);
          } else {
            console.error(
              "[staff-push] send failed",
              sub.endpoint.slice(0, 48),
              error,
            );
          }
        }
      });
    }),
  );

  if (staleIds.length) {
    await prisma.staffPushSubscription.deleteMany({
      where: { id: { in: staleIds } },
    });
  }

  const staffReached = reachedStaff.size;

  console.info(
    "[staff-push] notified",
    JSON.stringify({
      orderId: input.orderId,
      code: input.code,
      sent,
      failed,
      devices,
      staffTargeted,
      staffWithDevices,
      staffReached,
      stale: staleIds.length,
      lastStatusCode,
      citySlug: input.citySlug,
    }),
  );

  return {
    sent,
    failed,
    skipped: null,
    devices,
    staffTargeted,
    staffWithDevices,
    staffReached,
    lastStatusCode,
  };
}

export async function upsertStaffPushSubscription(input: {
  staffId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string | null;
}) {
  return prisma.staffPushSubscription.upsert({
    where: { endpoint: input.endpoint },
    create: {
      staffId: input.staffId,
      endpoint: input.endpoint,
      p256dh: input.p256dh,
      auth: input.auth,
      userAgent: input.userAgent || null,
    },
    update: {
      staffId: input.staffId,
      p256dh: input.p256dh,
      auth: input.auth,
      userAgent: input.userAgent || null,
    },
  });
}

export async function deleteStaffPushSubscription(input: {
  staffId: string;
  endpoint: string;
}) {
  return prisma.staffPushSubscription.deleteMany({
    where: { staffId: input.staffId, endpoint: input.endpoint },
  });
}

/** Drop every stored endpoint for one staff account (this phone after Turn off). */
export async function deleteAllStaffPushSubscriptions(staffId: string) {
  return prisma.staffPushSubscription.deleteMany({
    where: { staffId },
  });
}

export async function staffHasPushSubscription(staffId: string) {
  try {
    const count = await prisma.staffPushSubscription.count({
      where: { staffId },
    });
    return count > 0;
  } catch (error) {
    // Missing migration / DB blip must not take down every admin page.
    console.error("[staff-push] has-subscription", error);
    return false;
  }
}

/** Absolute admin URL for notification click (unused helper for tests/docs). */
export function staffOrderAdminUrl(orderId: string) {
  return siteUrl(`/admin/orders/${orderId}`);
}

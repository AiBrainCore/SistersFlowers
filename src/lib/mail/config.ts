/** Transactional SMTP (P.A Vietnam / maychuemail) — server-side only. */

/**
 * Public origin used inside HTML emails (logos + CTA links).
 * Must be a publicly reachable https host — never localhost — so Gmail/Apple Mail can load assets.
 */
export function mailPublicSiteUrl(path = "") {
  const candidates = [
    process.env.MAIL_PUBLIC_SITE_URL,
    process.env.NEXT_PUBLIC_SITE_URL,
  ];
  let base = "https://sistersflowers.vn";
  for (const raw of candidates) {
    const value = raw?.trim().replace(/\/$/, "");
    if (!value) continue;
    // Never put localhost into HTML emails / auth confirm links.
    if (/localhost|127\.0\.0\.1/i.test(value)) continue;
    base = value;
    break;
  }
  const clean = path.startsWith("/") ? path : path ? `/${path}` : "";
  return `${base}${clean}`;
}

const INFO_MAILBOX = "info@sistersflowers.vn";
const ORDERS_MAILBOX = "orders@sistersflowers.vn";

function envAddress(name: string) {
  return process.env[name]?.trim() || "";
}

/** Reject a configured orders recipient that is actually the info mailbox. */
function ordersRecipient(raw: string) {
  const value = raw.trim().toLowerCase();
  if (!value || value === INFO_MAILBOX) return ORDERS_MAILBOX;
  return raw.trim();
}

export const MAILBOX = {
  info:
    envAddress("MAIL_FROM") ||
    envAddress("MAIL_FROM_INFO") ||
    INFO_MAILBOX,
  /** Orders sender. Never falls back to info@. */
  orders: envAddress("MAIL_FROM_ORDERS") || ORDERS_MAILBOX,
  /** General studio inbox for inquiries and admin mail. */
  studioInbox:
    envAddress("MAIL_STUDIO_INBOX") ||
    INFO_MAILBOX,
  /** Internal order and payment notifications for both branches. */
  ordersInbox: ordersRecipient(envAddress("MAIL_ORDERS_INBOX") || ORDERS_MAILBOX),
  fromName: process.env.MAIL_FROM_NAME?.trim() || "Sisters Flowers",
  replyTo:
    envAddress("MAIL_REPLY_TO") ||
    envAddress("MAIL_FROM") ||
    envAddress("MAIL_FROM_INFO") ||
    INFO_MAILBOX,
  ordersReplyTo: envAddress("MAIL_REPLY_TO_ORDERS") || ORDERS_MAILBOX,
} as const;

/** Inquiry / general studio inbox. City override, else info@. */
export function studioInboxForCity(citySlug?: string | null) {
  const slug = (citySlug || "").toLowerCase();
  if (slug === "dalat" || slug === "da-lat") {
    return process.env.MAIL_STUDIO_INBOX_DALAT?.trim() || MAILBOX.studioInbox;
  }
  if (slug === "danang" || slug === "da-nang") {
    return process.env.MAIL_STUDIO_INBOX_DANANG?.trim() || MAILBOX.studioInbox;
  }
  return MAILBOX.studioInbox;
}

/**
 * Internal order inbox. Both branches share orders@.
 * Never falls back to info@, even if an old MAIL_STUDIO_INBOX is still info@.
 */
export function ordersInboxForCity(citySlug?: string | null) {
  const slug = (citySlug || "").toLowerCase();
  if (slug === "dalat" || slug === "da-lat") {
    return ordersRecipient(
      envAddress("MAIL_ORDERS_INBOX_DALAT") || MAILBOX.ordersInbox,
    );
  }
  if (slug === "danang" || slug === "da-nang") {
    return ordersRecipient(
      envAddress("MAIL_ORDERS_INBOX_DANANG") || MAILBOX.ordersInbox,
    );
  }
  return MAILBOX.ordersInbox;
}

/**
 * Optional BCC list when `MAIL_BCC_OWNERS=1`.
 * Default: orders@ only — never personal Gmail inboxes.
 */
export const MAIL_PREVIEW_TO = Array.from(
  new Set(
    (process.env.MAIL_PREVIEW_TO || "orders@sistersflowers.vn")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  ),
);

/** Opt-in only: set `MAIL_BCC_OWNERS=1` to BCC MAIL_PREVIEW_TO on outbound mail. */
export function mailTeamBccEnabled() {
  const raw = (process.env.MAIL_BCC_OWNERS || "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes";
}

export type SmtpConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
};

export type MailIdentity = "info" | "orders";

export function emailSendingEnabled() {
  const raw = (process.env.EMAIL_ENABLED || "false").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes";
}

function smtpBase() {
  const host =
    process.env.SMTP_HOST?.trim() || "mail9234.maychuemail.com";
  const port = Number(process.env.SMTP_PORT || "465");
  const secure =
    process.env.SMTP_SECURE != null
      ? process.env.SMTP_SECURE === "1" || process.env.SMTP_SECURE === "true"
      : port === 465;
  return { host, port, secure };
}

/** Default / primary mailbox SMTP login. */
export function getSmtpConfig(): SmtpConfig | null {
  return getSmtpConfigFor("info");
}

/** Per-mailbox auth (orders@ uses its own password when set). */
export function getSmtpConfigFor(identity: MailIdentity = "info"): SmtpConfig | null {
  const { host, port, secure } = smtpBase();
  if (identity === "orders") {
    const user =
      process.env.SMTP_USER_ORDERS?.trim() ||
      process.env.MAIL_FROM_ORDERS?.trim() ||
      "";
    const pass =
      process.env.SMTP_PASSWORD_ORDERS?.trim() ||
      process.env.SMTP_PASS_ORDERS?.trim() ||
      "";
    // Do not authenticate order mail as info@ when orders SMTP is missing.
    if (!user || !pass || user.toLowerCase() === "info@sistersflowers.vn") {
      return null;
    }
    return { host, port, secure, user, pass };
  }

  const user = process.env.SMTP_USER?.trim();
  const pass =
    process.env.SMTP_PASSWORD?.trim() || process.env.SMTP_PASS?.trim();
  if (!user || !pass) return null;
  return { host, port, secure, user, pass };
}

export function mailConfigured() {
  return Boolean(getSmtpConfig());
}

export function ordersMailConfigured() {
  return Boolean(getSmtpConfigFor("orders"));
}

export function mailIntegrationStatus(): {
  provider: string;
  from: string;
  ordersFrom: string;
  fromName: string;
  replyTo: string;
  smtpConfigured: boolean;
  ordersSmtpConfigured: boolean;
  sendingEnabled: boolean;
  host: string | null;
  port: number | null;
} {
  const smtp = getSmtpConfig();
  const host = smtp?.host || "";
  const provider = !smtp
    ? "Not configured"
    : host.includes("maychuemail") || host.includes("pavietnam")
      ? "P.A Vietnam Mail"
      : host.includes("zoho")
        ? "Zoho Mail (legacy)"
        : "SMTP";
  return {
    provider,
    from: MAILBOX.info,
    ordersFrom: MAILBOX.orders,
    fromName: MAILBOX.fromName,
    replyTo: MAILBOX.replyTo,
    smtpConfigured: Boolean(smtp),
    ordersSmtpConfigured: ordersMailConfigured(),
    sendingEnabled: emailSendingEnabled(),
    host: smtp?.host || null,
    port: smtp?.port || null,
  };
}

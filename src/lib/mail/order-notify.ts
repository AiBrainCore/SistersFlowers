import { isLocale, type Locale } from "@/i18n/config";
import {
  MAILBOX,
  ordersInboxForCity,
  studioInboxForCity,
} from "@/lib/mail/config";
import { sendMail } from "@/lib/mail/send";
import {
  buildInquiryAckEmail,
  buildInquiryStudioEmail,
  buildOrderCustomerEmail,
  buildOrderStatusEmail,
  buildOrderStudioEmail,
  buildStudioPaymentConfirmedEmail,
  type InquiryMailPayload,
  type OrderMailPayload,
  type StudioPaymentEvent,
} from "@/lib/mail/templates";

export function customerMailLocale(locale?: string | null): Locale {
  return locale && isLocale(locale) ? locale : "vi";
}

function isInternalMailbox(email: string) {
  const value = email.trim().toLowerCase();
  return (
    value === MAILBOX.info.toLowerCase() ||
    value === MAILBOX.orders.toLowerCase() ||
    value === MAILBOX.ordersInbox.toLowerCase() ||
    value === MAILBOX.studioInbox.toLowerCase() ||
    value.endsWith("@sistersflowers.vn")
  );
}

function customerEmailOrNull(email?: string | null) {
  const value = email?.trim() || "";
  if (!value || isInternalMailbox(value)) return null;
  return value;
}

/**
 * Fire-and-forget safe: callers may await but failures must not break checkout.
 */
export async function notifyOrderEmails(
  payload: OrderMailPayload & { orderId?: string; citySlug?: string | null },
) {
  const locale = customerMailLocale(payload.locale);
  const customerPayload = { ...payload, locale };
  const customer = buildOrderCustomerEmail(customerPayload);
  const studio = buildOrderStudioEmail({
    ...payload,
    locale,
    orderId: payload.orderId,
  });
  const results = [];
  const studioTo = ordersInboxForCity(payload.citySlug);
  const customerTo = customerEmailOrNull(payload.email);

  if (customerTo) {
    results.push(
      await sendMail({
        to: customerTo,
        from: "orders",
        subject: customer.subject,
        html: customer.html,
        replyTo: MAILBOX.ordersReplyTo,
        citySlug: payload.citySlug,
        transactional: true,
        category: "CUSTOMER_TRANSACTIONAL",
        disableTeamBcc: true,
        eventKey: payload.orderId
          ? `order:${payload.orderId}:received:customer`
          : `order-ref:${payload.reference}:received:customer`,
        relatedType: "order",
        relatedId: payload.orderId || payload.reference,
      }),
    );
  }

  results.push(
    await sendMail({
      to: studioTo,
      from: "orders",
      subject: studio.subject,
      html: studio.html,
      replyTo: customerTo || MAILBOX.ordersReplyTo,
      citySlug: payload.citySlug,
      transactional: true,
      category: "INTERNAL_OPERATIONAL",
      disableTeamBcc: true,
      eventKey: payload.orderId
        ? `order:${payload.orderId}:received:studio`
        : `order-ref:${payload.reference}:received:studio`,
      relatedType: "order",
      relatedId: payload.orderId || payload.reference,
    }),
  );

  return results;
}

/** Studio inbox: money movement, cancel, or refund. */
export async function notifyStudioPaymentConfirmed(input: {
  orderId: string;
  reference: string;
  customerName: string;
  phone: string;
  amount: number;
  citySlug?: string | null;
  fulfillment?: string | null;
  advancedTo?: string | null;
  locale?: string | null;
  paymentStatus?: "deposit" | "paid" | string | null;
  remain?: number | null;
  total?: number | null;
  totalReceived?: number | null;
  event?: StudioPaymentEvent | null;
  paymentId?: string | null;
  productionDate?: string | null;
  deliveryDate?: string | null;
  deliveryTime?: string | null;
}) {
  const mail = buildStudioPaymentConfirmedEmail(input);
  const studioTo = ordersInboxForCity(input.citySlug);
  const kind =
    input.event ||
    (input.paymentStatus === "deposit" ? "deposit" : "paid");
  const paymentKey = input.paymentId || `${kind}:${input.amount}`;
  return sendMail({
    to: studioTo,
    from: "orders",
    subject: mail.subject,
    html: mail.html,
    replyTo: MAILBOX.ordersReplyTo,
    citySlug: input.citySlug,
    transactional: true,
    category: "INTERNAL_OPERATIONAL",
    disableTeamBcc: true,
    eventKey: `order:${input.orderId}:payment-${paymentKey}:studio`,
    relatedType: "order",
    relatedId: input.orderId,
  });
}

export async function notifyCustomerPaymentConfirmed(input: {
  orderId: string;
  reference: string;
  locale?: string | null;
  customerName: string;
  email?: string | null;
  citySlug?: string | null;
  paymentId?: string | null;
}) {
  const to = customerEmailOrNull(input.email);
  if (!to) return null;
  const locale = customerMailLocale(input.locale);
  const mail = buildOrderStatusEmail({
    locale,
    reference: input.reference,
    customerName: input.customerName,
    status: "payment_accepted",
    citySlug: input.citySlug,
    email: to,
  });
  return sendMail({
    to,
    from: "orders",
    subject: mail.subject,
    html: mail.html,
    replyTo: MAILBOX.ordersReplyTo,
    citySlug: input.citySlug,
    transactional: true,
    category: "CUSTOMER_TRANSACTIONAL",
    disableTeamBcc: true,
    eventKey: `order:${input.orderId}:payment-${input.paymentId || "paid"}:customer`,
    relatedType: "order",
    relatedId: input.orderId,
  });
}

export async function notifyOrderStatusEmail(input: {
  orderId: string;
  reference: string;
  locale: string;
  status: string;
  customerName: string;
  email?: string | null;
  citySlug?: string | null;
  fulfillment?: string | null;
}) {
  // Pickup ready, delivered/collected, cancelled. No making emails.
  const customerFacing = ["ready_pickup", "delivered", "cancelled"];
  const status =
    input.status === "ready_ship" && input.fulfillment === "pickup"
      ? "ready_pickup"
      : input.status;
  if (status === "ready_ship" || status === "ready") return null;
  if (!customerFacing.includes(status)) return null;
  const to = customerEmailOrNull(input.email);
  if (!to) return null;

  const locale = customerMailLocale(input.locale);
  const mailStatus = status === "delivered" ? "completed" : status;
  const mail = buildOrderStatusEmail({
    locale,
    reference: input.reference,
    customerName: input.customerName,
    status: mailStatus,
    citySlug: input.citySlug,
    email: to,
  });

  return sendMail({
    to,
    from: "orders",
    subject: mail.subject,
    html: mail.html,
    replyTo: MAILBOX.ordersReplyTo,
    citySlug: input.citySlug,
    transactional: true,
    category: "CUSTOMER_TRANSACTIONAL",
    disableTeamBcc: true,
    eventKey: `order:${input.orderId}:status:${status}:customer`,
    relatedType: "order",
    relatedId: input.orderId,
  });
}

export async function notifyInquiryEmails(
  payload: InquiryMailPayload & { inquiryId?: string },
) {
  const results = [];
  const studio = buildInquiryStudioEmail(payload);
  const studioTo = studioInboxForCity(payload.citySlug);

  results.push(
    await sendMail({
      to: studioTo,
      from: "info",
      subject: studio.subject,
      html: studio.html,
      replyTo: payload.email || MAILBOX.replyTo,
      citySlug: payload.citySlug,
      transactional: true,
      category: "INTERNAL_OPERATIONAL",
      disableTeamBcc: true,
      eventKey: payload.inquiryId
        ? `inquiry:${payload.inquiryId}:received:studio`
        : undefined,
      relatedType: "inquiry",
      relatedId: payload.inquiryId,
    }),
  );

  const customerTo = customerEmailOrNull(payload.email);
  if (customerTo) {
    const ack = buildInquiryAckEmail(payload);
    results.push(
      await sendMail({
        to: customerTo,
        from: "info",
        subject: ack.subject,
        html: ack.html,
        replyTo: MAILBOX.replyTo,
        citySlug: payload.citySlug,
        transactional: true,
        category: "CUSTOMER_TRANSACTIONAL",
        eventKey: payload.inquiryId
          ? `inquiry:${payload.inquiryId}:ack:customer`
          : undefined,
        relatedType: "inquiry",
        relatedId: payload.inquiryId,
      }),
    );
  }

  return results;
}

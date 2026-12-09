import { MAILBOX, studioInboxForCity } from "@/lib/mail/config";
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
} from "@/lib/mail/templates";

/**
 * Fire-and-forget safe: callers may await but failures must not break checkout.
 * WhatsApp confirmation flow remains the primary customer channel.
 */
export async function notifyOrderEmails(
  payload: OrderMailPayload & { orderId?: string; citySlug?: string | null },
) {
  const customer = buildOrderCustomerEmail(payload);
  const studio = buildOrderStudioEmail({
    ...payload,
    orderId: payload.orderId,
  });
  const results = [];
  const studioTo = studioInboxForCity(payload.citySlug);

  if (payload.email) {
    results.push(
      await sendMail({
        to: payload.email,
        from: "orders",
        subject: customer.subject,
        html: customer.html,
        replyTo: MAILBOX.replyTo,
        citySlug: payload.citySlug,
        transactional: true,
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
      replyTo: payload.email || MAILBOX.replyTo,
      citySlug: payload.citySlug,
      transactional: true,
      eventKey: payload.orderId
        ? `order:${payload.orderId}:received:studio`
        : `order-ref:${payload.reference}:received:studio`,
      relatedType: "order",
      relatedId: payload.orderId || payload.reference,
    }),
  );

  return results;
}

/** Studio inbox: bank confirmed — start production (full or deposit). */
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
}) {
  const mail = buildStudioPaymentConfirmedEmail(input);
  const studioTo = studioInboxForCity(input.citySlug);
  const kind = input.paymentStatus === "deposit" ? "deposit" : "paid";
  return sendMail({
    to: studioTo,
    from: "orders",
    subject: mail.subject,
    html: mail.html,
    replyTo: MAILBOX.replyTo,
    citySlug: input.citySlug,
    transactional: true,
    eventKey: `order:${input.orderId}:payment-${kind}:studio`,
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
}) {
  // Customer mail: Ready (pickup/ship) + cancelled only — skip paid/accepted noise.
  const customerFacing = ["ready_pickup", "ready_ship", "cancelled"];
  if (!customerFacing.includes(input.status) || !input.email) return null;

  const { isLocale } = await import("@/i18n/config");
  const locale = isLocale(input.locale) ? input.locale : "en";
  const mail = buildOrderStatusEmail({
    locale,
    reference: input.reference,
    customerName: input.customerName,
    status: input.status,
    citySlug: input.citySlug,
    email: input.email,
  });

  return sendMail({
    to: input.email,
    from: "orders",
    subject: mail.subject,
    html: mail.html,
    replyTo: MAILBOX.replyTo,
    citySlug: input.citySlug,
    transactional: true,
    eventKey: `order:${input.orderId}:status:${input.status}:customer`,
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
      eventKey: payload.inquiryId
        ? `inquiry:${payload.inquiryId}:received:studio`
        : undefined,
      relatedType: "inquiry",
      relatedId: payload.inquiryId,
    }),
  );

  if (payload.email) {
    const ack = buildInquiryAckEmail(payload);
    results.push(
      await sendMail({
        to: payload.email,
        from: "info",
        subject: ack.subject,
        html: ack.html,
        replyTo: MAILBOX.replyTo,
        citySlug: payload.citySlug,
        transactional: false,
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

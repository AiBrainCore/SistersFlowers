import type { Locale } from "@/i18n/config";
import { MAILBOX, mailPublicSiteUrl } from "@/lib/mail/config";
import {
  authCopy,
  formatVnd,
  inquiryCopy,
  inquiryStudioCopy,
  mailStaffLocaleForCustomer,
  orderCustomerCopy,
  orderStatusCopy,
  orderStudioCopy,
  studioPaymentCopy,
} from "@/lib/mail/copy";
import {
  escapeHtml,
  mailButton,
  mailDetailTable,
  mailHeading,
  mailMuted,
  mailParagraph,
  renderMailLayout,
} from "@/lib/mail/layout";
import {
  cityLabel,
  citySubjectTag,
  studioAddress,
  studioContactForCity,
  studioPhoneLine,
} from "@/lib/mail/studio";

export type OrderMailItem = {
  name: string;
  qty: number;
  price: number;
  /** Catalog SKU when known — shown so similar names stay distinguishable */
  sku?: string | null;
};

export type OrderMailPayload = {
  locale: Locale;
  reference: string;
  customerName: string;
  phone: string;
  email?: string | null;
  address: string;
  zone?: string | null;
  citySlug?: string | null;
  deliveryDate?: string | null;
  deliveryTime?: string | null;
  notes?: string | null;
  fulfillment?: string | null;
  paymentMethod?: string | null;
  recipientName?: string | null;
  recipientPhone?: string | null;
  cardMessage?: string | null;
  anonymousSender?: boolean | null;
  hotelName?: string | null;
  roomNumber?: string | null;
  subtotal: number;
  deliveryFee?: number | null;
  deliveryTotal: number;
  items: OrderMailItem[];
};

export type InquiryMailPayload = {
  locale: Locale;
  variant: string;
  name: string;
  email: string;
  phone?: string | null;
  message: string;
  citySlug?: string | null;
  date?: string | null;
  hotel?: string | null;
  venue?: string | null;
};

function itemsHtml(items: OrderMailItem[], locale: Locale) {
  return items
    .map((item) => {
      const sku = item.sku?.trim();
      const nameLine = `${escapeHtml(item.name)} × ${item.qty}`;
      const skuLine = sku
        ? `<div style="margin-top:2px;font-size:12px;letter-spacing:0.04em;color:#6b635c;">SKU ${escapeHtml(sku)}</div>`
        : "";
      return `<tr>
  <td style="padding:8px 0;border-bottom:1px solid #e8d9cc;vertical-align:top;">${nameLine}${skuLine}</td>
  <td align="right" style="padding:8px 0;border-bottom:1px solid #e8d9cc;white-space:nowrap;vertical-align:top;">${escapeHtml(formatVnd(item.price * item.qty, locale))}</td>
</tr>`;
    })
    .join("");
}

function customerOrderUrl(locale: Locale, reference: string) {
  const ref = encodeURIComponent(reference);
  return mailPublicSiteUrl(`/${locale}/checkout/success?ref=${ref}`);
}

function studioOrderUrl(orderId?: string | null) {
  if (orderId) return mailPublicSiteUrl(`/admin/orders/${orderId}`);
  return mailPublicSiteUrl("/admin/orders");
}

function withCityTag(subject: string, citySlug?: string | null) {
  const tag = citySubjectTag(citySlug);
  return tag ? `${tag} ${subject}` : subject;
}

function cityRow(
  locale: Locale,
  citySlug?: string | null,
  branchLabel?: string,
): Array<[string, string]> {
  const label = cityLabel(citySlug, locale);
  if (!label) return [];
  const key = branchLabel || orderCustomerCopy(locale).branchLabel;
  return [
    [
      key,
      `<strong style="color:#C24712;">${escapeHtml(label)}</strong>`,
    ],
  ];
}

export function buildOrderCustomerEmail(payload: OrderMailPayload) {
  const c = orderCustomerCopy(payload.locale);
  const branch = cityLabel(payload.citySlug, payload.locale);
  const when = [payload.deliveryDate, payload.deliveryTime]
    .filter(Boolean)
    .join(" · ");
  const rows: Array<[string, string]> = [
    ...cityRow(payload.locale, payload.citySlug, c.branchLabel),
    ["Ref", escapeHtml(payload.reference)],
    [c.phoneLabel, escapeHtml(payload.phone)],
    [c.addressLabel, escapeHtml(payload.address)],
  ];
  if (when) rows.push([c.dateLabel, escapeHtml(when)]);
  if (payload.notes) rows.push([c.notesLabel, escapeHtml(payload.notes)]);
  rows.push([
    c.deliveryLabel,
    escapeHtml(formatVnd(payload.deliveryFee ?? 0, payload.locale)),
  ]);
  rows.push([
    c.totalLabel,
    `<strong>${escapeHtml(formatVnd(payload.deliveryTotal, payload.locale))}</strong>`,
  ]);

  const body = [
    mailHeading(c.heading),
    mailParagraph(escapeHtml(c.intro(payload.customerName, branch))),
    mailMuted(escapeHtml(c.statusNote)),
    mailDetailTable(rows),
    `<p style="margin:16px 0 6px;font-size:13px;color:#6b635c;text-align:center;">${escapeHtml(c.itemsLabel)}</p>`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${itemsHtml(payload.items, payload.locale)}</table>`,
    mailButton(
      customerOrderUrl(payload.locale, payload.reference),
      c.cta,
    ),
  ].join("\n");

  return {
    subject: withCityTag(c.subject(payload.reference), payload.citySlug),
    html: renderMailLayout({
      bodyHtml: body,
      preheader: c.preheader(payload.reference),
      citySlug: payload.citySlug,
      locale: payload.locale,
      toEmail: payload.email,
    }),
  };
}

export function buildOrderStudioEmail(
  payload: OrderMailPayload & { orderId?: string },
) {
  const staffLocale = mailStaffLocaleForCustomer(payload.locale);
  const c = orderStudioCopy(staffLocale);
  const studio = studioContactForCity(payload.citySlug);
  const city = cityLabel(payload.citySlug, staffLocale) || "—";
  const when =
    [payload.deliveryDate, payload.deliveryTime].filter(Boolean).join(" · ") ||
    "—";
  const receiver =
    payload.recipientName || payload.recipientPhone
      ? [
          payload.recipientName || "—",
          payload.recipientPhone || null,
        ]
          .filter(Boolean)
          .join(" · ")
      : c.receiverSameAsBuyer;
  const card = payload.cardMessage?.trim();
  const rows: Array<[string, string]> = [
    [
      c.branchLabel,
      `<strong style="color:#C24712;">${escapeHtml(city)}</strong>`,
    ],
    [c.referenceLabel, escapeHtml(payload.reference)],
    [c.localeLabel, escapeHtml(payload.locale)],
    [c.fulfillmentLabel, escapeHtml(payload.fulfillment || "delivery")],
    [c.paymentMethodLabel, escapeHtml(payload.paymentMethod || "—")],
    [
      c.buyerLabel,
      `${escapeHtml(payload.customerName)}<br/>${escapeHtml(payload.phone)}${
        payload.email ? `<br/>${escapeHtml(payload.email)}` : ""
      }${
        payload.anonymousSender
          ? `<br/><em style="color:#C24712;">${escapeHtml(c.anonymousToRecipient)}</em>`
          : ""
      }`,
    ],
    [c.receiverLabel, escapeHtml(receiver)],
    [c.addressLabel, escapeHtml(payload.address)],
    [c.zoneLabel, escapeHtml(payload.zone || "—")],
    [c.deliveryWhenLabel, escapeHtml(when)],
  ];
  if (payload.hotelName || payload.roomNumber) {
    rows.push([
      c.hotelRoomLabel,
      escapeHtml(
        [payload.hotelName, payload.roomNumber].filter(Boolean).join(" · ") ||
          "—",
      ),
    ]);
  }
  if (card) {
    rows.push([
      c.handwrittenCardLabel,
      `<strong style="color:#C24712;">${escapeHtml(c.handwrittenCardWrite)}</strong><br/><em style="font-size:15px;">“${escapeHtml(card)}”</em>`,
    ]);
  } else {
    rows.push([c.handwrittenCardLabel, escapeHtml(c.handwrittenCardNone)]);
  }
  rows.push(
    [c.notesLabel, escapeHtml(payload.notes || "—")],
    [c.totalLabel, escapeHtml(formatVnd(payload.deliveryTotal, staffLocale))],
  );
  if (studio) {
    rows.splice(1, 0, [
      c.studioDeskLabel,
      `${escapeHtml(studioAddress(studio, staffLocale))}<br/>${escapeHtml(studioPhoneLine(studio))}`,
    ]);
  }

  const cardBanner = card
    ? mailParagraph(
        `<strong style="color:#C24712;">${escapeHtml(c.handwrittenCardBanner)}</strong>`,
      )
    : "";

  const body = [
    mailHeading(c.heading(city === "—" ? null : city)),
    mailParagraph(escapeHtml(c.intro(city === "—" ? null : city))),
    cardBanner,
    mailDetailTable(rows),
    `<p style="margin:16px 0 6px;font-size:13px;color:#6b635c;text-align:center;">${escapeHtml(c.itemsLabel)}</p>`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${itemsHtml(payload.items, staffLocale)}</table>`,
    mailButton(studioOrderUrl(payload.orderId), c.openAdmin),
  ].join("\n");

  return {
    subject: withCityTag(
      c.subject(payload.reference, payload.customerName),
      payload.citySlug,
    ),
    html: renderMailLayout({
      bodyHtml: body,
      preheader: c.preheader(payload.reference),
      citySlug: payload.citySlug,
      locale: staffLocale,
      toEmail: MAILBOX.studioInbox,
    }),
  };
}

export function buildWelcomeEmail(
  locale: Locale,
  name?: string,
  toEmail?: string | null,
) {
  const c = authCopy(locale);
  const body = [
    mailHeading(c.welcomeHeading),
    mailParagraph(escapeHtml(c.welcomeIntro(name))),
    mailParagraph(escapeHtml(c.welcomeBody)),
    mailButton(
      mailPublicSiteUrl(`/${locale}/account`),
      c.accountCta,
    ),
  ].join("\n");
  return {
    subject: c.welcomeSubject,
    html: renderMailLayout({
      bodyHtml: body,
      preheader: c.welcomeSubject,
      locale,
      toEmail,
    }),
  };
}

export function buildVerifyEmail(
  locale: Locale,
  verifyUrl: string,
  toEmail?: string | null,
) {
  const c = authCopy(locale);
  const body = [
    mailHeading(c.verifyHeading),
    mailParagraph(escapeHtml(c.verifyIntro)),
    mailButton(verifyUrl, c.verifyCta),
    mailMuted(escapeHtml(c.verifyHint)),
  ].join("\n");
  return {
    subject: c.verifySubject,
    html: renderMailLayout({
      bodyHtml: body,
      preheader: c.verifySubject,
      locale,
      toEmail,
    }),
  };
}

export function buildOrderStatusEmail(input: {
  locale: Locale;
  reference: string;
  customerName: string;
  status: string;
  citySlug?: string | null;
  email?: string | null;
}) {
  const c = orderStatusCopy(input.locale, input.status);
  const branch = cityLabel(input.citySlug, input.locale);
  const rows: Array<[string, string]> = [
    ...cityRow(input.locale, input.citySlug, c.branchLabel),
    ["Ref", escapeHtml(input.reference)],
    [c.statusLabel, escapeHtml(c.heading)],
  ];
  const body = [
    mailHeading(c.heading),
    mailParagraph(escapeHtml(c.intro(input.customerName, branch))),
    mailDetailTable(rows),
    mailMuted(escapeHtml(c.support)),
    mailButton(customerOrderUrl(input.locale, input.reference), c.cta),
  ].join("\n");
  return {
    subject: withCityTag(c.subject(input.reference), input.citySlug),
    html: renderMailLayout({
      bodyHtml: body,
      preheader: c.subject(input.reference),
      citySlug: input.citySlug,
      locale: input.locale,
      toEmail: input.email,
    }),
  };
}

/** Studio: money confirmed — start making the bouquet (VI if guest was vi, else EN). */
export function buildStudioPaymentConfirmedEmail(input: {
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
  const staffLocale = mailStaffLocaleForCustomer(input.locale);
  const c = studioPaymentCopy(staffLocale);
  const city = cityLabel(input.citySlug, staffLocale) || "—";
  const next =
    input.fulfillment === "pickup" ? c.nextPickup : c.nextDelivery;
  const isDeposit = input.paymentStatus === "deposit";
  const rows: Array<[string, string]> = [
    [
      c.branchLabel,
      `<strong style="color:#C24712;">${escapeHtml(city)}</strong>`,
    ],
    [c.referenceLabel, escapeHtml(input.reference)],
    [c.customerLabel, escapeHtml(input.customerName)],
    [c.phoneLabel, escapeHtml(input.phone)],
    [c.amountLabel, escapeHtml(formatVnd(input.amount, staffLocale))],
  ];
  if (typeof input.total === "number") {
    rows.push([c.totalLabel, escapeHtml(formatVnd(input.total, staffLocale))]);
  }
  if (isDeposit && typeof input.remain === "number") {
    rows.push([
      c.remainLabel,
      escapeHtml(formatVnd(input.remain, staffLocale)),
    ]);
  }
  rows.push(
    [c.fulfillmentLabel, escapeHtml(input.fulfillment || "—")],
    [c.statusLabel, escapeHtml(input.advancedTo || "—")],
  );
  const body = [
    mailHeading(isDeposit ? c.depositHeading : c.heading),
    mailParagraph(escapeHtml(next)),
    mailDetailTable(rows),
    mailButton(studioOrderUrl(input.orderId), c.openOrder),
  ].join("\n");
  return {
    subject: withCityTag(
      isDeposit ? c.depositSubject(input.reference) : c.subject(input.reference),
      input.citySlug,
    ),
    html: renderMailLayout({
      bodyHtml: body,
      preheader: isDeposit
        ? c.depositPreheader(input.reference)
        : c.preheader(input.reference),
      citySlug: input.citySlug,
      locale: staffLocale,
      toEmail: MAILBOX.studioInbox,
    }),
  };
}

export function buildInquiryStudioEmail(payload: InquiryMailPayload) {
  const staffLocale = mailStaffLocaleForCustomer(payload.locale);
  const c = inquiryStudioCopy(staffLocale);
  const city = cityLabel(payload.citySlug, staffLocale) || "—";
  const rows: Array<[string, string]> = [
    [
      c.studioBranchLabel,
      `<strong style="color:#C24712;">${escapeHtml(city)}</strong>`,
    ],
    [c.studioTypeLabel, escapeHtml(payload.variant)],
    [c.studioNameLabel, escapeHtml(payload.name)],
    [c.studioEmailLabel, escapeHtml(payload.email)],
    [c.studioPhoneLabel, escapeHtml(payload.phone || "—")],
    [c.studioDateLabel, escapeHtml(payload.date || "—")],
    [c.studioHotelLabel, escapeHtml(payload.hotel || "—")],
    [c.studioVenueLabel, escapeHtml(payload.venue || "—")],
    [c.studioMessageLabel, escapeHtml(payload.message)],
  ];
  const heading = c.studioHeading(city === "—" ? null : city);
  const body = [
    mailHeading(heading),
    mailParagraph(escapeHtml(c.studioIntro(city === "—" ? null : city))),
    mailDetailTable(rows),
    mailButton(mailPublicSiteUrl("/admin/inquiries"), c.studioOpen),
  ].join("\n");
  return {
    subject: withCityTag(
      c.studioSubject(payload.variant, payload.name),
      payload.citySlug,
    ),
    html: renderMailLayout({
      bodyHtml: body,
      preheader: heading,
      citySlug: payload.citySlug,
      locale: staffLocale,
      toEmail: MAILBOX.studioInbox,
    }),
  };
}

export function buildInquiryAckEmail(payload: InquiryMailPayload) {
  const c = inquiryCopy(payload.locale);
  const branch = cityLabel(payload.citySlug, payload.locale);
  const body = [
    mailHeading(c.ackHeading),
    mailParagraph(escapeHtml(c.ackIntro(payload.name, branch))),
    mailParagraph(escapeHtml(c.ackBody)),
    ...(branch
      ? [
          mailDetailTable([
            [
              c.studioBranchLabel,
              `<strong style="color:#C24712;">${escapeHtml(branch)}</strong>`,
            ],
          ]),
        ]
      : []),
    mailButton(
      mailPublicSiteUrl(`/${payload.locale}/shop`),
      c.shopCta,
    ),
  ].join("\n");
  return {
    subject: withCityTag(c.ackSubject, payload.citySlug),
    html: renderMailLayout({
      bodyHtml: body,
      preheader: c.ackSubject,
      citySlug: payload.citySlug,
      locale: payload.locale,
      toEmail: payload.email,
    }),
  };
}

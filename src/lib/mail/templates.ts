import type { Locale } from "@/i18n/config";
import { qualifiesForFreeDelivery } from "@/lib/free-delivery";
import { MAILBOX, mailPublicSiteUrl } from "@/lib/mail/config";
import {
  authCopy,
  formatVnd,
  inquiryCopy,
  inquiryStudioCopy,
  mailStaffLocaleForCustomer,
  orderCustomerCopy,
  orderStatusCopy,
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
import {
  amountReceived,
  formatOpsDay,
  labelCustomerLocale,
  labelFulfillment,
  labelOrderSource,
  labelPaymentMethod,
  labelPaymentStatus,
  labelWorkflowStatus,
  labelZone,
  outstandingBalance,
} from "@/lib/mail/ops-labels";
import { ordersInboxForCity } from "@/lib/mail/config";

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
  deliveryKm?: number | null;
  deliveryTotal: number;
  items: OrderMailItem[];
  source?: string | null;
  sellerName?: string | null;
  sellerTaxCode?: string | null;
  payUrl?: string | null;
  paymentStatus?: string | null;
  depositAmount?: number | null;
  productionDate?: string | null;
  workflowStatus?: string | null;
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
    ...(payload.sellerName
      ? ([[
          c.sellerLabel,
          escapeHtml(
            payload.sellerTaxCode
              ? `${payload.sellerName} · ${payload.sellerTaxCode}`
              : payload.sellerName,
          ),
        ]] as Array<[string, string]>)
      : []),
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
  const freeDelivery =
    payload.deliveryFee === 0 &&
    qualifiesForFreeDelivery({
      citySlug: payload.citySlug,
      subtotal: payload.subtotal,
      km: payload.deliveryKm,
      fulfillment: payload.fulfillment,
    });

  const body = [
    mailHeading(c.heading),
    mailParagraph(escapeHtml(c.intro(payload.customerName, branch))),
    mailMuted(escapeHtml(c.statusNote)),
    mailDetailTable(rows),
    freeDelivery ? mailMuted(escapeHtml(c.freeDeliveryNote)) : "",
    `<p style="margin:16px 0 6px;font-size:13px;color:#6b635c;text-align:center;">${escapeHtml(c.itemsLabel)}</p>`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${itemsHtml(payload.items, payload.locale)}</table>`,
    payload.payUrl
      ? mailButton(payload.payUrl, c.payCta)
      : mailButton(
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
      category: "CUSTOMER_TRANSACTIONAL",
    }),
  };
}

function opsInstruction(payload: OrderMailPayload) {
  const pickup = payload.fulfillment === "pickup";
  const production = formatOpsDay(payload.productionDate);
  const when = [formatOpsDay(payload.deliveryDate), payload.deliveryTime]
    .filter((part) => part && part !== "—")
    .join(" · ");
  if (pickup) {
    return `Khách nhận tại cửa hàng. Chuẩn bị theo ngày làm hoa${production !== "—" ? ` ${production}` : ""}${when ? `, giờ nhận ${when}` : ""}.`;
  }
  return `Đơn giao hàng. Làm theo lịch sản xuất${production !== "—" ? ` ngày ${production}` : ""}${when ? `, giao ${when}` : ""}. Không bắt đầu làm ngay chỉ vì đã nhận tiền nếu lịch làm hoa là ngày khác.`;
}

export function buildOrderStudioEmail(
  payload: OrderMailPayload & { orderId?: string },
) {
  const studio = studioContactForCity(payload.citySlug);
  const city = cityLabel(payload.citySlug, "vi") || "—";
  const when =
    [formatOpsDay(payload.deliveryDate), payload.deliveryTime]
      .filter((part) => part && part !== "—")
      .join(" · ") || "—";
  const received = amountReceived({
    paymentStatus: payload.paymentStatus,
    depositAmount: payload.depositAmount,
    deliveryTotal: payload.deliveryTotal,
  });
  const remain = outstandingBalance({
    paymentStatus: payload.paymentStatus,
    depositAmount: payload.depositAmount,
    deliveryTotal: payload.deliveryTotal,
  });
  const receiver =
    payload.recipientName || payload.recipientPhone
      ? [payload.recipientName || "—", payload.recipientPhone || null]
          .filter(Boolean)
          .join(" · ")
      : "Trùng người mua (không có người nhận riêng)";
  const card = payload.cardMessage?.trim();
  const source = payload.source || "shop";
  const rows: Array<[string, string]> = [
    [
      "Chi nhánh",
      `<strong style="color:#C24712;">${escapeHtml(city)}</strong>`,
    ],
    ["Mã đơn", escapeHtml(payload.reference)],
    ["Nguồn đơn", escapeHtml(labelOrderSource(source))],
    ["Ngôn ngữ khách", escapeHtml(labelCustomerLocale(payload.locale))],
    ["Hình thức", escapeHtml(labelFulfillment(payload.fulfillment))],
    [
      "Người mua",
      `${escapeHtml(payload.customerName)}<br/>${escapeHtml(payload.phone)}${
        payload.email ? `<br/>${escapeHtml(payload.email)}` : ""
      }${
        payload.anonymousSender
          ? `<br/><em style="color:#C24712;">Ẩn danh với người nhận</em>`
          : ""
      }`,
    ],
    ["Người nhận", escapeHtml(receiver)],
    ["Địa chỉ", escapeHtml(payload.address)],
    ["Khu vực", escapeHtml(labelZone(payload.zone, payload.citySlug))],
    ["Ngày làm hoa", escapeHtml(formatOpsDay(payload.productionDate))],
    [
      payload.fulfillment === "pickup" ? "Nhận lúc" : "Giao lúc",
      escapeHtml(when),
    ],
    [
      "Phí giao",
      escapeHtml(
        payload.deliveryFee == null
          ? "Báo giá"
          : formatVnd(payload.deliveryFee, "vi"),
      ),
    ],
    ["Tổng đơn", escapeHtml(formatVnd(payload.deliveryTotal, "vi"))],
    ["Đã nhận", escapeHtml(formatVnd(received, "vi"))],
    ["Còn lại", escapeHtml(formatVnd(remain, "vi"))],
    ["Phương thức thanh toán", escapeHtml(labelPaymentMethod(payload.paymentMethod))],
    ["Trạng thái thanh toán", escapeHtml(labelPaymentStatus(payload.paymentStatus))],
  ];
  if (payload.workflowStatus) {
    rows.push([
      "Trạng thái đơn",
      escapeHtml(labelWorkflowStatus(payload.workflowStatus)),
    ]);
  }
  if (studio) {
    rows.splice(1, 0, [
      "Quầy studio",
      `${escapeHtml(studioAddress(studio, "vi"))}<br/>${escapeHtml(studioPhoneLine(studio))}`,
    ]);
  }
  if (payload.hotelName || payload.roomNumber) {
    rows.push([
      "Khách sạn / phòng",
      escapeHtml(
        [payload.hotelName, payload.roomNumber].filter(Boolean).join(" · ") ||
          "—",
      ),
    ]);
  }
  if (card) {
    rows.push([
      "Thiệp viết tay",
      `<strong style="color:#C24712;">VIẾT ĐOẠN NÀY LÊN THIỆP</strong><br/><em style="font-size:15px;">“${escapeHtml(card)}”</em>`,
    ]);
  }
  if (
    payload.deliveryFee === 0 &&
    qualifiesForFreeDelivery({
      citySlug: payload.citySlug,
      subtotal: payload.subtotal,
      km: payload.deliveryKm,
      fulfillment: payload.fulfillment,
    })
  ) {
    rows.push([
      "Giao miễn phí",
      "trong 5 km, vì tiền hoa từ 1.000.000 ₫.",
    ]);
  }
  rows.push(["Ghi chú", escapeHtml(payload.notes || "—")]);

  const heading =
    source === "studio"
      ? `Đơn hàng thủ công — ${city}`
      : `Đơn hàng mới — ${city}`;
  const body = [
    mailHeading(heading),
    mailParagraph(escapeHtml(opsInstruction(payload))),
    card
      ? mailParagraph(
          `<strong style="color:#C24712;">Cần viết thiệp tay — nội dung nằm trong bảng bên dưới.</strong>`,
        )
      : "",
    mailDetailTable(rows),
    `<p style="margin:16px 0 6px;font-size:13px;color:#6b635c;text-align:center;">Sản phẩm</p>`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${itemsHtml(payload.items, "vi")}</table>`,
    mailButton(studioOrderUrl(payload.orderId), "Mở đơn trong admin"),
  ].join("\n");

  return {
    subject: withCityTag(`Đơn hàng mới – ${payload.reference}`, payload.citySlug),
    html: renderMailLayout({
      bodyHtml: body,
      preheader: `Đơn hàng mới ${payload.reference}`,
      citySlug: payload.citySlug,
      locale: "vi",
      toEmail: ordersInboxForCity(payload.citySlug),
      category: "INTERNAL_OPERATIONAL",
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
      category: "MARKETING",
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
      category: "AUTH_SECURITY",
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
      category: "CUSTOMER_TRANSACTIONAL",
    }),
  };
}

/** Studio: money confirmed — start making the bouquet (VI if guest was vi, else EN). */
export type StudioPaymentEvent =
  | "deposit"
  | "partial"
  | "paid"
  | "cancelled"
  | "refunded";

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
  totalReceived?: number | null;
  event?: StudioPaymentEvent | null;
  productionDate?: string | null;
  deliveryDate?: string | null;
  deliveryTime?: string | null;
}) {
  const city = cityLabel(input.citySlug, "vi") || "—";
  const event: StudioPaymentEvent =
    input.event ||
    (input.paymentStatus === "deposit" ? "deposit" : "paid");
  const eventLabel =
    event === "deposit"
      ? "Đã nhận tiền đặt cọc"
      : event === "partial"
        ? "Đã nhận thanh toán một phần"
        : event === "cancelled"
          ? "Đơn đã hủy"
          : event === "refunded"
            ? "Đã ghi nhận hoàn tiền"
            : "Đã thanh toán đầy đủ";
  const total = typeof input.total === "number" ? input.total : input.amount;
  const received =
    typeof input.totalReceived === "number" ? input.totalReceived : input.amount;
  const remain = typeof input.remain === "number" ? input.remain : 0;
  const pickup = input.fulfillment === "pickup";
  const production = formatOpsDay(input.productionDate);
  const instruction = pickup
    ? `Khách nhận tại cửa hàng. Làm theo ngày làm hoa${production !== "—" ? ` ${production}` : ""}.`
    : `Đơn giao hàng. Làm theo lịch sản xuất${production !== "—" ? ` ngày ${production}` : ""}. Không bắt đầu làm ngay chỉ vì đã nhận tiền nếu lịch làm hoa là ngày khác.`;
  const rows: Array<[string, string]> = [
    [
      "Chi nhánh",
      `<strong style="color:#C24712;">${escapeHtml(city)}</strong>`,
    ],
    ["Mã đơn", escapeHtml(input.reference)],
    ["Khách", escapeHtml(input.customerName)],
    ["Điện thoại", escapeHtml(input.phone)],
    ["Hình thức", escapeHtml(labelFulfillment(input.fulfillment))],
    ["Số tiền lần này", escapeHtml(formatVnd(input.amount, "vi"))],
    ["Tổng đã nhận", escapeHtml(formatVnd(received, "vi"))],
    ["Tổng đơn", escapeHtml(formatVnd(total, "vi"))],
    ["Còn lại", escapeHtml(formatVnd(remain, "vi"))],
    [
      "Trạng thái thanh toán",
      escapeHtml(labelPaymentStatus(input.paymentStatus)),
    ],
  ];
  if (input.advancedTo) {
    rows.push([
      "Trạng thái đơn",
      escapeHtml(labelWorkflowStatus(input.advancedTo)),
    ]);
  }
  if (input.deliveryDate || input.deliveryTime) {
    rows.push([
      pickup ? "Nhận lúc" : "Giao lúc",
      escapeHtml(
        [formatOpsDay(input.deliveryDate), input.deliveryTime]
          .filter((part) => part && part !== "—")
          .join(" · ") || "—",
      ),
    ]);
  }
  const body = [
    mailHeading(eventLabel),
    mailParagraph(escapeHtml(instruction)),
    mailDetailTable(rows),
    mailButton(studioOrderUrl(input.orderId), "Mở đơn trong admin"),
  ].join("\n");
  return {
    subject: withCityTag(`${eventLabel} – ${input.reference}`, input.citySlug),
    html: renderMailLayout({
      bodyHtml: body,
      preheader: `${eventLabel} ${input.reference}`,
      citySlug: input.citySlug,
      locale: "vi",
      toEmail: ordersInboxForCity(input.citySlug),
      category: "INTERNAL_OPERATIONAL",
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
      category: "INTERNAL_OPERATIONAL",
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
      category: "CUSTOMER_TRANSACTIONAL",
    }),
  };
}

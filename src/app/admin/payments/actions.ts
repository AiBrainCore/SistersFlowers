"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireStaff, verifyStaffPassword } from "@/lib/admin-auth";
import { roleAtLeast } from "@/lib/staff-roles";
import { setCheckoutTestProductEnabled } from "@/lib/checkout-test-product";
import { ensurePaymentMethodSettings } from "@/lib/payments/catalog";
import { markIntentPaidAndAdvance } from "@/lib/payments/confirm-flow";
import {
  orderMatchesCityScope,
  type CityScope,
  type StaffRole,
} from "@/lib/staff-roles";
import { writeStaffAudit } from "@/lib/staff-audit";

async function requireAdmin(minRole: StaffRole = "florist") {
  return requireStaff({ minRole });
}

function staffActor(staff: { id: string; name?: string | null; email?: string | null }) {
  const who = staff.name || staff.email || "staff";
  return `staff:${who}`;
}

async function loadOrderForStaff(orderId: string, cityScope: CityScope) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { branch: { include: { city: true } } },
  });
  if (!order || !orderMatchesCityScope(cityScope, order)) {
    return null;
  }
  return order;
}

/** Publish / hide the 1,000₫ staff checkout smoke-test product. */
export async function setCheckoutTestProductAction(formData: FormData) {
  await requireAdmin("owner");
  const enabled = String(formData.get("enabled") || "") === "1";
  await setCheckoutTestProductEnabled(enabled);
  console.info("[payments-audit]", `checkout-test:enabled=${enabled}`);
  revalidatePath("/admin/payments");
  revalidatePath("/admin/products");
  redirect(
    enabled
      ? "/admin/payments?saved=checkout-test-on"
      : "/admin/payments?saved=checkout-test-off",
  );
}

export async function savePaymentMethodSettingsAction(formData: FormData) {
  await requireAdmin("manager");
  await ensurePaymentMethodSettings();
  const methodId = String(formData.get("methodId") || "");
  if (!methodId) redirect("/admin/payments?error=method");

  const enabled = formData.get("enabled") === "on";
  const comingSoon = formData.get("comingSoon") === "on";
  const sortOrder = Number(formData.get("sortOrder") || 0) || 0;

  await prisma.paymentMethodSetting.update({
    where: { methodId },
    data: { enabled, comingSoon, sortOrder },
  });

  console.info(
    "[payments-audit]",
    `method:${methodId}:enabled=${enabled}:soon=${comingSoon}:sort=${sortOrder}`,
  );

  revalidatePath("/admin/payments");
  redirect("/admin/payments?saved=methods");
}

async function requireOwnerPassword(staffId: string, password: string) {
  const row = await prisma.staffUser.findUnique({ where: { id: staffId } });
  if (!row || !verifyStaffPassword(password, row.passwordHash)) {
    redirect("/admin/payments?error=reauth");
  }
}

export async function savePaymentAccountAction(formData: FormData) {
  const staff = await requireAdmin("manager");
  const owner = roleAtLeast(staff.role, "owner");
  const id = String(formData.get("id") || "");
  const label = String(formData.get("label") || "").trim();
  const bankCode = String(formData.get("bankCode") || "").trim();
  const bankName = String(formData.get("bankName") || "").trim();
  const accountNumber = String(formData.get("accountNumber") || "").trim();
  const accountName = String(formData.get("accountName") || "").trim();
  const holderType = String(formData.get("holderType") || "household").trim();
  const citySlug = String(formData.get("citySlug") || "").trim() || null;
  const branchId = String(formData.get("branchId") || "").trim() || null;
  const sellerId = String(formData.get("sellerId") || "").trim() || null;
  const isDefault = formData.get("isDefault") === "on";
  const requestedActive = formData.get("active") === "on";
  const markVerified = formData.get("verified") === "on";
  const password = String(formData.get("ownerPassword") || "");
  const internalNote = String(formData.get("internalNote") || "").trim() || null;

  if (!label || !bankCode || !bankName || !accountNumber || !accountName || !sellerId) {
    redirect("/admin/payments?error=account");
  }
  if (staff.cityScope !== "both" && citySlug !== staff.cityScope) {
    redirect("/admin/payments?error=city");
  }

  const seller = await prisma.seller.findUnique({ where: { id: sellerId } });
  const branch = branchId
    ? await prisma.branch.findUnique({
        where: { id: branchId },
        include: { city: true },
      })
    : null;
  const { paymentAccountScopeError } = await import(
    "@/lib/payments/account-scope"
  );
  if (
    !seller ||
    paymentAccountScopeError({
      sellerId,
      sellerSlug: seller.slug,
      citySlug,
      branchId,
      branch: branch
        ? {
            id: branch.id,
            sellerId: branch.sellerId,
            citySlug: branch.city.slug,
          }
        : null,
    })
  ) {
    redirect("/admin/payments?error=scope");
  }

  const active = owner ? requestedActive : false;
  const verified = owner ? markVerified : false;
  if (owner && (verified || active || Boolean(id))) {
    await requireOwnerPassword(staff.id, password);
  }

  if (isDefault && owner) {
    await prisma.paymentAccount.updateMany({
      where: { sellerId },
      data: { isDefault: false },
    });
  }

  if (id) {
    const existing = await prisma.paymentAccount.findUnique({ where: { id } });
    if (!existing) redirect("/admin/payments?error=account");
    if (staff.cityScope !== "both" && existing.citySlug !== staff.cityScope) {
      redirect("/admin/payments?error=city");
    }
    if (!owner && (existing.verifiedAt || existing.active)) {
      redirect("/admin/payments?error=owner");
    }
    const updated = await prisma.paymentAccount.update({
      where: { id },
      data: {
        label,
        bankCode,
        bankName,
        accountNumber: accountNumber.replace(/\s/g, ""),
        accountName,
        holderType,
        currency: "VND",
        citySlug,
        branchId,
        sellerId,
        isDefault: owner ? isDefault : existing.isDefault,
        active,
        internalNote,
        verifiedAt: verified ? existing.verifiedAt || new Date() : null,
      },
    });
    await writeStaffAudit({
      staff,
      action: "payment_account.update",
      entityType: "payment_account",
      entityId: id,
      summary: `Updated receiving account ${updated.label}`,
      meta: {
        before: {
          bankCode: existing.bankCode,
          accountName: existing.accountName,
          sellerId: existing.sellerId,
          citySlug: existing.citySlug,
          active: existing.active,
          verified: Boolean(existing.verifiedAt),
        },
        after: {
          bankCode: updated.bankCode,
          accountName: updated.accountName,
          sellerId: updated.sellerId,
          citySlug: updated.citySlug,
          active: updated.active,
          verified: Boolean(updated.verifiedAt),
        },
      },
    });
  } else {
    const created = await prisma.paymentAccount.create({
      data: {
        label,
        bankCode,
        bankName,
        accountNumber: accountNumber.replace(/\s/g, ""),
        accountName,
        holderType,
        currency: "VND",
        citySlug,
        branchId,
        sellerId,
        isDefault: owner ? isDefault : false,
        active,
        verifiedAt: verified ? new Date() : null,
        internalNote,
      },
    });
    await writeStaffAudit({
      staff,
      action: "payment_account.create",
      entityType: "payment_account",
      entityId: created.id,
      summary: `Created receiving account ${created.label}`,
      meta: {
        sellerId: created.sellerId,
        citySlug: created.citySlug,
        active: created.active,
        verified: Boolean(created.verifiedAt),
      },
    });
  }

  revalidatePath("/admin/payments");
  redirect("/admin/payments?saved=account");
}

export async function saveSellerAction(formData: FormData) {
  await requireAdmin("owner");
  const id = String(formData.get("id") || "");
  const legalNameVi = String(formData.get("legalNameVi") || "").trim();
  const legalNameEn = String(formData.get("legalNameEn") || "").trim();
  const taxCode = String(formData.get("taxCode") || "").trim();
  const addressVi = String(formData.get("addressVi") || "").trim();
  const addressEn = String(formData.get("addressEn") || "").trim();
  const phoneDisplay = String(formData.get("phoneDisplay") || "").trim();
  const email = String(formData.get("email") || "").trim();
  const verified = formData.get("verified") === "on";
  if (!id || !legalNameVi || !taxCode || !addressVi) {
    redirect("/admin/payments?error=seller");
  }
  await prisma.seller.update({
    where: { id },
    data: {
      legalNameVi,
      legalNameEn: legalNameEn || legalNameVi,
      taxCode,
      addressVi,
      addressEn: addressEn || addressVi,
      phoneDisplay,
      email,
      verifiedAt: verified ? new Date() : null,
    },
  });
  revalidatePath("/admin/payments");
  redirect("/admin/payments?saved=seller");
}

export async function deletePaymentAccountAction(formData: FormData) {
  const staff = await requireAdmin("owner");
  const id = String(formData.get("id") || "");
  const password = String(formData.get("ownerPassword") || "");
  await requireOwnerPassword(staff.id, password);
  if (id) {
    const existing = await prisma.paymentAccount.findUnique({ where: { id } });
    if (staff.cityScope !== "both" && existing?.citySlug !== staff.cityScope) {
      redirect("/admin/payments?error=city");
    }
    await prisma.paymentAccount.update({
      where: { id },
      data: { active: false, isDefault: false },
    });
    await writeStaffAudit({
      staff,
      action: "payment_account.deactivate",
      entityType: "payment_account",
      entityId: id,
      summary: `Deactivated receiving account ${existing?.label || id}`,
      meta: { sellerId: existing?.sellerId || null, citySlug: existing?.citySlug || null },
    });
  }
  revalidatePath("/admin/payments");
  redirect("/admin/payments?saved=disabled");
}

export async function confirmShopPaymentAction(formData: FormData) {
  const staff = await requireAdmin("florist");
  const orderId = String(formData.get("orderId") || "");
  const intentId = String(formData.get("intentId") || "");
  if (!orderId) redirect("/admin/orders");
  if (!(await loadOrderForStaff(orderId, staff.cityScope))) {
    redirect("/admin/orders?denied=city");
  }

  let advancedTo: string | null = null;
  let paidAmount = 0;

  if (intentId) {
    const intent = await prisma.paymentIntent.findUnique({
      where: { id: intentId },
      select: { id: true, orderId: true, accountSnapshot: true },
    });
    if (!intent || intent.orderId !== orderId) {
      redirect("/admin/orders?denied=city");
    }
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: { sellerId: true },
    });
    let snapshotSellerId: string | null = null;
    if (intent.accountSnapshot) {
      try {
        const snap = JSON.parse(intent.accountSnapshot) as { sellerId?: string | null };
        snapshotSellerId = snap.sellerId || null;
      } catch {
        snapshotSellerId = null;
      }
    }
    if (order?.sellerId && snapshotSellerId && order.sellerId !== snapshotSellerId) {
      redirect(`/admin/orders/${orderId}?error=seller_mismatch`);
    }
    const result = await markIntentPaidAndAdvance({
      intentId,
      actor: staffActor(staff),
      note: "Manual bank confirmation",
    });
    advancedTo = result.advancedTo;
    paidAmount = result.intent.amount;
  } else {
    const order = await prisma.order.findUnique({ where: { id: orderId } });
    if (order && order.paymentStatus !== "paid") {
      const fromStatus = order.status;
      const shouldAdvance =
        fromStatus === "new" || fromStatus === "awaiting_payment";
      const ops = [
        prisma.order.update({
          where: { id: orderId },
          data: {
            paymentStatus: "paid",
            acknowledgedAt: order.acknowledgedAt || new Date(),
            ...(shouldAdvance ? { status: "confirmed" } : {}),
          },
        }),
        prisma.orderPayment.create({
          data: {
            orderId,
            kind: "full",
            method: order.paymentMethod || "other",
            amount: order.deliveryTotal,
            seenAt: new Date(),
            note: "Manual confirmation",
          },
        }),
        prisma.orderStatusHistory.create({
          data: {
            orderId,
            fromStatus: order.paymentStatus,
            toStatus: "paid",
            note: "Payment confirmed manually",
            actor: staffActor(staff),
          },
        }),
      ];
      if (shouldAdvance) {
        ops.push(
          prisma.orderStatusHistory.create({
            data: {
              orderId,
              fromStatus,
              toStatus: "confirmed",
              note: "Auto-advanced after payment confirmed — ready for production",
              actor: staffActor(staff),
            },
          }),
        );
      }
      await prisma.$transaction(ops);
      advancedTo = shouldAdvance ? "confirmed" : null;
      paidAmount = order.deliveryTotal;
    }
  }

  // Intent path may not set Waiting — ensure acknowledgedAt after confirm.
  await prisma.order.updateMany({
    where: { id: orderId, acknowledgedAt: null },
    data: { acknowledgedAt: new Date() },
  });

  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { branch: { include: { city: true } } },
    });
    if (order) {
      const citySlug = order.branch?.city.slug || null;
      const {
        notifyStudioPaymentConfirmed,
        notifyCustomerPaymentConfirmed,
      } = await import("@/lib/mail/order-notify");
      const { notifyStaffPaymentPush } = await import("@/lib/staff-push");
      const amount = paidAmount || order.deliveryTotal;

      await notifyStudioPaymentConfirmed({
        orderId: order.id,
        reference: order.saleCode || order.reference,
        customerName: order.customerName,
        phone: order.phone,
        amount,
        citySlug,
        fulfillment: order.fulfillment,
        advancedTo,
        locale: order.locale,
        paymentStatus: "paid",
        remain: 0,
        total: order.deliveryTotal,
        totalReceived: order.deliveryTotal,
        event: "paid",
        paymentId: intentId || `paid:${order.id}`,
        productionDate: order.productionDate,
        deliveryDate: order.deliveryDate,
        deliveryTime: order.deliveryTime,
      }).catch((error) =>
        console.error("[payments] studio paid mail", error),
      );

      await notifyCustomerPaymentConfirmed({
        orderId: order.id,
        reference: order.saleCode || order.reference,
        locale: order.locale,
        customerName: order.customerName,
        email: order.email,
        citySlug,
        paymentId: intentId || `paid:${order.id}`,
      }).catch((error) =>
        console.error("[payments] customer paid mail", error),
      );

      // Staff push stays separate from email.
      await notifyStaffPaymentPush({
        orderId: order.id,
        reference: order.reference,
        saleCode: order.saleCode,
        customerName: order.customerName,
        citySlug,
        paymentStatus: "paid",
        amount,
        total: order.deliveryTotal,
        remain: 0,
      }).catch((error) =>
        console.error("[payments] staff payment push", error),
      );
    }
  } catch (error) {
    console.error("[payments] confirm notify", error);
  }

  await writeStaffAudit({
    staff,
    action: "order.payment",
    entityType: "order",
    entityId: orderId,
    summary: "Confirmed shop payment",
    meta: { intentId: intentId || null, advancedTo, paidAmount },
  });

  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${orderId}`);
  redirect(`/admin/orders/${orderId}?saved=1`);
}

export async function acknowledgeOrderAction(formData: FormData) {
  const staff = await requireAdmin("florist");
  const orderId = String(formData.get("orderId") || "");
  if (!orderId) redirect("/admin/orders");
  if (!(await loadOrderForStaff(orderId, staff.cityScope))) {
    redirect("/admin/orders?denied=city");
  }
  await prisma.order.update({
    where: { id: orderId },
    data: { acknowledgedAt: new Date() },
  });
  await prisma.orderStatusHistory.create({
    data: {
      orderId,
      toStatus: "acknowledged",
      note: "Staff acknowledged paid order",
      actor: staffActor(staff),
    },
  });
  await writeStaffAudit({
    staff,
    action: "order.acknowledge",
    entityType: "order",
    entityId: orderId,
    summary: "Acknowledged paid order",
  });
  revalidatePath("/admin");
  revalidatePath(`/admin/orders/${orderId}`);
  redirect(`/admin/orders/${orderId}?saved=1`);
}

export async function sendOrderBillEmailAction(formData: FormData) {
  const staff = await requireAdmin("florist");
  const orderId = String(formData.get("orderId") || "");
  if (!orderId) redirect("/admin/orders");
  const { loadOrderBillForStaff } = await import(
    "@/lib/payments/order-bill-access"
  );
  const bill = await loadOrderBillForStaff(orderId, staff.cityScope);
  if (!bill) redirect("/admin/orders");
  if (!bill.email) {
    redirect(`/admin/orders/${orderId}/bill?error=email`);
  }

  const { renderOrderBillPdf } = await import("@/lib/payments/order-bill-pdf");
  const { billCopy } = await import("@/lib/payments/order-bill-copy");
  const { billPdfFilename } = await import("@/lib/payments/order-bill");
  const { sendMail } = await import("@/lib/mail/send");
  const { renderMailLayout, mailHeading, mailParagraph } = await import(
    "@/lib/mail/layout"
  );
  const copy = billCopy[bill.locale];
  const pdf = await renderOrderBillPdf(bill);
  const html = renderMailLayout({
    locale: bill.locale,
    citySlug: bill.citySlug,
    toEmail: bill.email,
    category: "CUSTOMER_TRANSACTIONAL",
    preheader: copy.emailSubject(bill.code),
    bodyHtml: [
      mailHeading(copy.title),
      mailParagraph(copy.emailIntro(bill.customerName, bill.code)),
    ].join(""),
  });
  const sent = await sendMail({
    to: bill.email,
    from: "orders",
    replyTo: (await import("@/lib/mail/config")).MAILBOX.ordersReplyTo,
    subject: copy.emailSubject(bill.code),
    html,
    citySlug: bill.citySlug,
    transactional: true,
    category: "CUSTOMER_TRANSACTIONAL",
    disableTeamBcc: true,
    relatedType: "order",
    relatedId: orderId,
    attachments: [
      {
        filename: billPdfFilename(bill),
        content: Buffer.from(pdf),
        contentType: "application/pdf",
      },
    ],
  });
  if (!sent.ok) {
    redirect(`/admin/orders/${orderId}/bill?error=email`);
  }
  redirect(`/admin/orders/${orderId}/bill?sent=1`);
}

function adminOrdersReturnTo(formData: FormData, fallback: string) {
  const returnTo = String(formData.get("returnTo") || "").trim();
  if (returnTo.startsWith("/admin/orders")) return returnTo;
  return fallback;
}

function withQueryFlag(path: string, flag: string) {
  return path.includes("?") ? `${path}&${flag}` : `${path}?${flag}`;
}

export async function updateShopOrderStatusAction(formData: FormData) {
  const staff = await requireAdmin("florist");
  const orderId = String(formData.get("orderId") || "");
  const status = String(formData.get("status") || "new");
  if (!orderId) redirect("/admin/orders");
  const returnTo = adminOrdersReturnTo(formData, `/admin/orders/${orderId}`);

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      branch: { include: { city: true } },
    },
  });
  if (!order || !orderMatchesCityScope(staff.cityScope, order)) {
    redirect("/admin/orders?denied=city");
  }

  await prisma.$transaction([
    prisma.order.update({
      where: { id: orderId },
      data: { status, version: { increment: 1 } },
    }),
    prisma.orderStatusHistory.create({
      data: {
        orderId,
        fromStatus: order.status,
        toStatus: status,
        actor: staffActor(staff),
      },
    }),
  ]);

  await writeStaffAudit({
    staff,
    action: "order.status",
    entityType: "order",
    entityId: orderId,
    summary: `Status ${order.status} → ${status}`,
    meta: { from: order.status, to: status, source: order.source },
  });

  try {
    // Customers: Ready (pickup/ship) + cancelled only.
    const mailStatus =
      status === "ready_for_pickup" || status === "ready"
        ? order.fulfillment === "pickup"
          ? "ready_pickup"
          : null
        : status === "delivered" || status === "completed"
          ? "delivered"
          : status === "cancelled"
            ? "cancelled"
            : null;
    const { notifyOrderStatusEmail, notifyStudioPaymentConfirmed } =
      await import("@/lib/mail/order-notify");
    if (mailStatus) {
      await notifyOrderStatusEmail({
        orderId: order.id,
        reference: order.saleCode || order.reference,
        locale: order.locale,
        status: mailStatus,
        customerName: order.customerName,
        email: order.email,
        citySlug: order.branch?.city.slug || null,
        fulfillment: order.fulfillment,
      });
    }
    if (status === "cancelled") {
      await notifyStudioPaymentConfirmed({
        orderId: order.id,
        reference: order.saleCode || order.reference,
        customerName: order.customerName,
        phone: order.phone,
        amount: 0,
        citySlug: order.branch?.city.slug || null,
        fulfillment: order.fulfillment,
        paymentStatus: order.paymentStatus,
        remain: 0,
        total: order.deliveryTotal,
        event: "cancelled",
        paymentId: `cancelled:${order.id}`,
        productionDate: order.productionDate,
        deliveryDate: order.deliveryDate,
        deliveryTime: order.deliveryTime,
      });
    }
  } catch (error) {
    console.error("[orders] status email", error);
  }

  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${orderId}`);
  redirect(withQueryFlag(returnTo, "saved=1"));
}

export async function setDeliveryQuoteAction(formData: FormData) {
  const staff = await requireAdmin("florist");
  const orderId = String(formData.get("orderId") || "");
  const fee = Math.max(
    0,
    Math.round(Number(formData.get("deliveryFee") || 0) || 0),
  );
  if (!orderId) redirect("/admin/orders");

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      paymentIntents: true,
      branch: { include: { city: true } },
    },
  });
  if (!order || !orderMatchesCityScope(staff.cityScope, order)) {
    redirect("/admin/orders?denied=city");
  }

  const payableTotal = order.subtotal + fee;
  const method = order.paymentMethod || "vietqr";
  const citySlug = order.branch?.city.slug || null;

  if (method !== "whatsapp") {
    const { isMethodSelectable } = await import("@/lib/payments/catalog");
    const payable = await isMethodSelectable(method, citySlug);
    if (!payable) {
      redirect(`/admin/orders/${orderId}?error=payment_unavailable`);
    }
  }

  await prisma.$transaction([
    prisma.order.update({
      where: { id: orderId },
      data: {
        deliveryFee: fee,
        deliveryTotal: payableTotal,
        status: "awaiting_payment",
        paymentStatus: method === "whatsapp" ? "unpaid" : "pending",
        version: { increment: 1 },
      },
    }),
    prisma.orderStatusHistory.create({
      data: {
        orderId,
        fromStatus: order.status,
        toStatus: "awaiting_payment",
        note: `Delivery quote set: ${fee} VND`,
        actor: staffActor(staff),
      },
    }),
  ]);

  if (method !== "whatsapp") {
    try {
      const { createPaymentIntentForOrder } = await import(
        "@/lib/payments/intents"
      );
      await createPaymentIntentForOrder({
        orderId: order.id,
        orderReference: order.reference,
        amount: payableTotal,
        method,
        branchId: order.branchId,
        citySlug,
        locale: order.locale,
        siteUrl:
          process.env.NEXT_PUBLIC_SITE_URL || process.env.MAIL_PUBLIC_SITE_URL,
      });
    } catch (error) {
      console.error("[orders] quote payment intent", error);
    }
  }

  try {
    if (order.email) {
      const { enqueueNotification } = await import("@/lib/payments/outbox");
      const locale = order.locale === "en" ? "en" : "vi";
      const subject =
        locale === "vi"
          ? `Cập nhật phí giao — ${order.reference}`
          : `Delivery fee update — ${order.reference}`;
      const payLink = order.trackingToken
        ? `${(process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "")}/${locale}/order/pay/${order.trackingToken}`
        : "";
      const html = `<p>Hello ${order.customerName},</p>
<p>Your delivery fee is confirmed: <strong>${fee.toLocaleString("vi-VN")} ₫</strong>.</p>
<p>New total: <strong>${payableTotal.toLocaleString("vi-VN")} ₫</strong>.</p>
${payLink ? `<p><a href="${payLink}">Pay now</a></p>` : ""}
<p>Sisters Flowers</p>`;
      await enqueueNotification({
        dedupeKey: `order:${order.id}:delivery_quote:${fee}`,
        template: "delivery_quote",
        recipient: order.email,
        payload: { subject, html, from: "orders" },
      });
      const { processNotificationOutbox } = await import(
        "@/lib/payments/outbox-process"
      );
      await processNotificationOutbox(5);
    }
  } catch (error) {
    console.error("[orders] quote notify", error);
  }

  revalidatePath(`/admin/orders/${orderId}`);
  redirect(`/admin/orders/${orderId}?saved=1`);
}

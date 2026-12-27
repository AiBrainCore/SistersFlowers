import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";

const testUrl = process.env.INVOICE_TEST_DATABASE_URL || process.env.INDEXNOW_TEST_DATABASE_URL;
if (testUrl) {
  process.env.DATABASE_URL = testUrl;
  process.env.DIRECT_URL = testUrl;
}

describe("payment QR and financial history protection", { skip: !testUrl }, () => {
  let db: typeof import("@/lib/db").prisma;
  let sync: typeof import("./studio-intents");
  let intents: typeof import("./intents");
  const prefix = `qrtest-${randomUUID().slice(0, 8)}`;
  const fixtures: Array<{ cityId: string; city: string; sellerId: string; branchId: string; snapshot: string }> = [];
  const orders: string[] = [];

  before(async () => {
    db = (await import("@/lib/db")).prisma;
    sync = await import("./studio-intents");
    intents = await import("./intents");
    const { snapshotSeller } = await import("@/lib/sellers");
    for (const n of [1, 2]) {
      const citySlug = `${prefix}-${n}`;
      const city = await db.city.create({ data: { slug: citySlug, nameEn: citySlug, nameVi: citySlug } });
      const seller = await db.seller.create({
        data: {
          slug: citySlug,
          entityKind: n === 1 ? "company" : "household",
          legalNameVi: `Test seller ${n}`,
          taxCode: `000000000${n}`,
          addressVi: "Test address",
          verifiedAt: new Date(),
        },
      });
      const branch = await db.branch.create({
        data: {
          cityId: city.id,
          sellerId: seller.id,
          slug: citySlug,
          nameEn: citySlug,
          nameVi: citySlug,
          isPrimary: true,
        },
      });
      await db.paymentAccount.create({
        data: {
          label: "Test account",
          bankCode: "970416",
          bankName: "Test bank",
          accountNumber: `TEST${n}`,
          accountName: "TEST",
          sellerId: seller.id,
          branchId: branch.id,
          citySlug,
          active: true,
          verifiedAt: new Date(),
        },
      });
      fixtures.push({
        cityId: city.id,
        city: citySlug,
        sellerId: seller.id,
        branchId: branch.id,
        snapshot: JSON.stringify(snapshotSeller(seller, { id: branch.id, citySlug })),
      });
    }
  });

  after(async () => {
    if (!db) return;
    await db.$transaction(async (tx) => {
      const triggers = [
        ["Invoice", "Invoice_immutable"],
        ["Order", "Order_prevent_financial_delete"],
        ["OrderPayment", "OrderPayment_prevent_delete"],
        ["OrderFinanceEvent", "OrderFinanceEvent_prevent_delete"],
      ];
      for (const [t, tr] of triggers) await tx.$executeRawUnsafe(`ALTER TABLE "${t}" DISABLE TRIGGER "${tr}"`);
      await tx.invoiceAttempt.deleteMany({ where: { invoice: { orderId: { in: orders } } } });
      await tx.invoice.deleteMany({ where: { orderId: { in: orders } } });
      await tx.orderPayment.deleteMany({ where: { orderId: { in: orders } } });
      await tx.orderFinanceEvent.deleteMany({ where: { orderId: { in: orders } } });
      await tx.order.deleteMany({ where: { id: { in: orders } } });
      for (const [t, tr] of triggers) await tx.$executeRawUnsafe(`ALTER TABLE "${t}" ENABLE TRIGGER "${tr}"`);
      await tx.staffAuditLog.deleteMany({ where: { entityId: { in: orders } } });
      for (const f of fixtures) {
        await tx.paymentAccount.deleteMany({ where: { sellerId: f.sellerId } });
        await tx.branch.delete({ where: { id: f.branchId } });
        await tx.seller.delete({ where: { id: f.sellerId } });
        await tx.city.delete({ where: { id: f.cityId } });
      }
    });
    await db.$disconnect();
  });

  async function make(data: { deposit?: number; seller?: number; source?: string } = {}) {
    const f = fixtures[data.seller || 0];
    const order = await db.order.create({
      data: {
        reference: `${prefix}-${randomUUID().slice(0, 8)}`,
        source: data.source || "studio",
        locale: "en",
        customerName: "Test",
        phone: "000",
        zone: f.city,
        address: "Test",
        subtotal: 1000000,
        deliveryTotal: 1000000,
        depositRequired: data.deposit ?? 200000,
        sellerId: f.sellerId,
        sellerSnapshot: f.snapshot,
        branchId: f.branchId,
        items: { create: { slug: "test", name: "Test", price: 1000000, qty: 1, image: "" } },
      },
    });
    orders.push(order.id);
    return order;
  }

  async function visible(id: string) {
    const order = await db.order.findUniqueOrThrow({
      where: { id },
      include: { paymentIntents: { orderBy: { createdAt: "desc" } } },
    });
    return sync.visiblePaymentIntents(order, order.paymentIntents);
  }

  it("does not create a QR for a nonexistent order and creates both QR codes for a deposit order", async () => {
    await assert.rejects(
      intents.createPaymentIntentForOrder({
        orderId: `${prefix}-missing`,
        orderReference: "missing",
        amount: 1000,
        method: "vietqr",
      }),
    );
    const order = await make();
    const results = await Promise.all([
      sync.syncStudioPaymentIntents(order.id),
      sync.syncStudioPaymentIntents(order.id),
      sync.syncStudioPaymentIntents(order.id),
    ]);
    assert.ok(results.every((r) => r.ok));
    const rows = await visible(order.id);
    assert.deepEqual(
      rows.map((r) => [r.purpose, r.amount]).sort(),
      [["balance", 800000], ["deposit", 200000]],
    );
    assert.ok(rows.every((r) => r.sellerId === fixtures[0].sellerId));
  });

  it("creates one full QR without a deposit and keeps sellers separate", async () => {
    const order = await make({ deposit: 0, seller: 1 });
    assert.equal((await sync.syncStudioPaymentIntents(order.id)).ok, true);
    const rows = await visible(order.id);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].purpose, "full");
    assert.equal(rows[0].amount, 1000000);
    assert.equal(rows[0].sellerId, fixtures[1].sellerId);
  });

  it("closes deposit and final QR codes in the same transaction as payment", async () => {
    const order = await make();
    await sync.syncStudioPaymentIntents(order.id);
    const deposit = (await visible(order.id)).find((r) => r.purpose === "deposit")!;
    await db.$transaction([
      db.order.update({ where: { id: order.id }, data: { paymentStatus: "deposit", depositAmount: 200000 } }),
      db.paymentIntent.update({ where: { id: deposit.id }, data: { status: "paid" } }),
    ]);
    assert.deepEqual((await visible(order.id)).map((r) => [r.purpose, r.amount]), [["balance", 800000]]);

    await Promise.all([
      db.order.update({ where: { id: order.id }, data: { paymentStatus: "paid", depositAmount: 1000000 } }),
      sync.syncStudioPaymentIntents(order.id),
      sync.syncStudioPaymentIntents(order.id),
    ]);
    assert.equal(await db.paymentIntent.count({ where: { orderId: order.id, status: "pending" } }), 0);
    await db.order.update({ where: { id: order.id }, data: { status: "delivered" } });
    await sync.syncStudioPaymentIntents(order.id);
    assert.equal((await visible(order.id)).length, 0);

    await assert.rejects(
      db.paymentIntent.create({
        data: {
          orderId: order.id,
          provider: "vietqr",
          method: "vietqr",
          purpose: "balance",
          amount: 800000,
          reference: "STALE",
          idempotencyKey: randomUUID(),
          qrImageUrl: "https://example.test/qr",
        },
      }),
    );
    assert.equal((await db.paymentIntent.findUniqueOrThrow({ where: { id: deposit.id } })).status, "paid");
  });

  it("removes cash balance QR codes and replaces expired QR codes", async () => {
    const order = await make();
    await sync.syncStudioPaymentIntents(order.id);
    await db.order.update({ where: { id: order.id }, data: { balanceMethod: "cash" } });
    assert.deepEqual((await visible(order.id)).map((r) => r.purpose), ["deposit"]);

    const deposit = (await visible(order.id))[0];
    await db.paymentIntent.update({
      where: { id: deposit.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    assert.equal((await visible(order.id)).length, 0);
    await sync.syncStudioPaymentIntents(order.id);
    const renewed = await visible(order.id);
    assert.equal(renewed.length, 1);
    assert.notEqual(renewed[0].id, deposit.id);

    await db.order.update({ where: { id: order.id }, data: { status: "cancelled" } });
    assert.equal(await db.paymentIntent.count({ where: { orderId: order.id, status: "pending" } }), 0);
  });

  it("prevents deleting orders with financial history and allows deleting an empty order", async () => {
    const empty = await make();
    await sync.syncStudioPaymentIntents(empty.id);
    await db.order.delete({ where: { id: empty.id } });

    const paid = await make();
    await db.orderPayment.create({
      data: { orderId: paid.id, kind: "deposit", amount: 200000, method: "cash" },
    });
    await assert.rejects(db.order.delete({ where: { id: paid.id } }));
    await assert.rejects(db.orderPayment.deleteMany({ where: { orderId: paid.id } }));

    const delivered = await make();
    await db.order.update({ where: { id: delivered.id }, data: { status: "delivered" } });
    await db.order.update({ where: { id: delivered.id }, data: { status: "cancelled" } });
    await assert.rejects(db.order.delete({ where: { id: delivered.id } }));
    assert.ok(await db.orderFinanceEvent.count({ where: { orderId: delivered.id } }) > 0);
  });

  it("records an external invoice amount mismatch for review", async () => {
    const engine = await import("@/lib/invoices/engine");
    const order = await make();
    await db.order.update({ where: { id: order.id }, data: { status: "delivered" } });
    const base = {
      orderId: order.id,
      actor: { id: "owner", role: "owner" },
      invoiceNumber: "000123",
      invoiceSeries: "TEST",
      issuedAt: new Date(),
      confirmedSellerId: order.sellerId!,
    };
    await assert.rejects(
      engine.registerExternalInvoice({ ...base, documentTotal: 1000000, confirmedSellerId: fixtures[1].sellerId }),
      /seller_mismatch/,
    );
    const mismatch = await engine.registerExternalInvoice({ ...base, documentTotal: 900000 });
    assert.equal(mismatch.id, null);
    assert.equal(await db.invoice.count({ where: { orderId: order.id } }), 0);
    assert.equal(
      await db.orderFinanceEvent.count({ where: { orderId: order.id, type: "invoice_mismatch" } }),
      1,
    );

    await assert.rejects(
      engine.registerExternalInvoice({
        ...base,
        documentTotal: 1000000,
        xmlData: "<HDon><NBan><MST>999</MST></NBan><TToan><TgTTTBSo>1000000</TgTTTBSo></TToan></HDon>",
      }),
      /document_xml_mismatch/,
    );

    const saved = await engine.registerExternalInvoice({
      ...base,
      documentTotal: 900000,
      acceptMismatchForReview: true,
    });
    assert.ok(saved.id);
    const invoice = await db.invoice.findUniqueOrThrow({ where: { id: saved.id! } });
    assert.equal(invoice.total, 900000);
    assert.equal(invoice.needsReview, true);
    assert.equal(invoice.provider, "external");
    assert.equal((await db.order.findUniqueOrThrow({ where: { id: order.id } })).deliveryTotal, 1000000);

    const other = await make();
    await db.order.update({ where: { id: other.id }, data: { status: "delivered" } });
    await assert.rejects(
      engine.registerExternalInvoice({
        ...base,
        orderId: other.id,
        invoiceNumber: "123",
        documentTotal: 1000000,
      }),
      /duplicate_invoice_number/,
    );
  });

  it("keeps ongoing pre-migration orders in financial control", async () => {
    const { isHistoricalInvoiceOrder } = await import("@/lib/invoices/evaluation");
    assert.equal(isHistoricalInvoiceOrder({ financeTracked: false, status: "delivered" }, []), true);
    assert.equal(isHistoricalInvoiceOrder({ financeTracked: false, status: "ready" }, []), false);
    assert.equal(
      isHistoricalInvoiceOrder({ financeTracked: false, status: "delivered" }, [{ type: "handed_over" }]),
      false,
    );
    assert.equal(isHistoricalInvoiceOrder({ financeTracked: true, status: "new" }, []), false);
  });

  it("offers customers only billing details they entered while signed in", async () => {
    const { savedBillingForCustomer } = await import("@/lib/invoices/saved-billing");
    const customer = await db.customer.create({ data: { name: "Test customer" } });
    try {
      const own = await make({ source: "shop" });
      const linked = await make({ source: "shop" });
      const details = {
        type: "business",
        name: "Own company",
        taxId: "0123456789",
        address: "Test",
        country: "VN",
        email: "",
        contactName: "",
        payerName: "",
        sendEmail: false,
        revision: 0,
      };
      await db.order.update({
        where: { id: own.id },
        data: { customerId: customer.id, billingDetails: { ...details, enteredByCustomerId: customer.id } },
      });
      await db.order.update({
        where: { id: linked.id },
        data: { customerId: customer.id, billingDetails: { ...details, name: "Other company" } },
      });
      const saved = await savedBillingForCustomer(customer.id);
      assert.deepEqual(saved.map((s) => s.billing.name), ["Own company"]);
    } finally {
      await db.customer.delete({ where: { id: customer.id } });
    }
  });
});

import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";

const testUrl = process.env.INVOICE_TEST_DATABASE_URL || process.env.INDEXNOW_TEST_DATABASE_URL;
if (testUrl) {
  process.env.DATABASE_URL = testUrl;
  process.env.DIRECT_URL = testUrl;
}

describe("finance and e-invoice phase 1", { skip: !testUrl }, () => {
  let db: typeof import("@/lib/db").prisma;
  let engine: typeof import("./engine");
  let evaluation: typeof import("./evaluation");
  let billing: typeof import("./billing");
  let Mock: typeof import("./mock-provider").MockInvoiceProvider;
  let sellers: typeof import("@/lib/sellers");
  let access: typeof import("./access");
  let registry: typeof import("./registry");
  let accounting: typeof import("./accounting");
  const prefix = `invtest-${randomUUID().slice(0, 8)}`;
  const orderIds: string[] = [];
  const ruleIds: string[] = [];
  let dn: { id: string; snapshot: string; branchId: string };
  let dl: { id: string; snapshot: string; branchId: string };
  const owner = { id: "test-owner", role: "owner" as const, cityScope: "both" as const, name: "Test owner" };

  const business = {
    type: "business",
    name: "Test Company",
    taxId: "0123456789",
    address: "1 Registered Street",
    country: "VN",
    email: "accounts@example.test",
    sendEmail: true,
  };

  before(async () => {
    db = (await import("@/lib/db")).prisma;
    engine = await import("./engine");
    evaluation = await import("./evaluation");
    billing = await import("./billing");
    Mock = (await import("./mock-provider")).MockInvoiceProvider;
    sellers = await import("@/lib/sellers");
    access = await import("./access");
    registry = await import("./registry");
    accounting = await import("./accounting");

    for (const [city, setter] of [
      ["danang", (v: typeof dn) => { dn = v; }],
      ["dalat", (v: typeof dl) => { dl = v; }],
    ] as const) {
      let branch = await db.branch.findFirst({
        where: { city: { slug: city }, sellerId: { not: null } },
        include: { seller: true, city: true },
      });
      if (!branch) {
        const c = await db.city.upsert({
          where: { slug: city },
          update: {},
          create: { slug: city, nameEn: city, nameVi: city } as never,
        });
        const seller = await db.seller.create({
          data: {
            slug: `${prefix}-${city}`,
            entityKind: city === "danang" ? "company" : "household",
            legalNameVi: `Test seller ${city}`,
            taxCode: city === "danang" ? "0000000001" : "0000000002",
            addressVi: "Test seller address",
            active: true,
            verifiedAt: new Date(),
          },
        });
        branch = await db.branch.create({
          data: { cityId: c.id, sellerId: seller.id, slug: `${prefix}-${city}`, nameEn: city, nameVi: city },
          include: { seller: true, city: true },
        });
      }
      assert.ok(branch.seller);
      setter({
        id: branch.seller.id,
        branchId: branch.id,
        snapshot: JSON.stringify(sellers.snapshotSeller(branch.seller, { id: branch.id, citySlug: city })),
      });
    }
  });

  after(async () => {
    if (!db) return;
    // Test-only cleanup: production code cannot delete invoice records.
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('ALTER TABLE "Invoice" DISABLE TRIGGER "Invoice_immutable"');
      await tx.invoiceAttempt.deleteMany({ where: { invoice: { orderId: { in: orderIds } } } });
      await tx.invoice.deleteMany({ where: { orderId: { in: orderIds }, kind: { not: "original" } } });
      await tx.invoice.deleteMany({ where: { orderId: { in: orderIds } } });
      await tx.$executeRawUnsafe('ALTER TABLE "Invoice" ENABLE TRIGGER "Invoice_immutable"');
      await tx.$executeRawUnsafe('ALTER TABLE "Order" DISABLE TRIGGER "Order_prevent_financial_delete"');
      await tx.$executeRawUnsafe('ALTER TABLE "OrderPayment" DISABLE TRIGGER "OrderPayment_prevent_delete"');
      await tx.$executeRawUnsafe('ALTER TABLE "OrderFinanceEvent" DISABLE TRIGGER "OrderFinanceEvent_prevent_delete"');
      await tx.orderPayment.deleteMany({ where: { orderId: { in: orderIds } } });
      await tx.orderFinanceEvent.deleteMany({ where: { orderId: { in: orderIds } } });
      await tx.order.deleteMany({ where: { id: { in: orderIds } } });
      await tx.$executeRawUnsafe('ALTER TABLE "Order" ENABLE TRIGGER "Order_prevent_financial_delete"');
      await tx.$executeRawUnsafe('ALTER TABLE "OrderPayment" ENABLE TRIGGER "OrderPayment_prevent_delete"');
      await tx.$executeRawUnsafe('ALTER TABLE "OrderFinanceEvent" ENABLE TRIGGER "OrderFinanceEvent_prevent_delete"');
      await tx.sellerTaxRule.deleteMany({ where: { id: { in: ruleIds } } });
      await tx.staffAuditLog.deleteMany({ where: { entityId: { in: orderIds } } });
    });
    await db.$disconnect();
  });

  async function makeOrder(options: {
    source?: string;
    city?: "danang" | "dalat";
    billing?: unknown;
    delivered?: boolean;
    fulfillment?: string;
    historical?: boolean;
    noSeller?: boolean;
    paymentStatus?: string;
    payments?: Array<{ kind: string; amount: number; method?: string }>;
  } = {}) {
    const seller = options.city === "dalat" ? dl : dn;
    const parsed = billing.parseBilling(options.billing);
    assert.equal(parsed.ok, true);
    if (!parsed.ok) throw new Error("invalid billing");
    const order = await db.order.create({
      data: {
        reference: `${prefix}-${randomUUID().slice(0, 8)}`,
        source: options.source || "shop",
        locale: "en",
        customerName: "Test contact",
        phone: "0000000000",
        zone: options.city || "danang",
        address: "Test hotel delivery address",
        recipientName: "Test recipient",
        fulfillment: options.fulfillment || "delivery",
        subtotal: 900000,
        deliveryFee: 100000,
        deliveryTotal: 1000000,
        sellerId: options.noSeller ? null : seller.id,
        sellerSnapshot: options.noSeller ? null : seller.snapshot,
        branchId: seller.branchId,
        billingDetails: engine.json(parsed.value),
        financeTracked: !options.historical,
        paymentStatus: options.paymentStatus || "unpaid",
        items: { create: { slug: "test-bouquet", name: "Test bouquet", nameVi: "Bó hoa thử nghiệm", price: 450000, qty: 2, image: "" } },
        payments: {
          create: (options.payments || []).map((p) => ({
            kind: p.kind,
            amount: p.amount,
            method: p.method || "cash",
            sellerId: seller.id,
          })),
        },
      },
    });
    orderIds.push(order.id);
    if (options.delivered) await setStatus(order.id, "delivered");
    return order;
  }

  async function setStatus(id: string, status: string) {
    await db.order.update({ where: { id }, data: { status } });
  }

  async function state(id: string) {
    const order = await db.order.findUniqueOrThrow({ where: { id }, include: engine.invoiceOrderInclude });
    return evaluation.evaluateInvoice({
      order,
      events: order.financeEvents,
      history: order.statusHistory,
      invoices: order.invoices,
    });
  }

  async function row(id: string, staff: import("./access").FinanceStaff = owner) {
    const order = await db.order.findUniqueOrThrow({ where: { id } });
    const result = await registry.loadInvoiceRegistry(staff, registry.parseRegistryFilters({
      q: order.reference,
      historical: "1",
    }));
    return result.rows[0];
  }

  it("stores retail, individual, business and foreign billing separately from delivery", async () => {
    const retail = await makeOrder();
    assert.equal(billing.readBilling(retail.billingDetails).type, "retail");

    const individual = await makeOrder({ billing: { type: "individual", name: "Test Person" } });
    assert.equal(billing.readBilling(individual.billingDetails).name, "Test Person");

    const company = await makeOrder({ billing: business });
    const saved = billing.readBilling(company.billingDetails);
    assert.equal(saved.taxId, "0123456789");
    assert.equal(saved.address, "1 Registered Street");
    assert.notEqual(saved.address, company.address);

    const foreign = billing.parseBilling({ ...business, country: "LT", taxId: "LT123456789" });
    assert.equal(foreign.ok, true);
    assert.equal(billing.parseBilling({ ...business, taxId: "LT123456789" }).ok, false);
    assert.equal(billing.parseBilling({ ...business, taxId: 1234567890 }).ok, false);
    assert.equal(billing.parseBilling({ type: "retail", sendEmail: true }).ok, false);
  });

  it("does not issue on creation or payment and evaluates delivery independently of payment", async () => {
    const cash = await makeOrder({ source: "studio", paymentStatus: "paid", payments: [{ kind: "full", amount: 1000000 }] });
    assert.equal((await state(cash.id)).status, "not_issued");
    assert.equal(await db.invoice.count({ where: { orderId: cash.id } }), 0);

    const deposit = await makeOrder({
      source: "studio",
      billing: business,
      paymentStatus: "deposit",
      payments: [
        { kind: "deposit", amount: 200000 },
        { kind: "balance", amount: 800000, method: "vietqr" },
      ],
    });
    await setStatus(deposit.id, "delivered");
    const r = await row(deposit.id);
    assert.equal(r.payments.advances, 200000);
    assert.equal(r.payments.finalPayments, 800000);
    assert.equal(r.payments.outstanding, 0);
    const events = accounting.accountingEvents([r]);
    assert.equal(events.filter((e) => e.type === "sale").length, 1);
    assert.equal(events.filter((e) => e.type === "sale")[0].amount, 1000000);

    const deferred = await makeOrder({
      source: "studio",
      billing: business,
      paymentStatus: "cod",
      payments: [{ kind: "cod", amount: 1000000 }],
      delivered: true,
    });
    assert.equal((await state(deferred.id)).status, "ready_to_issue");
    assert.equal((await row(deferred.id)).payments.received, 0);

    const pickup = await makeOrder({ fulfillment: "pickup" });
    await setStatus(pickup.id, "completed");
    assert.equal((await state(pickup.id)).handover.kind, "pickup");
    assert.equal((await state(pickup.id)).status, "ready_to_issue");
  });

  it("blocks refused deliveries and cancelled orders, then allows redelivery", async () => {
    const order = await makeOrder();
    await engine.recordFinanceEvent({ orderId: order.id, type: "arrived", actor: owner });
    assert.equal((await state(order.id)).canIssue, false);
    await engine.recordFinanceEvent({ orderId: order.id, type: "refused", actor: owner, note: "Wrong flowers" });
    assert.ok((await state(order.id)).blockers.includes("delivery_refused"));
    await assert.rejects(engine.issueInvoice({ orderId: order.id, provider: new Mock() }), /delivery_refused/);
    await engine.recordFinanceEvent({ orderId: order.id, type: "redelivery", actor: owner });
    assert.equal((await state(order.id)).canIssue, false);
    await setStatus(order.id, "delivered");
    assert.equal((await state(order.id)).canIssue, true);

    const corrected = new Date(Date.now() - 1000);
    await engine.recordFinanceEvent({
      orderId: order.id,
      type: "handover_corrected",
      actor: owner,
      occurredAt: corrected,
      note: "Actual handover time",
    });
    assert.equal((await state(order.id)).handover.handedOverAt?.getTime(), corrected.getTime());

    const cancelled = await makeOrder();
    await setStatus(cancelled.id, "cancelled");
    assert.equal((await state(cancelled.id)).canIssue, false);
  });

  it("issues once under concurrent requests and locks official billing details", async () => {
    const order = await makeOrder({ delivered: true, billing: { type: "retail", sendEmail: false } });
    await engine.updateBilling({ orderId: order.id, billing: business, actor: owner, expectedRevision: 0 });
    await assert.rejects(
      engine.updateBilling({ orderId: order.id, billing: business, actor: owner, expectedRevision: 0 }),
      /billing_conflict/,
    );
    const provider = new Mock();
    const results = await Promise.all([
      engine.issueInvoice({ orderId: order.id, provider }),
      engine.issueInvoice({ orderId: order.id, provider }),
    ]);
    assert.equal(results[0].id, results[1].id);
    assert.equal(provider.calls, 1);
    const invoice = await db.invoice.findUniqueOrThrow({ where: { id: results[0].id } });
    assert.equal(invoice.status, "issued");
    assert.equal(invoice.mode, "test");
    assert.equal(invoice.taxAuthorityCode, null);
    const sent = [...provider.records.values()][0].invoice;
    assert.equal(sent.buyer.name, "TEST BUYER");
    assert.equal(billing.readBilling(invoice.buyerSnapshot).name, "Test Company");

    // Test documents never make the official status appear issued.
    assert.equal((await state(order.id)).status, "ready_to_issue");

    const external = await engine.registerExternalInvoice({
      orderId: order.id,
      actor: owner,
      invoiceNumber: `${prefix}-1`,
      invoiceSeries: "TEST-EXTERNAL",
      documentTotal: 1000000,
      issuedAt: new Date(),
    });
    await assert.rejects(
      engine.updateBilling({ orderId: order.id, billing: { type: "retail" }, actor: owner }),
      /billing_locked/,
    );
    await assert.rejects(db.order.update({ where: { id: order.id }, data: { billingDetails: engine.json(billing.emptyBilling()) } }));
    await assert.rejects(db.invoice.update({ where: { id: external.id! }, data: { total: 1 } }));
    await assert.rejects(db.invoice.delete({ where: { id: external.id! } }));
    await assert.rejects(db.order.delete({ where: { id: order.id } }));
  });

  it("reconciles timeouts and lost responses without issuing duplicates", async () => {
    const lost = await makeOrder({ delivered: true });
    const p1 = new Mock(["lost_response"]);
    const first = await engine.issueInvoice({ orderId: lost.id, provider: p1, timeoutMs: 20 });
    assert.equal(first.status, "processing");
    assert.equal(first.lastError, "provider_timeout");
    const recovered = await engine.reconcileInvoice({ invoiceId: first.id, provider: p1, retry: true, timeoutMs: 20 });
    assert.equal(recovered.status, "issued");
    assert.equal(p1.calls, 1);

    const timeout = await makeOrder({ delivered: true });
    const p2 = new Mock(["timeout", "success"]);
    const second = await engine.issueInvoice({ orderId: timeout.id, provider: p2, timeoutMs: 20 });
    assert.equal(second.status, "processing");
    const retried = await engine.reconcileInvoice({ invoiceId: second.id, provider: p2, retry: true, timeoutMs: 1000 });
    assert.equal(retried.status, "issued");
    assert.equal(p2.records.size, 1);

    const pending = await makeOrder({ delivered: true });
    const p3 = new Mock(["pending"]);
    const third = await engine.issueInvoice({ orderId: pending.id, provider: p3 });
    assert.equal(third.status, "processing");
    p3.complete(third.sellerId, third.idempotencyKey);
    assert.equal((await engine.reconcileInvoice({ invoiceId: third.id, provider: p3 })).status, "issued");

    const rejected = await makeOrder({ delivered: true });
    const p4 = new Mock(["reject", "success"]);
    const fourth = await engine.issueInvoice({ orderId: rejected.id, provider: p4 });
    assert.equal(fourth.status, "failed");
    const again = await engine.reconcileInvoice({ invoiceId: fourth.id, provider: p4, retry: true });
    assert.equal(again.status, "issued");
    assert.equal(await db.invoiceAttempt.count({ where: { invoiceId: fourth.id } }), 2);
  });

  it("keeps refunds separate and links adjustments and replacements to original invoices", async () => {
    const order = await makeOrder({ delivered: true, paymentStatus: "paid", payments: [{ kind: "full", amount: 1000000 }] });
    const provider = new Mock();
    const original = await engine.issueInvoice({ orderId: order.id, provider });

    await engine.recordFinanceEvent({ orderId: order.id, type: "refund", actor: owner, amount: 100000, note: "Partial refund" });
    let current = await db.invoice.findUniqueOrThrow({ where: { id: original.id } });
    assert.equal(current.needsReview, true);
    assert.equal(current.status, "issued");
    assert.equal(current.total, 1000000);

    const adjustment = await engine.issueInvoice({
      orderId: order.id,
      provider,
      correction: {
        kind: "adjustment",
        invoiceId: original.id,
        reason: "Partial refund",
        requestKey: "adjust-1",
        adjustmentAmount: -100000,
      },
    });
    assert.equal(adjustment.status, "issued");
    assert.equal(adjustment.originalId, original.id);
    current = await db.invoice.findUniqueOrThrow({ where: { id: original.id } });
    assert.equal(current.status, "adjusted");

    await engine.recordFinanceEvent({ orderId: order.id, type: "refund", actor: owner, amount: 900000, note: "Remaining refund" });
    await assert.rejects(
      engine.recordFinanceEvent({ orderId: order.id, type: "refund", actor: owner, amount: 1, note: "Too much" }),
      /refund_amount/,
    );

    const replacement = await engine.issueInvoice({
      orderId: order.id,
      provider,
      correction: {
        kind: "replacement",
        invoiceId: original.id,
        reason: "Correct buyer",
        requestKey: "replace-1",
        billing: business,
      },
    });
    assert.equal(replacement.status, "issued");
    assert.equal((await db.invoice.findUniqueOrThrow({ where: { id: original.id } })).status, "replaced");
    assert.equal((await row(order.id)).payments.refunds, 1000000);
  });

  it("isolates sellers and restricts accountant, manager and florist access", async () => {
    const a = await makeOrder({ city: "danang", delivered: true });
    const b = await makeOrder({ city: "dalat", delivered: true });
    const accountantDn = { id: "acc-dn", role: "accountant" as const, cityScope: "danang" as const };
    const accountantDl = { id: "acc-dl", role: "accountant" as const, cityScope: "dalat" as const };
    assert.ok(await access.findFinanceOrder(accountantDn, a.id));
    assert.equal(await access.findFinanceOrder(accountantDn, b.id), null);
    assert.ok(await access.findFinanceOrder(accountantDl, b.id));
    assert.equal(await access.findFinanceOrder({ ...owner, role: "florist", cityScope: "both" }, a.id), null);

    const roles = await import("@/lib/staff-roles");
    assert.equal(roles.canAccessPath("accountant", "/admin/invoices"), true);
    assert.equal(roles.canAccessPath("accountant", "/admin/orders"), false);
    assert.equal(roles.canAccessPath("accountant", "/admin/products"), false);
    assert.equal(roles.canAccessPath("accountant", "/admin/payments"), false);
    assert.equal(roles.canAccessPath("accountant", "/admin/staff"), false);
    assert.equal(roles.roleAtLeast("accountant", "viewer"), false);
    assert.equal(roles.canAccessSection("florist", "invoices"), false);

    const invoice = await engine.issueInvoice({ orderId: a.id, provider: new Mock() });
    assert.equal(invoice.sellerId, dn.id);

    const historical = await makeOrder({ noSeller: true, historical: true });
    // Simulate a historical delivered order without creating a new handover event.
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('ALTER TABLE "Order" DISABLE TRIGGER "Order_finance_status"');
      await tx.order.update({ where: { id: historical.id }, data: { status: "delivered" } });
      await tx.$executeRawUnsafe('ALTER TABLE "Order" ENABLE TRIGGER "Order_finance_status"');
    });
    assert.ok((await state(historical.id)).blockers.includes("seller_missing"));
    await assert.rejects(engine.issueInvoice({ orderId: historical.id, provider: new Mock() }), /seller_missing/);
    assert.equal(await access.findFinanceOrder(accountantDn, historical.id), null);

    const hidden = await registry.loadInvoiceRegistry(owner, registry.parseRegistryFilters({ q: historical.reference }));
    assert.equal(hidden.rows.length, 0);
  });

  it("calculates only configured seller-specific taxes and protects CSV exports", async () => {
    const tax = await import("./tax");
    const now = new Date();
    const rules = ["product", "delivery"].map((category, i) => ({
      id: `rule-${i}`,
      sellerId: dn.id,
      category,
      itemSlug: "",
      treatment: "vat",
      rateBasisPoints: 500,
      priceMode: "inclusive",
      validFrom: new Date(now.getTime() - 86400000),
      validTo: null,
    }));
    const input = {
      source: "shop",
      subtotal: 900000,
      deliveryFee: 100000,
      deliveryTotal: 1000000,
      items: [{ name: "Test", nameVi: "Bó hoa thử nghiệm", slug: "test", kind: "product", price: 450000, qty: 2 }],
    };
    const result = tax.buildInvoiceLines(input, dn.id, rules, now);
    assert.deepEqual(result.errors, []);
    assert.equal(result.lines.reduce((sum, l) => sum + (l.netAmount || 0) + (l.taxAmount || 0), 0), 1000000);
    assert.ok(tax.buildInvoiceLines(input, dl.id, rules, now).errors.includes("tax_unconfigured"));
    const expired = rules.map((r) => ({ ...r, validTo: new Date(now.getTime() - 1000) }));
    assert.ok(tax.buildInvoiceLines(input, dn.id, expired, now).errors.includes("tax_unconfigured"));

    const order = await makeOrder({ delivered: true, billing: { ...business, name: "=SUM(1,1)" } });
    const csv = accounting.accountingOrdersCsv([await row(order.id)]);
    assert.ok(csv.includes("'=SUM(1,1)"));
    assert.ok(csv.includes('"0123456789"'));
  });

  it("keeps official API issuing disabled and verifies webhook signatures", async () => {
    const providerModule = await import("./provider");
    assert.equal(providerModule.OFFICIAL_INVOICE_API_ENABLED, false);
    const order = await makeOrder({ delivered: true });
    const fake = Object.assign(new Mock(), { mode: "official" as const, name: "future" });
    Object.defineProperty(fake, "mode", { value: "official" });
    await assert.rejects(engine.issueInvoice({ orderId: order.id, provider: fake }), /official_issuance_disabled/);

    const timestamp = String(Date.now());
    const rawBody = '{"id":"test"}';
    const signature = createHmac("sha256", "test-secret").update(`${timestamp}.${rawBody}`).digest("hex");
    assert.equal(providerModule.verifyInvoiceWebhook({ rawBody, timestamp, signature, secret: "test-secret" }), true);
    assert.equal(providerModule.verifyInvoiceWebhook({ rawBody: "{}", timestamp, signature, secret: "test-secret" }), false);
    assert.equal(providerModule.verifyInvoiceWebhook({ rawBody, timestamp, signature, secret: "" }), false);
  });
  it("uses saved Vietnamese names and resolves legacy items without rewriting orders", async () => {
    const names = await import("./item-names");
    const tax = await import("./tax");
    const slug = `${prefix}-roses`;
    const sku = `${prefix}-SKU`;
    const product = await db.product.create({
      data: {
        slug, sku, price: 450000, image: "",
        nameEn: "Roses", nameVi: "Hoa hồng", nameRu: "Розы", nameKo: "장미", nameZh: "玫瑰",
        tagEn: "", tagVi: "", blurbEn: "", blurbVi: "", storyEn: "", storyVi: "",
      },
    });
    const addon = await db.addon.create({
      data: { slug: `${prefix}-card`, nameEn: "Card", nameVi: "Thiệp", price: 10000 },
    });
    const workshop = await db.workshop.create({
      data: {
        slug: `${prefix}-workshop`,
        title: { vi: "Lớp cắm hoa", en: "Flower class" },
        packages: { create: [
          { slug: "standard", name: { vi: "Tiêu chuẩn", en: "Standard" } },
          { slug: "english", name: { en: "English only" } },
        ] },
      },
    });
    try {
      const localized = { vi: "Hoa hồng", en: "Roses", ru: "Розы", ko: "장미", zh: "玫瑰" };
      for (const [locale, name] of Object.entries(localized)) {
        const order = await makeOrder({ delivered: true, city: locale === "ru" ? "dalat" : "danang" });
        await db.order.update({ where: { id: order.id }, data: { locale } });
        const [captured] = await names.resolveVietnameseItemNames(db, [
          { slug, name: `${name} · Small`, kind: "product", size: "sm" },
        ]);
        assert.equal(captured.nameVi, "Hoa hồng · Nhỏ");
        await db.orderItem.updateMany({
          where: { orderId: order.id },
          data: { slug, name: captured.name, nameVi: captured.nameVi, size: "sm" },
        });
        const provider = new Mock();
        const issued = await engine.issueInvoice({ orderId: order.id, provider });
        const lines = issued.lines as unknown as import("./tax").InvoiceLine[];
        assert.deepEqual(lines.map((l) => l.name), ["Hoa hồng · Nhỏ", "Phí giao hàng"]);
        assert.equal(issued.total, 1000000);
        const stored = await db.orderItem.findFirstOrThrow({ where: { orderId: order.id } });
        assert.equal(stored.name, `${name} · Small`);
        assert.equal(stored.price, 450000);
      }

      const legacy = await makeOrder({ delivered: true });
      await db.orderItem.updateMany({
        where: { orderId: legacy.id },
        data: { slug, name: "Roses", nameVi: null },
      });
      const before = await db.orderItem.findMany({ where: { orderId: legacy.id } });
      assert.equal((await row(legacy.id)).taxErrors.includes("vietnamese_name_required"), false);

      const resolved = await names.resolveVietnameseItemNames(db, [
        { slug, name: "Roses", kind: "product" },
        { slug: product.id, name: "Roses", kind: "product" },
        { slug: sku, name: "Roses", kind: "product" },
        { slug: "studio-line-1", name: sku, kind: "studio" },
        { slug: addon.slug, name: "Card", kind: "addon" },
        { slug: addon.slug, name: "Card", kind: "partner" },
        { slug: `workshop:${workshop.slug}:standard`, name: "Flower class", kind: "workshop" },
        { slug: `workshop:${workshop.slug}:english`, name: "English only", kind: "workshop" },
        { slug: "studio-line-2", name: "Roses", kind: "studio" },
        { slug: "unknown-custom", name: "Roses", kind: "product" },
        { slug, name: "Roses", nameVi: "Tên đã lưu", kind: "product" },
      ]);
      assert.deepEqual(resolved.map((i) => i.nameVi), [
        "Hoa hồng", "Hoa hồng", "Hoa hồng", "Hoa hồng", "Thiệp", "Thiệp",
        "Lớp cắm hoa · Tiêu chuẩn", null, null, null, "Tên đã lưu",
      ]);

      const provider = new Mock();
      const original = await engine.issueInvoice({ orderId: legacy.id, provider });
      assert.equal((original.lines as unknown as import("./tax").InvoiceLine[])[0].name, "Hoa hồng");
      assert.deepEqual(await db.orderItem.findMany({ where: { orderId: legacy.id } }), before);

      await db.product.update({ where: { id: product.id }, data: { nameVi: "Hoa hồng đổi tên" } });
      const savedOrder = await db.order.findFirstOrThrow({
        where: { id: { in: orderIds }, locale: "en", items: { some: { nameVi: "Hoa hồng · Nhỏ" } } },
        include: { items: true },
      });
      assert.equal((await names.resolveVietnameseItemNames(db, savedOrder.items))[0].nameVi, "Hoa hồng · Nhỏ");

      const adjustment = await engine.issueInvoice({
        orderId: legacy.id, provider,
        correction: {
          kind: "adjustment", invoiceId: original.id, reason: "Partial refund",
          requestKey: "vi-adjust", adjustmentAmount: -100000,
        },
      });
      assert.equal(adjustment.reason, "Partial refund");
      assert.equal(
        (adjustment.lines as unknown as import("./tax").InvoiceLine[])[0].name,
        "Điều chỉnh hóa đơn: Hoa hồng; Phí giao hàng",
      );

      const replacement = await engine.issueInvoice({
        orderId: legacy.id, provider,
        correction: {
          kind: "replacement", invoiceId: original.id, reason: "Correct buyer",
          requestKey: "vi-replace",
        },
      });
      assert.equal((replacement.lines as unknown as import("./tax").InvoiceLine[])[0].name, "Hoa hồng");
      assert.deepEqual(
        (await db.invoice.findUniqueOrThrow({ where: { id: original.id } })).lines,
        original.lines,
      );

      // Previously issued invoices have no language marker and remain unchanged.
      const old = await makeOrder({ delivered: true });
      await db.orderItem.updateMany({
        where: { orderId: old.id },
        data: { slug, name: "Roses", nameVi: null },
      });
      const oldExternal = await engine.registerExternalInvoice({
        orderId: old.id, actor: owner, invoiceNumber: `${prefix}-legacy`,
        invoiceSeries: "TEST-VI", documentTotal: 1000000, issuedAt: new Date(),
      });
      const oldInvoice = await db.invoice.findUniqueOrThrow({ where: { id: oldExternal.id! } });
      const oldLines = (oldInvoice.lines as unknown as import("./tax").InvoiceLine[]).map((line) => {
        const rest = { ...line };
        delete rest.nameLanguage;
        return line.category === "delivery" ? rest : { ...rest, name: "Roses" };
      });
      await db.$transaction(async (tx) => {
        await tx.$executeRawUnsafe('ALTER TABLE "Invoice" DISABLE TRIGGER "Invoice_immutable"');
        await tx.invoice.update({ where: { id: oldInvoice.id }, data: { lines: engine.json(oldLines) } });
        await tx.$executeRawUnsafe('ALTER TABLE "Invoice" ENABLE TRIGGER "Invoice_immutable"');
      });
      const oldCorrection = await engine.registerExternalInvoice({
        orderId: old.id, actor: owner, invoiceNumber: `${prefix}-legacy-replacement`,
        invoiceSeries: "TEST-VI", documentTotal: 1000000, issuedAt: new Date(),
        correction: { kind: "replacement", invoiceId: oldInvoice.id, reason: "Correction" },
      });
      const corrected = await db.invoice.findUniqueOrThrow({ where: { id: oldCorrection.id! } });
      assert.equal((corrected.lines as unknown as import("./tax").InvoiceLine[])[0].name, "Hoa hồng đổi tên");
      assert.deepEqual((await db.invoice.findUniqueOrThrow({ where: { id: oldInvoice.id } })).lines, oldLines);

      const missing = tax.buildInvoiceLines({
        source: "studio", subtotal: 100, deliveryFee: 0, deliveryTotal: 100,
        items: [{ name: "Custom bouquet", slug: "studio-line-1", kind: "studio", price: 100, qty: 1 }],
      }, dn.id, [], new Date());
      assert.ok(missing.errors.includes("vietnamese_name_required"));
      assert.equal(missing.lines[0].name, "");
      assert.equal(missing.lines[0].nameNeedsReview, true);
    } finally {
      await db.workshop.delete({ where: { id: workshop.id } });
      await db.addon.delete({ where: { id: addon.id } });
      await db.product.delete({ where: { id: product.id } });
    }
  });

  it("requires clarification for unresolved custom items before issuing or correcting invoices", async () => {
    const order = await makeOrder({ source: "studio", delivered: true });
    await db.orderItem.updateMany({
      where: { orderId: order.id },
      data: { slug: "studio-line-1", name: "Custom bouquet", nameVi: null, kind: "studio" },
    });
    const item = await db.orderItem.findFirstOrThrow({ where: { orderId: order.id } });
    const provider = new Mock();
    assert.ok((await row(order.id)).taxErrors.includes("vietnamese_name_required"));
    await assert.rejects(engine.issueInvoice({ orderId: order.id, provider }), /vietnamese_name_required/);
    assert.equal(provider.calls, 0);

    const external = await engine.registerExternalInvoice({
      orderId: order.id, actor: owner, invoiceNumber: `${prefix}-custom`,
      invoiceSeries: "TEST-VI", documentTotal: 1000000, issuedAt: new Date(),
    });
    const recorded = await db.invoice.findUniqueOrThrow({ where: { id: external.id! } });
    assert.equal((recorded.lines as unknown as import("./tax").InvoiceLine[])[0].nameNeedsReview, true);

    await assert.rejects(engine.clarifyInvoiceItemName({
      orderId: order.id, itemId: item.id, nameVi: "Bó hoa theo yêu cầu",
      actor: { ...owner, role: "accountant" },
    }), /forbidden/);
    const other = await makeOrder();
    await assert.rejects(engine.clarifyInvoiceItemName({
      orderId: other.id, itemId: item.id, nameVi: "Bó hoa theo yêu cầu", actor: owner,
    }), /order_not_found/);

    await engine.clarifyInvoiceItemName({
      orderId: order.id, itemId: item.id, nameVi: "  Bó hoa theo yêu cầu  ", actor: owner,
    });
    await assert.rejects(engine.clarifyInvoiceItemName({
      orderId: order.id, itemId: item.id, nameVi: "Tên khác", actor: owner,
    }), /vietnamese_name_conflict/);
    const updated = await db.orderItem.findUniqueOrThrow({ where: { id: item.id } });
    assert.equal(updated.name, "Custom bouquet");
    assert.equal(updated.nameVi, "Bó hoa theo yêu cầu");
    assert.equal(updated.price, item.price);

    const correction = await engine.registerExternalInvoice({
      orderId: order.id, actor: owner, invoiceNumber: `${prefix}-custom-adjustment`,
      invoiceSeries: "TEST-VI", documentTotal: -100000, issuedAt: new Date(),
      correction: {
        kind: "adjustment", invoiceId: recorded.id, reason: "Refund", adjustmentAmount: -100000,
      },
    });
    const adjusted = await db.invoice.findUniqueOrThrow({ where: { id: correction.id! } });
    assert.equal(
      (adjusted.lines as unknown as import("./tax").InvoiceLine[])[0].name,
      "Điều chỉnh hóa đơn: Bó hoa theo yêu cầu; Phí giao hàng",
    );
    assert.deepEqual((await db.invoice.findUniqueOrThrow({ where: { id: recorded.id } })).lines, recorded.lines);

    const replacement = await engine.registerExternalInvoice({
      orderId: order.id, actor: owner, invoiceNumber: `${prefix}-custom-replacement`,
      invoiceSeries: "TEST-VI", documentTotal: 1000000, issuedAt: new Date(),
      correction: { kind: "replacement", invoiceId: recorded.id, reason: "Correct item name" },
    });
    const replaced = await db.invoice.findUniqueOrThrow({ where: { id: replacement.id! } });
    assert.equal((replaced.lines as unknown as import("./tax").InvoiceLine[])[0].name, "Bó hoa theo yêu cầu");
  });

});

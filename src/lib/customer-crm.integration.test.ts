import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";

const testUrl = process.env.INDEXNOW_TEST_DATABASE_URL;
if (testUrl) {
  process.env.DATABASE_URL = testUrl;
  process.env.DIRECT_URL = testUrl;
}

describe("customer registry", { skip: !testUrl }, () => {
  let db: typeof import("@/lib/db").prisma;
  let crm: typeof import("./customer-crm");
  let identity: typeof import("./customer-identity");
  const prefix = `crm-${randomUUID().slice(0, 8)}`;
  const customerIds = new Set<string>();
  const orderIds: string[] = [];
  const owner = { id: `${prefix}-owner`, role: "owner" as const, cityScope: "both" as const };
  const manager = { id: `${prefix}-manager`, role: "manager" as const, cityScope: "danang" as const };
  const florist = { id: `${prefix}-florist`, role: "florist" as const, cityScope: "danang" as const };
  let counter = 0;
  const digits = String(Math.floor(Math.random() * 1000000)).padStart(6, "0");
  const phone = (n: number) => `09${digits}${String(n).padStart(2, "0")}`;

  before(async () => {
    db = (await import("@/lib/db")).prisma;
    crm = await import("./customer-crm");
    identity = await import("./customer-identity");
  });

  after(async () => {
    if (!db) return;
    await db.staffAuditLog.deleteMany({ where: { entityId: { in: orderIds } } });
    await db.order.deleteMany({ where: { id: { in: orderIds } } });
    await db.customer.deleteMany({ where: { id: { in: [...customerIds] } } });
    await db.$disconnect();
  });

  async function customer(data: { name?: string; phone?: string; email?: string } = {}) {
    const c = await db.customer.create({
      data: { name: data.name || `${prefix} customer`, phone: data.phone, email: data.email, provider: "guest" },
    });
    customerIds.add(c.id);
    return c;
  }

  async function order(data: {
    customerId?: string;
    city?: "danang" | "dalat";
    phone?: string;
    email?: string;
    status?: string;
    total?: number;
  } = {}) {
    const o = await db.order.create({
      data: {
        reference: `${prefix}-${++counter}`,
        source: "studio",
        locale: "vi",
        customerName: `${prefix} Đặng`,
        phone: data.phone || "—",
        email: data.email,
        customerId: data.customerId,
        zone: data.city || "danang",
        address: "Recipient hotel",
        subtotal: data.total || 100000,
        deliveryTotal: data.total || 100000,
        status: data.status || "new",
      },
    });
    orderIds.push(o.id);
    return o;
  }

  it("preserves saved profiles and keeps delivery addresses on orders", async () => {
    const id = await identity.upsertBuyerCustomer({
      name: `${prefix} Original`,
      phone: phone(1),
      email: `${prefix}-original@example.test`,
      address: "First hotel",
      preferredLocale: "ru",
    });
    assert.ok(id);
    customerIds.add(id);
    const before = await db.customer.findUniqueOrThrow({ where: { id } });
    assert.equal(before.address, null);
    assert.equal(before.preferredLocale, "ru");

    const again = await identity.upsertBuyerCustomer({
      name: "Changed name",
      phone: `+84${phone(1).slice(1)}`,
      email: `${prefix}-other@example.test`,
      address: "Second hotel",
      preferredLocale: "en",
    });
    assert.equal(again, id);
    assert.deepEqual(await db.customer.findUniqueOrThrow({ where: { id } }), before);
    assert.equal(await identity.upsertBuyerCustomer({ knownCustomerId: id, name: "Another" }), id);
    assert.equal(await identity.upsertBuyerCustomer({ name: `${prefix} Anonymous` }), null);
  });

  it("searches all customers without accents and paginates by city", async () => {
    const created = [];
    for (let i = 0; i < 28; i++) {
      const c = await customer({ name: `${prefix} Đặng ${i}` });
      created.push(c);
      await order({ customerId: c.id, city: i < 26 ? "danang" : "dalat" });
    }
    const shared = created[0];
    await order({ customerId: shared.id, city: "dalat", total: 300000 });
    await order({ customerId: shared.id, city: "danang", total: 900000, status: "cancelled" });

    const first = await crm.loadCustomerRegistry(owner, "both", { q: `${prefix} dang` });
    const second = await crm.loadCustomerRegistry(owner, "both", { q: `${prefix} dang`, page: "2" });
    assert.equal(first.total, 28);
    assert.equal(first.customers.length, 25);
    assert.equal(second.customers.length, 3);
    assert.equal(new Set([...first.customers, ...second.customers].map((c) => c.id)).size, 28);

    const dn = await crm.loadCustomerRegistry(manager, "danang", { q: `${prefix} Đặng` });
    const dl = await crm.loadCustomerRegistry(owner, "dalat", { q: `${prefix} Đặng` });
    assert.equal(dn.total, 26);
    assert.equal(dl.total, 3);
    const sharedDl = dl.customers.find((c) => c.id === shared.id)!;
    assert.equal(sharedDl._count.orders, 1);
    assert.equal(sharedDl.orderValue, 300000);
    const sharedDn = await crm.loadCustomerRegistry(florist, "danang", { q: `${prefix} Đặng 0` });
    assert.equal(sharedDn.customers[0].orderValue, null);
    assert.equal(sharedDn.customers[0]._count.orders, 2);

    const outside = await crm.searchCustomerOptions(manager, `${prefix} Đặng 27`);
    assert.equal(outside.length, 0);
  });

  it("suggests only unambiguous contact matches and links orders without changing them", async () => {
    const c = await customer({
      name: `${prefix} Match`,
      phone: identity.normalizePhone(phone(2))!,
      email: `${prefix}-match@example.test`,
    });
    await order({ customerId: c.id });
    const matching = await order({ phone: phone(2), email: `${prefix}-match@example.test` });
    const nameOnly = await order();
    const conflicting = await order({ phone: phone(2), email: `${prefix}-different@example.test` });

    const list = await crm.loadCustomerRegistry(owner, "both", { view: "suggested", q: prefix });
    const suggestion = list.orders.find((o) => o.id === matching.id);
    assert.equal(suggestion?.suggestion?.customerId, c.id);
    assert.equal(suggestion?.suggestion?.basis, "both");
    assert.equal(list.orders.some((o) => o.id === nameOnly.id || o.id === conflicting.id), false);
    assert.equal((await db.order.findUniqueOrThrow({ where: { id: matching.id } })).customerId, null);

    const byPhone = await crm.loadCustomerRegistry(owner, "both", { q: phone(2) });
    assert.ok(byPhone.customers.some((row) => row.id === c.id));

    await assert.rejects(
      crm.linkCustomerOrder(florist, { orderId: matching.id, mode: "existing", customerId: c.id }),
      /forbidden/,
    );
    await crm.linkCustomerOrder(manager, { orderId: matching.id, mode: "suggested", customerId: c.id });
    const linked = await db.order.findUniqueOrThrow({ where: { id: matching.id } });
    assert.equal(linked.customerId, c.id);
    assert.equal(linked.phone, matching.phone);
    assert.equal(linked.email, matching.email);
    assert.equal(linked.address, matching.address);
    assert.equal(linked.deliveryTotal, matching.deliveryTotal);
    assert.equal(linked.sellerId, matching.sellerId);
    assert.equal(await db.staffAuditLog.count({ where: { entityId: matching.id, action: "order.customer.link" } }), 1);
    await assert.rejects(
      crm.linkCustomerOrder(owner, { orderId: matching.id, mode: "existing", customerId: c.id }),
      /already_linked/,
    );

    const result = await crm.linkCustomerOrder(manager, {
      orderId: nameOnly.id,
      mode: "new",
      name: `${prefix} Name only`,
    });
    customerIds.add(result.customerId);
    const profile = await db.customer.findUniqueOrThrow({ where: { id: result.customerId } });
    assert.equal(profile.phone, null);
    assert.equal(profile.email, null);
    assert.equal(profile.address, null);

    await assert.rejects(
      crm.linkCustomerOrder(owner, {
        orderId: conflicting.id,
        mode: "new",
        name: `${prefix} Duplicate`,
        phone: phone(2),
      }),
      /duplicate_contact/,
    );
    assert.equal((await db.order.findUniqueOrThrow({ where: { id: conflicting.id } })).customerId, null);

    const otherCity = await order({ city: "dalat" });
    await assert.rejects(
      crm.linkCustomerOrder(manager, { orderId: otherCity.id, mode: "existing", customerId: c.id }),
      /not_found/,
    );
    const dalatCustomer = await customer({ name: `${prefix} Dalat` });
    await order({ customerId: dalatCustomer.id, city: "dalat" });
    await assert.rejects(
      crm.linkCustomerOrder(manager, { orderId: conflicting.id, mode: "existing", customerId: dalatCustomer.id }),
      /not_found/,
    );
  });
});

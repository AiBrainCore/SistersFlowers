import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

const testUrl = process.env.INVOICE_TEST_DATABASE_URL || process.env.INDEXNOW_TEST_DATABASE_URL;
if (testUrl) {
  process.env.DATABASE_URL = testUrl;
  process.env.DIRECT_URL = testUrl;
}

describe("payment method reads", { skip: !testUrl }, () => {
  let db: typeof import("@/lib/db").prisma;
  let catalog: typeof import("./catalog");

  before(async () => {
    db = (await import("@/lib/db")).prisma;
    catalog = await import("./catalog");
    await catalog.ensurePaymentMethodSettings();
  });

  after(async () => {
    await db?.$disconnect();
  });

  async function settingStamp() {
    const rows = await db.paymentMethodSetting.findMany({
      orderBy: { methodId: "asc" },
      select: { methodId: true, enabled: true, comingSoon: true, updatedAt: true },
    });
    return rows.map((row) => `${row.methodId}:${row.enabled}:${row.comingSoon}:${row.updatedAt.toISOString()}`).join("|");
  }

  it("lists city methods without rewriting stored settings", async () => {
    const before = await settingStamp();
    const danang = await catalog.listPaymentMethodsForDisplay({ citySlug: "danang" });
    const dalat = await catalog.listPaymentMethodsForDisplay({ citySlug: "dalat" });
    assert.equal(await settingStamp(), before);
    assert.equal(typeof danang.find((method) => method.id === "vietqr")?.selectable, "boolean");
    assert.equal(typeof dalat.find((method) => method.id === "vietqr")?.selectable, "boolean");
    assert.equal(danang.find((method) => method.id === "cod")?.selectable, false);
    assert.equal(dalat.find((method) => method.id === "momo")?.selectable, false);
  });

  it("keeps a disabled method disabled and does not recreate a missing row", async () => {
    const original = await db.paymentMethodSetting.findUniqueOrThrow({ where: { methodId: "vietqr" } });
    await db.paymentMethodSetting.update({
      where: { methodId: "vietqr" },
      data: { enabled: false },
    });
    try {
      const methods = await catalog.listPaymentMethodsForDisplay({ citySlug: "danang" });
      assert.equal(methods.find((method) => method.id === "vietqr")?.selectable, false);
    } finally {
      await db.paymentMethodSetting.update({
        where: { methodId: "vietqr" },
        data: { enabled: original.enabled, comingSoon: original.comingSoon },
      });
    }

    const momo = await db.paymentMethodSetting.findUniqueOrThrow({ where: { methodId: "momo" } });
    await db.paymentMethodSetting.delete({ where: { methodId: "momo" } });
    try {
      const methods = await catalog.listPaymentMethodsForDisplay({ citySlug: "danang" });
      const row = methods.find((method) => method.id === "momo");
      assert.equal(row?.selectable, false);
      assert.equal(row?.comingSoon, true);
      assert.equal(await db.paymentMethodSetting.count({ where: { methodId: "momo" } }), 0);
    } finally {
      await db.paymentMethodSetting.create({
        data: {
          methodId: momo.methodId,
          enabled: momo.enabled,
          comingSoon: momo.comingSoon,
          sortOrder: momo.sortOrder,
        },
      });
    }
  });

  it("returns the same availability for concurrent city reads", async () => {
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        catalog.listPaymentMethodsForDisplay({ citySlug: index % 2 ? "dalat" : "danang" }),
      ),
    );
    const signature = (methods: typeof results[number]) =>
      methods.map((method) => `${method.id}:${method.selectable}`).join("|");
    const danang = signature(results[0]!);
    const dalat = signature(results[1]!);
    results.forEach((methods, index) => {
      assert.equal(signature(methods), index % 2 ? dalat : danang);
      assert.equal(methods.find((method) => method.id === "cash_pickup")?.selectable, false);
    });
  });
});

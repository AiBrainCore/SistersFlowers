import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  depositAllowsProduction,
  planStudioPayments,
  studioPaymentReference,
  studioRemainAmount,
} from "./studio-payment-plan";
import { vietQrTransferContent } from "./payments/vietqr";

describe("studio payment plan", () => {
  it("plans a deposit QR and a balance QR for 500k with 200k deposit", () => {
    assert.deepEqual(
      planStudioPayments({
        deliveryTotal: 500_000,
        depositRequired: 200_000,
        depositReceived: 0,
        paymentStatus: "unpaid",
      }),
      [
        { purpose: "deposit", amount: 200_000 },
        { purpose: "balance", amount: 300_000 },
      ],
    );
  });

  it("plans one full QR when no deposit is required", () => {
    assert.deepEqual(
      planStudioPayments({
        deliveryTotal: 500_000,
        depositRequired: 0,
        depositReceived: 0,
        paymentStatus: "unpaid",
      }),
      [{ purpose: "full", amount: 500_000 }],
    );
  });

  it("plans one QR when the deposit is the full amount", () => {
    assert.deepEqual(
      planStudioPayments({
        deliveryTotal: 500_000,
        depositRequired: 500_000,
        depositReceived: 0,
        paymentStatus: "unpaid",
      }),
      [{ purpose: "full", amount: 500_000 }],
    );
  });

  it("keeps only the balance QR after a cash deposit", () => {
    assert.deepEqual(
      planStudioPayments({
        deliveryTotal: 500_000,
        depositRequired: 200_000,
        depositReceived: 200_000,
        paymentStatus: "deposit",
        balanceMethod: "vietqr",
      }),
      [{ purpose: "balance", amount: 300_000 }],
    );
  });

  it("does not plan a VietQR when the balance will be paid in cash", () => {
    assert.deepEqual(
      planStudioPayments({
        deliveryTotal: 500_000,
        depositRequired: 200_000,
        depositReceived: 200_000,
        paymentStatus: "deposit",
        balanceMethod: "cash",
      }),
      [],
    );
  });

  it("keeps deposit and balance references distinct and within VietQR length", () => {
    const deposit = studioPaymentReference({
      saleCode: "DN-261224-002",
      orderReference: "SF-ABC12345",
      purpose: "deposit",
    });
    const balance = studioPaymentReference({
      saleCode: "DN-261224-002",
      orderReference: "SF-ABC12345",
      purpose: "balance",
    });
    assert.equal(deposit, "DN261224002D");
    assert.equal(balance, "DN261224002B");
    assert.notEqual(deposit, balance);
    assert.ok(deposit.length <= 25);
  });

  it("does not change the shop transfer reference", () => {
    assert.equal(vietQrTransferContent("SF-ORDER-ABCDEFGH"), "SFABCDEFGH");
  });

  it("counts an unpaid required deposit as not ready for production", () => {
    assert.equal(
      depositAllowsProduction({
        source: "studio",
        paymentStatus: "unpaid",
        depositRequired: 200_000,
        depositAmount: 0,
      }),
      false,
    );
    assert.equal(
      depositAllowsProduction({
        source: "studio",
        paymentStatus: "unpaid",
        depositRequired: 0,
        depositAmount: 0,
      }),
      true,
    );
  });

  it("computes the unpaid remainder from received money", () => {
    assert.equal(
      studioRemainAmount({
        deliveryTotal: 500_000,
        paymentStatus: "deposit",
        depositAmount: 200_000,
      }),
      300_000,
    );
  });

  it("does not treat the COD placeholder as money received before staff confirms it", () => {
    const codPlaceholder = {
      kind: "cod",
      amount: 500_000,
      status: "confirmed",
    };
    assert.equal(
      studioRemainAmount({
        deliveryTotal: 500_000,
        paymentStatus: "cod",
        depositAmount: 0,
        payments: [codPlaceholder],
      }),
      500_000,
    );
  });

  it("subtracts separately confirmed deposits from a COD balance", () => {
    assert.equal(
      studioRemainAmount({
        deliveryTotal: 500_000,
        paymentStatus: "cod",
        depositAmount: 200_000,
        payments: [
          { kind: "cod", amount: 500_000, status: "confirmed" },
          { kind: "deposit", amount: 200_000, status: "confirmed" },
        ],
      }),
      300_000,
    );
  });
});

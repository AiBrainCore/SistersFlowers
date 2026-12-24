import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  parseAccountSnapshot,
  paymentAccountScopeError,
} from "./account-scope";
import { buildVietQrImageUrl, vietQrTransferContent } from "./vietqr";
import { pickSellerPaymentAccount } from "./accounts";

const danangBranch = {
  id: "branch-dn",
  sellerId: "seller-dn",
  citySlug: "danang",
};

describe("payment account scope", () => {
  it("accepts a TNHH account only for the Da Nang studio", () => {
    assert.equal(
      paymentAccountScopeError({
        sellerId: "seller-dn",
        sellerSlug: "tnhh-da-nang",
        citySlug: "danang",
        branchId: "branch-dn",
        branch: danangBranch,
      }),
      null,
    );
    assert.equal(
      paymentAccountScopeError({
        sellerId: "seller-dn",
        sellerSlug: "tnhh-da-nang",
        citySlug: "dalat",
        branchId: "branch-dn",
        branch: danangBranch,
      }),
      "city_branch",
    );
    assert.equal(
      paymentAccountScopeError({
        sellerId: "seller-dn",
        sellerSlug: "tnhh-da-nang",
        citySlug: "danang",
        branchId: null,
        branch: null,
      }),
      "branch",
    );
  });

  it("rejects a Da Lat household account bound to the Da Nang seller", () => {
    assert.equal(
      paymentAccountScopeError({
        sellerId: "seller-dn",
        sellerSlug: "hkd-da-lat",
        citySlug: "dalat",
        branchId: "branch-dl",
        branch: {
          id: "branch-dl",
          sellerId: "seller-dl",
          citySlug: "dalat",
        },
      }),
      "seller_branch",
    );
  });

  it("keeps Da Nang and Da Lat VietQR payees on separate seller accounts", () => {
    const accounts = [
      {
        id: "acb-draft-shape",
        sellerId: "seller-dn",
        branchId: "branch-dn",
        citySlug: "danang",
        isDefault: true,
        active: true,
        verifiedAt: new Date(),
      },
      {
        id: "vietin-dalat",
        sellerId: "seller-dl",
        branchId: "branch-dl",
        citySlug: "dalat",
        isDefault: true,
        active: true,
        verifiedAt: new Date(),
      },
    ];
    assert.equal(
      pickSellerPaymentAccount(accounts, {
        sellerId: "seller-dn",
        citySlug: "danang",
        branchId: "branch-dn",
      })?.id,
      "acb-draft-shape",
    );
    assert.equal(
      pickSellerPaymentAccount(accounts, {
        sellerId: "seller-dl",
        citySlug: "dalat",
        branchId: "branch-dl",
      })?.id,
      "vietin-dalat",
    );
    assert.equal(
      pickSellerPaymentAccount(accounts, {
        sellerId: "seller-dn",
        citySlug: "dalat",
      }),
      null,
    );
  });

  it("builds an ACB VietQR from the frozen seller account, amount, and memo", () => {
    const url = buildVietQrImageUrl({
      account: {
        bankCode: "970416",
        accountNumber: "000111222",
        accountName: "CONG TY TNHH SISTERS FLOWERS",
      },
      amount: 125000,
      addInfo: vietQrTransferContent("DN-261224-001"),
    });
    assert.match(url, /970416-000111222/);
    assert.match(url, /amount=125000/);
    assert.match(url, /addInfo=SF/);
    assert.doesNotMatch(url, /970415/);
  });

  it("reads the frozen receiving-account snapshot", () => {
    const snap = parseAccountSnapshot(
      JSON.stringify({
        bankName: "ACB",
        accountNumber: "000111222",
        sellerId: "seller-dn",
      }),
    );
    assert.equal(snap?.sellerId, "seller-dn");
    assert.equal(parseAccountSnapshot("not-json"), null);
  });
});

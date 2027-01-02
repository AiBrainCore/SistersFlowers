import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkoutHref, checkoutContextMatches, sellerSlugMatchesCity } from "./checkout-context";
import { pickSellerPaymentAccount } from "./payments/accounts";
import {
  parseSellerSnapshot,
  sellerIsReady,
  snapshotSeller,
  type SellerRecord,
} from "./sellers";

const danang: SellerRecord = {
  id: "seller-dn",
  slug: "tnhh-da-nang",
  entityKind: "company",
  legalNameVi: "CÔNG TY TNHH SISTERS FLOWERS",
  legalNameEn: "CÔNG TY TNHH SISTERS FLOWERS",
  taxCode: "0402369164",
  addressVi: "53 Luong Nhu Hoc",
  addressEn: "53 Luong Nhu Hoc",
  phoneDisplay: "0327 453 536",
  email: "info@sistersflowers.vn",
  verifiedAt: new Date("2026-12-16"),
  active: true,
};

describe("seller separation", () => {
  it("uses city-specific checkout URLs for both branches", () => {
    assert.equal(checkoutHref("vi", "danang"), "/vi/checkout?city=danang");
    assert.equal(checkoutHref("en", "dalat"), "/en/checkout?city=dalat");
  });

  it("blocks a stale checkout with a different seller or selected city", () => {
    assert.equal(checkoutContextMatches("danang", "danang", "danang"), true);
    assert.equal(checkoutContextMatches("dalat", "danang", "dalat"), false);
    assert.equal(checkoutContextMatches("danang", "danang", "dalat"), false);
    assert.equal(checkoutContextMatches("danang", "danang", null), false);
  });

  it("never accepts the other branch legal entity", () => {
    assert.equal(sellerSlugMatchesCity("danang", "tnhh-da-nang"), true);
    assert.equal(sellerSlugMatchesCity("dalat", "hkd-da-lat"), true);
    assert.equal(sellerSlugMatchesCity("danang", "hkd-da-lat"), false);
    assert.equal(sellerSlugMatchesCity("dalat", "tnhh-da-nang"), false);
    assert.equal(sellerSlugMatchesCity("danang", null), false);
  });
  it("treats a seller without verified legal details as not ready", () => {
    assert.equal(sellerIsReady(danang), true);
    assert.equal(
      sellerIsReady({
        ...danang,
        id: "seller-dl",
        legalNameVi: "",
        taxCode: "",
        verifiedAt: null,
      }),
      false,
    );
  });

  it("freezes the seller snapshot and ignores a later name change", () => {
    const snapshot = snapshotSeller(danang, { id: "branch-dn", citySlug: "danang" });
    const frozen = parseSellerSnapshot(JSON.stringify(snapshot));
    assert.equal(frozen?.taxCode, "0402369164");
    assert.equal(frozen?.citySlug, "danang");
    assert.equal(parseSellerSnapshot(null), null);
  });

  it("never falls back to a global or other-city bank account", () => {
    const accounts = [
      {
        id: "global",
        sellerId: null,
        branchId: null,
        citySlug: null,
        isDefault: true,
        active: true,
        verifiedAt: new Date(),
      },
      {
        id: "dalat",
        sellerId: "seller-dl",
        branchId: null,
        citySlug: "dalat",
        isDefault: true,
        active: true,
        verifiedAt: new Date(),
      },
      {
        id: "danang",
        sellerId: null,
        branchId: null,
        citySlug: "danang",
        isDefault: false,
        active: true,
        verifiedAt: new Date(),
      },
    ];
    assert.equal(
      pickSellerPaymentAccount(accounts, {
        sellerId: "seller-dn",
        citySlug: "danang",
      }),
      null,
    );
    assert.equal(
      pickSellerPaymentAccount(
        [
          ...accounts,
          {
            id: "danang-owned",
            sellerId: "seller-dn",
            branchId: null,
            citySlug: "danang",
            isDefault: false,
            active: true,
            verifiedAt: new Date(),
          },
        ],
        {
          sellerId: "seller-dn",
          citySlug: "danang",
        },
      )?.id,
      "danang-owned",
    );
    assert.equal(
      pickSellerPaymentAccount(accounts, {
        sellerId: "seller-missing",
        citySlug: "hanoi",
      }),
      null,
    );
  });
});

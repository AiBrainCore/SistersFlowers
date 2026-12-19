import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  LEGAL_SELLER,
  fillSellerPlaceholders,
  sellerAddress,
  sellerLegalName,
} from "./legal-seller";
import { STUDIO_CONTACTS } from "./studio-contacts";

describe("legal seller TNHH identity", () => {
  it("uses the registered company, not the former household business", () => {
    assert.equal(LEGAL_SELLER.entityKind, "company");
    assert.equal(LEGAL_SELLER.legalNameVi, "CÔNG TY TNHH SISTERS FLOWERS");
    assert.equal(LEGAL_SELLER.taxCode, "0402369164");
    assert.equal(LEGAL_SELLER.registration?.issuedOn, "2026-12-16");
    assert.match(LEGAL_SELLER.addressVi, /Lương Nhữ Hộc/);
    assert.match(LEGAL_SELLER.addressEn, /Lương Nhữ Hộc/);
    assert.doesNotMatch(LEGAL_SELLER.addressVi, /Học/);
    assert.doesNotMatch(LEGAL_SELLER.addressEn, /Học/);
    assert.equal(LEGAL_SELLER.phoneDisplay, "0327 453 536");
    assert.equal(LEGAL_SELLER.email, "info@sistersflowers.vn");
  });

  it("does not publish shareholder personal data", () => {
    const blob = JSON.stringify(LEGAL_SELLER);
    assert.doesNotMatch(blob, /044194000/);
    assert.doesNotMatch(blob, /044196000/);
    assert.doesNotMatch(blob, /ĐINH TH/);
    assert.doesNotMatch(blob, /100\.000\.000/);
  });

  it("keeps Da Lat as a physical studio, not the registered HQ", () => {
    const dalat = STUDIO_CONTACTS.find((s) => s.slug === "dalat");
    assert.ok(dalat);
    assert.match(dalat!.addressVi, /Thi Sách/);
    assert.notEqual(LEGAL_SELLER.addressVi, dalat!.addressVi);
    const hqStudio = LEGAL_SELLER.studios.find((s) => s.slug === "dalat");
    assert.match(hqStudio!.addressVi, /Thi Sách/);
  });

  it("fills policy placeholders from the canonical seller", () => {
    const filled = fillSellerPlaceholders(
      "{legalName} MST {taxCode} {address} {phone}",
      "vi",
    );
    assert.match(filled, /CÔNG TY TNHH SISTERS FLOWERS/);
    assert.match(filled, /0402369164/);
    assert.doesNotMatch(filled, /044192008767/);
    assert.equal(sellerLegalName("en"), LEGAL_SELLER.legalNameEn);
    assert.equal(sellerAddress("vi"), LEGAL_SELLER.addressVi);
    assert.equal(sellerAddress("en"), LEGAL_SELLER.addressVi);
    assert.equal(
      LEGAL_SELLER.addressVi,
      "53 Lương Nhữ Hộc, Phường Hòa Cường, Thành phố Đà Nẵng, Việt Nam",
    );
  });
});

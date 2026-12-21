import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildMerchantDescription } from "./description";

describe("buildMerchantDescription", () => {
  it("adds flower species, contents, occasion, and size to a short blurb", () => {
    const vi = buildMerchantDescription({
      locale: "vi",
      base: "Bó hoa ly hồng tinh tế, hoàn hảo cho sinh nhật và tình yêu.",
      name: "Bó hoa ly hồng",
      productType: "bouquet",
      size: "lg",
      flowerSlugs: ["lily", "rose"],
      occasionSlugs: ["birthday", "romance"],
      wrapping: "Wrapped in white paper with a red ribbon.",
      arrangementType: "bouquet",
    });
    assert.match(vi, /Bó hoa ly hồng tinh tế/);
    assert.match(vi, /Loài hoa: hoa ly, hoa hồng/);
    assert.match(vi, /Nội dung: bó hoa; hoa ly, hoa hồng; giấy trắng, ruy băng đỏ/);
    assert.match(vi, /Dịp đặc biệt: sinh nhật, lãng mạn/);
    assert.match(vi, /Kích thước: Lớn/);

    const en = buildMerchantDescription({
      locale: "en",
      base: "A refined lily and rose bouquet for birthdays and romance.",
      name: "Lily rose bouquet",
      productType: "bouquet",
      size: "md",
      flowerSlugs: ["lily", "rose"],
      occasionSlugs: ["birthday", "romance"],
      wrapping: "Wrapped in white paper with a red ribbon.",
      arrangementType: "bouquet",
    });
    assert.match(en, /Flowers: lilies, roses/);
    assert.match(en, /Contents: bouquet; lilies, roses; Wrapped in white paper with a red ribbon/);
    assert.match(en, /Occasion: birthday, romance/);
    assert.match(en, /Size: Medium/);
  });

  it("does not treat a pink lily as a rose", () => {
    const text = buildMerchantDescription({
      locale: "vi",
      base: "Bó hoa ly hồng tinh tế, hoàn hảo cho sinh nhật và tình yêu.",
      name: "Bó hoa ly hồng",
      productType: "bouquet",
      flowerSlugs: ["lily"],
    });
    assert.match(text, /Loài hoa: hoa ly/);
    assert.doesNotMatch(text, /hoa hồng/);
  });

  it("fills flowers from the product name when analysis is missing", () => {
    const text = buildMerchantDescription({
      locale: "vi",
      base: "Bó hoa hồng màu hồng tuyệt đẹp, hoàn hảo để thể hiện tình yêu.",
      name: "Bó hoa hồng hồng lãng mạn",
      productType: "bouquet",
      occasionSlugs: ["romance"],
      wrapping: "Wrapped in white paper with a red ribbon.",
    });
    assert.match(text, /Loài hoa: hoa hồng/);
    assert.match(text, /Dịp đặc biệt: lãng mạn/);
  });

  it("describes a succulent basket without inventing cut flowers", () => {
    const text = buildMerchantDescription({
      locale: "vi",
      base: "Chậu hoa sen đá với sắc xanh tươi mát.",
      name: "Chậu sen đá",
      productType: "flower-basket",
      occasionSlugs: ["congratulations"],
      wrapping: "Decorative box with a message",
      arrangementType: "flower-box",
    });
    assert.match(text, /Loại: Giỏ hoa/);
    assert.doesNotMatch(text, /Loài hoa:/);
    assert.match(text, /Nội dung: hộp hoa; sen đá; hộp/);
    assert.match(text, /Dịp đặc biệt: chúc mừng/);
  });

  it("keeps a birthday card message out of the contents line", () => {
    const text = buildMerchantDescription({
      locale: "vi",
      base: "Kệ hoa chúc mừng.",
      name: "Kệ hoa chúc mừng",
      productType: "stand-congrats",
      flowerSlugs: ["rose"],
      occasionSlugs: ["congratulations"],
      wrapping: "Happy Birthday!",
      arrangementType: "bouquet",
    });
    assert.match(text, /Nội dung: kệ hoa chúc mừng; hoa hồng/);
    assert.doesNotMatch(text, /Nội dung: bó hoa/);
    assert.doesNotMatch(text, /Happy Birthday/);
  });

  it("labels the Christmas tree occasion and decorations", () => {
    const text = buildMerchantDescription({
      locale: "vi",
      base: "Cây thông Noel thật, trang trí tay tại studio.",
      name: "Cây thông Noel trang trí sẵn",
      productType: "christmas-tree",
      size: "sm",
      occasionSlugs: ["christmas"],
    });
    assert.match(text, /Loại: Cây thông Noel/);
    assert.match(text, /thông thật trang trí tay/);
    assert.match(text, /Dịp đặc biệt: Giáng sinh/);
    assert.match(text, /Kích thước: Nhỏ/);
  });
});

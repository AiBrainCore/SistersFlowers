import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addressMatchesCity } from "./city";

describe("addressMatchesCity", () => {
  it("accepts Da Nang addresses that use the Vietnamese letter đ", () => {
    assert.equal(
      addressMatchesCity(
        "danang",
        "Thành phố Đà Nẵng",
        "53 Đường Lương Nhữ Hộc, Phường Hòa Cường, Thành phố Đà Nẵng",
      ),
      true,
    );
  });

  it("accepts Da Lat addresses whose province is Lam Dong", () => {
    assert.equal(
      addressMatchesCity(
        "dalat",
        "Tỉnh Lâm Đồng",
        "27T Đường Thi Sách, Phường Cam Ly-Đà Lạt, Tỉnh Lâm Đồng",
      ),
      true,
    );
  });

  it("does not treat a Lam Dong address outside Da Lat as Da Lat", () => {
    assert.equal(
      addressMatchesCity(
        "dalat",
        "Tỉnh Lâm Đồng",
        "Phường 1 Bảo Lộc, Tỉnh Lâm Đồng",
      ),
      false,
    );
  });

  it("does not match a Da Nang address to Da Lat", () => {
    assert.equal(
      addressMatchesCity(
        "dalat",
        "Thành phố Đà Nẵng",
        "53 Đường Lương Nhữ Hộc, Phường Hòa Cường, Thành phố Đà Nẵng",
      ),
      false,
    );
  });
});

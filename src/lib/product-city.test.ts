import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  cityChargesBelowNetwork,
  scrubUnderpricedCityWrites,
  type CityStockWrite,
} from "@/lib/product-city";

const city = (partial: Partial<CityStockWrite> & { cityId: string }): CityStockWrite => ({
  available: true,
  priceOverride: null,
  priceSm: null,
  priceMd: null,
  priceLg: null,
  priceGrand: null,
  ...partial,
});

describe("scrubUnderpricedCityWrites", () => {
  it("clears fixed city override below raised network Sale", () => {
    const out = scrubUnderpricedCityWrites(
      [city({ cityId: "dn", priceOverride: 450_000 })],
      { price: 600_000 },
      false,
    );
    assert.equal(out[0].priceOverride, null);
  });

  it("keeps intentional city override at or above network Sale", () => {
    const out = scrubUnderpricedCityWrites(
      [
        city({ cityId: "dn", priceOverride: 600_000 }),
        city({ cityId: "dl", priceOverride: 650_000 }),
      ],
      { price: 600_000 },
      false,
    );
    assert.equal(out[0].priceOverride, 600_000);
    assert.equal(out[1].priceOverride, 650_000);
  });

  it("clears only underpriced ladder city sizes", () => {
    const out = scrubUnderpricedCityWrites(
      [
        city({
          cityId: "dn",
          priceSm: 300_000,
          priceMd: 550_000,
          priceLg: 900_000,
        }),
      ],
      {
        price: 500_000,
        priceSm: 400_000,
        priceMd: 550_000,
        priceLg: 800_000,
      },
      true,
    );
    assert.equal(out[0].priceSm, null);
    assert.equal(out[0].priceMd, 550_000);
    assert.equal(out[0].priceLg, 900_000);
  });
});

describe("cityChargesBelowNetwork", () => {
  it("flags city undercut for admin list warn", () => {
    const flag = cityChargesBelowNetwork(
      [
        {
          citySlug: "danang",
          priceOverride: 400_000,
          sizePrices: { sm: null, md: null, lg: null, grand: null },
        },
      ],
      { price: 500_000 },
      false,
    );
    assert.equal(flag, "danang<base");
  });
});

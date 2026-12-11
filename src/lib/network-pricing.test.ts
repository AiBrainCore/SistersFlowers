import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getNetworkListPrice,
  getNetworkSellPrice,
  offeredNetworkSizes,
} from "@/lib/network-pricing";

describe("getNetworkSellPrice", () => {
  const bouquet = {
    price: 500_000,
    productType: "bouquet",
    priceSm: 450_000,
    priceMd: 700_000,
    priceLg: 1_500_000,
  };

  it("uses network size only — ignores would-be city undercut", () => {
    assert.equal(getNetworkSellPrice(bouquet, "md"), 700_000);
  });

  it("rejects missing / unsellable size (no list-price fallback)", () => {
    assert.equal(
      getNetworkSellPrice({ ...bouquet, priceLg: null }, "lg"),
      null,
    );
    assert.equal(getNetworkSellPrice(bouquet, "grand"), null);
    assert.equal(getNetworkSellPrice(bouquet, "xl"), null);
    assert.equal(getNetworkSellPrice(bouquet, null), null);
  });

  it("fixed products use Product.price", () => {
    assert.equal(
      getNetworkSellPrice(
        { price: 800_000, productType: "flower-basket" },
        null,
      ),
      800_000,
    );
  });
});

describe("getNetworkListPrice", () => {
  it("is min offered size for ladder products", () => {
    assert.equal(
      getNetworkListPrice({
        price: 999_999,
        productType: "bouquet",
        priceSm: 450_000,
        priceMd: 700_000,
        priceLg: 1_500_000,
      }),
      450_000,
    );
  });

  it("lists offered sizes from network only", () => {
    assert.deepEqual(
      offeredNetworkSizes({
        price: 500_000,
        productType: "bouquet",
        priceSm: 450_000,
        priceMd: null,
        priceLg: 900_000,
      }),
      ["sm", "lg"],
    );
  });
});

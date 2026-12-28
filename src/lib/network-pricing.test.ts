import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getNetworkListPrice,
  getNetworkSellPrice,
  landingNetworkPrice,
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

describe("landingNetworkPrice", () => {
  const bouquet = {
    price: 450_000,
    productType: "bouquet",
    priceSm: 450_000,
    priceMd: 850_000,
    priceLg: 1_500_000,
  };

  it("uses the requested size price and otherwise the list price", () => {
    assert.equal(landingNetworkPrice(bouquet, "sm"), 450_000);
    assert.equal(landingNetworkPrice(bouquet, "lg"), 1_500_000);
    assert.equal(landingNetworkPrice(bouquet, undefined), 450_000);
    assert.equal(landingNetworkPrice(bouquet, "xl"), 450_000);
    assert.equal(landingNetworkPrice(bouquet, ["md", "lg"]), 450_000);
    assert.equal(landingNetworkPrice({ ...bouquet, priceLg: null }, "lg"), 450_000);
    assert.equal(
      landingNetworkPrice({ ...bouquet, productType: "flower-basket" }, "lg"),
      450_000,
    );
  });
});

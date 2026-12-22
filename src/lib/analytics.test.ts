import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cartItems } from "@/lib/analytics";

describe("cartItems", () => {
  it("uses SKU when present and keeps quantity and price", () => {
    assert.deepEqual(
      cartItems([
        {
          sku: "SF-0018",
          slug: "bouquet-img-0018",
          name: "Hydrangea",
          price: 600000,
          qty: 2,
          size: "md",
        },
      ]),
      [
        {
          item_id: "SF-0018",
          item_name: "Hydrangea",
          price: 600000,
          quantity: 2,
          item_variant: "md",
        },
      ],
    );
  });
});

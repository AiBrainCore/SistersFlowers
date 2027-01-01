import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { clearCheckoutHints, readCheckoutHints } from "./checkout-hints";

const originalWindow = globalThis.window;
afterEach(() => {
  if (originalWindow === undefined) {
    // @ts-expect-error The Node test environment has no window.
    delete globalThis.window;
  } else {
    globalThis.window = originalWindow;
  }
});

test("reads and clears legacy checkout handoff without changing its storage key", () => {
  const values = new Map([
    ["sf-shop-bot-checkout-hints", JSON.stringify({
      hotelName: "Hotel",
      recipientName: "Guest",
      notes: "Leave at reception",
    })],
  ]);
  globalThis.window = {
    sessionStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      removeItem: (key: string) => { values.delete(key); },
    },
  } as unknown as Window & typeof globalThis;
  assert.deepEqual(readCheckoutHints(), {
    hotelName: "Hotel",
    recipientName: "Guest",
    notes: "Leave at reception",
  });
  clearCheckoutHints();
  assert.equal(values.size, 0);
  assert.equal(readCheckoutHints(), null);
});

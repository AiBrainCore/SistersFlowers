import assert from "node:assert/strict";
import test from "node:test";
import {
  isOrderAcquisitionSource,
  ORDER_ACQUISITION_SOURCES,
} from "./order-acquisition-source";

test("accepts every supported customer acquisition source", () => {
  for (const source of ORDER_ACQUISITION_SOURCES) {
    assert.equal(isOrderAcquisitionSource(source), true);
  }
});

test("rejects unknown and order-channel values", () => {
  assert.equal(isOrderAcquisitionSource(""), false);
  assert.equal(isOrderAcquisitionSource("shop"), false);
  assert.equal(isOrderAcquisitionSource("studio"), false);
  assert.equal(isOrderAcquisitionSource("instagram-ad"), false);
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  normalizePlace,
  normalizeRoute,
  normalizeSuggestions,
} from "./vietmap";

describe("vietmap normalization", () => {
  it("keeps the Vietnamese display text and ref id", () => {
    const rows = normalizeSuggestions([
      {
        ref_id: "auto:abc",
        name: "53 Lương Nhữ Hộc",
        address: "Phường Hòa Cường",
        display: "53 Lương Nhữ Hộc, Phường Hòa Cường, Đà Nẵng",
      },
    ]);
    assert.equal(rows[0]?.refId, "auto:abc");
    assert.match(rows[0]?.display || "", /Hòa Cường/);
  });

  it("reads place coordinates", () => {
    const place = normalizePlace(
      { display: "Chợ Đà Lạt", lat: 11.94, lng: 108.44, city: "Lâm Đồng", ward: "Phường Xuân Hương" },
      "auto:xyz",
    );
    assert.equal(place.lat, 11.94);
    assert.equal(place.lng, 108.44);
  });

  it("reads route distance in metres", () => {
    const route = normalizeRoute(
      { paths: [{ distance: 3456.4, time: 720000 }] },
      "motorcycle",
    );
    assert.equal(route.distanceMeters, 3456);
    assert.equal(route.vehicle, "motorcycle");
  });
});

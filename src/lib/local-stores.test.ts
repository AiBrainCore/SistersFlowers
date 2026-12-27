import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  citySlugForStoreCode,
  merchantLinkTemplate,
  readStoreRequest,
  storeCodeForCitySlug,
} from "./local-stores";
import { activeMerchantLocalStores } from "./google-merchant/local-inventory";

describe("store codes", () => {
  it("maps Google store codes to studios, ignoring case", () => {
    assert.equal(citySlugForStoreCode("SF-DALAT"), "dalat");
    assert.equal(citySlugForStoreCode("sf-danang"), "danang");
    assert.equal(storeCodeForCitySlug("dalat"), "SF-DALAT");
    assert.equal(storeCodeForCitySlug("danang"), "SF-DANANG");
  });

  it("lets store_code win over a different city and rejects unknown codes", () => {
    assert.deepEqual(readStoreRequest({ store_code: "SF-DALAT" }), {
      kind: "valid",
      storeCode: "SF-DALAT",
      citySlug: "dalat",
    });
    assert.equal(readStoreRequest({ store_code: "NOPE" }).kind, "invalid");
    assert.equal(readStoreRequest({}).kind, "none");
  });

  it("builds a link template with the Google store_code placeholder", () => {
    assert.equal(
      merchantLinkTemplate("vi", "hong-tron"),
      "https://sistersflowers.vn/vi/shop/hong-tron?store_code={store_code}",
    );
  });

  it("exports local inventory for both verified stores", () => {
    assert.deepEqual(
      activeMerchantLocalStores().map((store) => store.storeCode),
      ["SF-DALAT", "SF-DANANG"],
    );
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { en } from "./messages/en";
import { vi } from "./messages/vi";
import { ru } from "./messages/ru";
import { ko } from "./messages/ko";
import { zh } from "./messages/zh";

const dictionaries = { en, vi, ru, ko, zh };

describe("delivery street names", () => {
  it("keeps the Vietnamese street spelling in every storefront locale", () => {
    for (const [locale, dictionary] of Object.entries(dictionaries)) {
      assert.match(
        dictionary.delivery.cityDanang,
        /53 Lương Nhữ Hộc/,
        `${locale} Da Nang street`,
      );
      assert.match(
        dictionary.delivery.cityDalat,
        /27T Thi Sách/,
        `${locale} Da Lat street`,
      );
      assert.doesNotMatch(dictionary.delivery.cityDanang, /Luong Nhu Hoc/);
      assert.doesNotMatch(dictionary.delivery.cityDalat, /Thi Sach/);
    }
  });
});

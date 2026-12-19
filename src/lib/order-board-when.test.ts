import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { boardWhenParts, boardTimeLabel } from "./order-board";

const labels = {
  today: "Today",
  tomorrow: "Tomorrow",
  noDate: "No date",
};

describe("board when label", () => {
  it("parses clock slots", () => {
    assert.equal(boardTimeLabel("11:00"), "11:00");
    assert.equal(boardTimeLabel("9h30"), "09:30");
    assert.equal(boardTimeLabel(""), "—");
  });

  it("uses Today / Tomorrow relative to Saigon today", () => {
    const today = "2026-12-09";
    assert.deepEqual(
      boardWhenParts({
        deliveryDate: "2026-12-09",
        deliveryTime: "11:00",
        todayYmd: today,
        locale: "en",
        labels,
      }),
      { day: "Today", time: "11:00" },
    );

    assert.deepEqual(
      boardWhenParts({
        deliveryDate: "2026-12-10",
        deliveryTime: "14:00",
        todayYmd: today,
        locale: "en",
        labels,
      }),
      { day: "Tomorrow", time: "14:00" },
    );

    const later = boardWhenParts({
      deliveryDate: "2026-12-19",
      deliveryTime: "10:00",
      todayYmd: today,
      locale: "en",
      labels,
    });
    assert.equal(later.time, "10:00");
    assert.match(later.day, /19/);
  });

  it("suppresses Today/Tomorrow when viewing that delivery day", () => {
    assert.deepEqual(
      boardWhenParts({
        deliveryDate: "2026-12-18",
        deliveryTime: "07:00",
        todayYmd: "2026-12-17",
        selectedDayYmd: "2026-12-18",
        locale: "en",
        labels,
      }),
      { day: "", time: "07:00" },
    );
  });
});

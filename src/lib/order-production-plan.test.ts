import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  EARLY_DELIVERY_HOUR,
  isEarlyMorningDelivery,
  ordersCalendarDayWhere,
  parseDeliveryHour,
  suggestProductionDate,
} from "./order-production-plan";

describe("order production plan", () => {
  it("parses delivery hours and early-morning threshold", () => {
    assert.equal(parseDeliveryHour("07:00"), 7);
    assert.equal(parseDeliveryHour("7h30"), 7);
    assert.equal(parseDeliveryHour("11:00-12:00"), 11);
    assert.equal(EARLY_DELIVERY_HOUR, 10);
    assert.equal(isEarlyMorningDelivery("07:00"), true);
    assert.equal(isEarlyMorningDelivery("10:00"), false);
    assert.equal(isEarlyMorningDelivery("16:00"), false);
  });

  it("suggests previous-day production for early deliveries", () => {
    assert.equal(
      suggestProductionDate({
        deliveryDate: "2026-12-18",
        deliveryTime: "07:00",
      }),
      "2026-12-17",
    );
    assert.equal(
      suggestProductionDate({
        deliveryDate: "2026-12-18",
        deliveryTime: "11:00",
      }),
      "2026-12-18",
    );
    assert.equal(
      suggestProductionDate({
        deliveryDate: "2026-12-18",
        deliveryTime: "07:00",
        productionDate: "2026-12-16",
      }),
      "2026-12-16",
    );
  });

  it("builds work vs delivery calendar filters", () => {
    const delivery = ordersCalendarDayWhere({
      mode: "delivery",
      day: "2026-12-18",
      todayYmd: "2026-12-17",
    });
    assert.deepEqual(delivery, { deliveryDate: "2026-12-18" });

    const work = ordersCalendarDayWhere({
      mode: "work",
      day: "2026-12-17",
      todayYmd: "2026-12-17",
    });
    assert.ok(work.OR);
    assert.ok(
      Array.isArray(work.OR) &&
        work.OR.some(
          (clause) =>
            clause &&
            typeof clause === "object" &&
            "productionDate" in clause &&
            clause.productionDate === "2026-12-17",
        ),
    );
  });
});

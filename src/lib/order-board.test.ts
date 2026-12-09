import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  boardStageWhere,
  orderBoardStage,
} from "./order-board";

describe("order board stage", () => {
  it("maps studio and shop statuses", () => {
    assert.equal(
      orderBoardStage({
        source: "studio",
        status: "new",
        fulfillment: "delivery",
        acknowledgedAt: null,
      }),
      "new",
    );
    assert.equal(
      orderBoardStage({
        source: "studio",
        status: "new",
        fulfillment: "delivery",
        acknowledgedAt: new Date(),
      }),
      "waiting",
    );
    assert.equal(
      orderBoardStage({
        source: "shop",
        status: "preparing",
        fulfillment: "delivery",
      }),
      "making",
    );
    assert.equal(
      orderBoardStage({
        source: "shop",
        status: "ready_for_pickup",
        fulfillment: "pickup",
      }),
      "ready",
    );
  });

  it("builds SQL filters for board chips", () => {
    assert.deepEqual(boardStageWhere("cancelled"), {
      status: { in: ["cancelled", "exception"] },
    });
    assert.deepEqual(boardStageWhere("making"), {
      OR: [
        { source: "studio", status: "making" },
        { source: { not: "studio" }, status: "preparing" },
      ],
    });
    const waiting = boardStageWhere("waiting");
    assert.ok(waiting.AND);
    assert.equal(
      Array.isArray(waiting.AND) && waiting.AND[1]?.acknowledgedAt
        ? "ok"
        : "bad",
      "ok",
    );
  });
});

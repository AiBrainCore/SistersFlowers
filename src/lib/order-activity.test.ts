import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  activityStatusLabel,
  buildOrderActivityFeed,
  diffOrderFields,
  displayActor,
  summarizeFieldChanges,
} from "./order-activity";

describe("order activity diffs", () => {
  it("records only changed fields", () => {
    const changes = diffOrderFields(
      { deliveryTime: "08:00", address: "A", phone: "1" },
      { deliveryTime: "07:00", address: "A", phone: "1" },
      ["deliveryTime", "address", "phone"],
    );
    assert.equal(changes.length, 1);
    assert.equal(changes[0].field, "deliveryTime");
    assert.equal(changes[0].from, "08:00");
    assert.equal(changes[0].to, "07:00");
  });

  it("summarizes field names", () => {
    assert.equal(
      summarizeFieldChanges([
        { field: "a", from: "1", to: "2" },
        { field: "b", from: "1", to: "2" },
      ]),
      "a, b",
    );
  });
});

describe("order activity display", () => {
  it("hides staff cuid from actor strings", () => {
    assert.equal(displayActor("staff:cmxegd8hi000ddwr0wb2fu6o7:Tinh"), "Tinh");
    assert.equal(displayActor("staff:Albert"), "Albert");
    assert.equal(displayActor("system"), "SYSTEM");
  });

  it("maps studio new to Waiting for board-aware labels", () => {
    assert.equal(
      activityStatusLabel("new", { source: "studio" }),
      "Waiting",
    );
    assert.equal(
      activityStatusLabel("making", { source: "studio" }),
      "Making",
    );
    assert.equal(
      activityStatusLabel("preparing", { source: "shop", locale: "vi" }),
      "Đang làm",
    );
  });

  it("builds unified feed without New→New noise", () => {
    const events = buildOrderActivityFeed({
      source: "studio",
      audit: [
        {
          id: "a1",
          createdAt: new Date("2026-12-17T08:00:00Z"),
          action: "order.update",
          summary: "Edited deliveryTime · DL-1",
          staffName: "Meo",
          role: "owner",
          meta: {
            changes: [
              { field: "deliveryTime", from: "08:00", to: "07:00" },
            ],
          },
        },
      ],
      history: [
        {
          id: "h1",
          createdAt: new Date("2026-12-17T08:00:01Z"),
          fromStatus: "new",
          toStatus: "new",
          note: "details edited · payment:deposit",
          actor: "staff:cmx:Meo",
        },
        {
          id: "h2",
          createdAt: new Date("2026-12-17T04:00:00Z"),
          fromStatus: null,
          toStatus: "new",
          note: "Order created",
          actor: "staff:cmx:Tinh",
        },
      ],
    });
    assert.equal(events.some((e) => e.id.startsWith("hist:h1")), false);
    assert.equal(events.some((e) => e.id.startsWith("hist:h2")), true);
    const edit = events.find((e) => e.id === "audit:a1");
    assert.ok(edit);
    assert.equal(edit?.changes?.[0]?.to, "07:00");
  });

  it("does not repeat a status change already written to the audit log", () => {
    const at = new Date("2026-12-20T08:21:16Z");
    const events = buildOrderActivityFeed({
      source: "shop",
      audit: [
        {
          id: "a-status",
          createdAt: at,
          action: "order.status",
          summary: "Status preparing → delivered",
          staffName: null,
          meta: { from: "preparing", to: "delivered" },
        },
      ],
      history: [
        {
          id: "h-status",
          createdAt: at,
          fromStatus: "preparing",
          toStatus: "delivered",
          note: "Admin cleanup",
          actor: "system",
        },
      ],
    });
    assert.equal(events.length, 1);
    assert.equal(events[0]?.toStatus, "delivered");
  });
});

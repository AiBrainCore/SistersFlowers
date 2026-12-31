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

  it("never sends a newly received current/future order to a previous day", () => {
    const sameDay = new Date("2026-12-31T09:00:00+07:00");
    const overnight = new Date("2027-01-01T00:05:00+07:00");
    assert.equal(suggestProductionDate({createdAt:sameDay,deliveryDate:"2026-12-31",deliveryTime:"09:30"}),"2026-12-31");
    assert.equal(suggestProductionDate({createdAt:sameDay,deliveryDate:"2027-01-01",deliveryTime:"07:00"}),"2026-12-31");
    assert.equal(suggestProductionDate({createdAt:overnight,deliveryDate:"2027-01-01",deliveryTime:"08:00"}),"2027-01-01");
    assert.equal(suggestProductionDate({createdAt:sameDay,deliveryDate:"2026-12-31",deliveryTime:"09:30",productionDate:"2026-12-30"}),"2026-12-31");
    assert.equal(suggestProductionDate({createdAt:sameDay,deliveryDate:"2027-01-02",deliveryTime:"08:00",productionDate:"2027-01-01"}),"2027-01-01");
    assert.equal(suggestProductionDate({createdAt:sameDay,deliveryDate:"2026-12-30",deliveryTime:"08:00",productionDate:"2026-12-29"}),"2026-12-29");
  });

  it("limits legacy early deliveries to orders received before the delivery day",()=>{
    const where=ordersCalendarDayWhere({mode:"work",day:"2026-12-31",todayYmd:"2026-12-31"});
    const json=JSON.stringify(where);
    assert.ok(json.includes('"gte":"2026-12-30T17:00:00.000Z"'));
    assert.ok(json.includes('"lt":"2026-12-31T17:00:00.000Z"'));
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

const localTestDb=/^postgres(?:ql)?:\/\/[^/]+@(?:127\.0\.0\.1|localhost):\d+\/sf_(?:ci|ivory_test)(?:\?|$)/.test(process.env.DATABASE_URL||"");
it("queries the actual work calendar without duplicating legacy morning orders",{skip:!localTestDb},async()=>{
  const {prisma}=await import("@/lib/db");
  const {randomUUID}=await import("node:crypto");
  const prefix="prod-plan-"+randomUUID();
  const common={locale:"en",customerName:"Test",phone:"—",zone:"test",address:"test",subtotal:0,deliveryTotal:0,deliveryDate:"2027-01-01",deliveryTime:"09:30"};
  try{
    await prisma.order.createMany({data:[
      {...common,reference:prefix+"-advance",createdAt:new Date("2026-12-31T15:00:00+07:00")},
      {...common,reference:prefix+"-same",createdAt:new Date("2027-01-01T09:00:00+07:00")},
      {...common,reference:prefix+"-late",deliveryTime:"12:30",createdAt:new Date("2026-12-31T15:00:00+07:00")},
      {...common,reference:prefix+"-corrected",createdAt:new Date("2027-01-01T09:00:00+07:00"),productionDate:"2027-01-01"},
    ]});
    async function work(day:string){
      const found=await prisma.order.findMany({where:{reference:{startsWith:prefix},...ordersCalendarDayWhere({mode:"work",day,todayYmd:"2027-01-01"})},select:{reference:true}});
      return found.map(x=>x.reference.slice(prefix.length)).sort();
    }
    assert.deepEqual(await work("2026-12-31"),["-advance"]);
    assert.deepEqual(await work("2027-01-01"),["-corrected","-late","-same"]);
  } finally { await prisma.order.deleteMany({where:{reference:{startsWith:prefix}}}); }
});

it("repairs only active orders matching the old same-day-early assignment",{skip:!localTestDb},async()=>{
  const {prisma}=await import("@/lib/db");
  const {randomUUID}=await import("node:crypto");
  const {readFileSync}=await import("node:fs");
  const prefix="prod-migration-"+randomUUID();
  const common={locale:"en",customerName:"Test",phone:"—",zone:"test",address:"test",subtotal:0,deliveryTotal:0,deliveryDate:"2027-01-01",deliveryTime:"09:30",createdAt:new Date("2027-01-01T09:00:00+07:00"),productionDate:"2026-12-31"};
  // Roll back the fixture transaction instead of deleting completed records:
  // the production financial-history guard must remain enabled.
  const rollback=new Error("rollback isolated migration fixture");
  await assert.rejects(prisma.$transaction(async tx => {
    await tx.order.createMany({data:[
      {...common,reference:prefix+"-wrong",status:"confirmed"},
      {...common,reference:prefix+"-studio",source:"studio",status:"making"},
      {...common,reference:prefix+"-completed",status:"completed"},
      {...common,reference:prefix+"-advance",status:"new",createdAt:new Date("2026-12-31T10:00:00+07:00")},
      {...common,reference:prefix+"-override",status:"new",productionDate:"2026-12-30"},
    ]});
    // Execute exactly the migration predicate, scoped to these isolated test records.
    const sql=readFileSync("prisma/migrations/20261231144900_same_day_production/migration.sql","utf8").trim().replace(/;$/,"");
    const changed=await tx.$executeRawUnsafe(sql+' AND "reference" LIKE $1',prefix+"%");
    assert.equal(changed,2);
    const records=await tx.order.findMany({where:{reference:{startsWith:prefix}},select:{reference:true,productionDate:true}});
    const result=Object.fromEntries(records.map(x=>[x.reference.slice(prefix.length),x.productionDate]));
    assert.deepEqual(result,{"-wrong":"2027-01-01","-studio":"2027-01-01","-completed":"2026-12-31","-advance":"2026-12-31","-override":"2026-12-30"});
    throw rollback;
  }), error => error === rollback);
  assert.equal(await prisma.order.count({where:{reference:{startsWith:prefix}}}),0);
});

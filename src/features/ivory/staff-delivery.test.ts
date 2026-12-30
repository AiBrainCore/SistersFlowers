import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveStaffDelivery, staffDeliveryState, staffDeliveryPayload } from "./staff-delivery";
test("the admin never shows unconfirmed Messenger replies as sent",async()=>{
 assert.equal(await resolveStaffDelivery(async()=>true),"accepted");
 assert.equal(await resolveStaffDelivery(async()=>false),"rejected");
 assert.equal(await resolveStaffDelivery(async()=>{throw new Error("timeout")}),"unconfirmed");
 assert.equal(staffDeliveryState(staffDeliveryPayload("pending")),"pending");
 assert.equal(staffDeliveryState({kind:"staff_delivery",status:"other"}),undefined);
 assert.equal(staffDeliveryState(null),undefined);
});

test("staff Graph send distinguishes 4xx rejection, 5xx uncertainty and accepted response",async()=>{
 const {sendIvoryMessengerStaffText}=await import("./outbound");
 const keys=["IVORY_META_VERIFY_TOKEN","IVORY_META_APP_SECRET","IVORY_META_PAGE_TOKEN","IVORY_META_MESSENGER_ENABLED"];
 const old=keys.map(k=>process.env[k]); const original=globalThis.fetch;
 let status=200;let sends=0;
 try{
  for(const k of keys.slice(0,3)) process.env[k]="test";
  process.env.IVORY_META_MESSENGER_ENABLED="true";
  globalThis.fetch=async()=>{sends++;return new Response(null,{status})};
  const send=()=>sendIvoryMessengerStaffText("test","reply");
  assert.equal(await resolveStaffDelivery(send),"accepted");
  status=400;
  assert.equal(await resolveStaffDelivery(send),"rejected");
  status=503;
  assert.equal(await resolveStaffDelivery(send),"unconfirmed");
  assert.equal(sends,3);
 }finally{globalThis.fetch=original;keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]);}
});

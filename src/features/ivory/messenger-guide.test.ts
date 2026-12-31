import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { ivoryGuide, interpretIvoryGuide } from "./guidance";
import { messengerGuideBlocks, ivoryGuidePostbackText } from "./messenger-guide";
import { DANANG_META_PAGE_ID, danangMessengerEvents } from "./meta";
import { guideHref,guideView,GUIDE_STEPS,guideProductHref } from "./catalog-guide";
import { parseCatalogSearchParams } from "@/lib/catalog-query";
test("one native template containing a full-height SF guide link and staff/delivery, five locales",()=>{
 for(const locale of ["vi","en","ru","ko","zh"] as const)for(const menu of ["home","occasion","budget","flower"] as const){
  const guide=ivoryGuide(locale,menu),blocks=messengerGuideBlocks(guide,guide.prompt,locale);
  assert.equal(blocks.length,1);
  const block=blocks[0]!,buttons=block.plainMessage.attachment.payload.buttons;
  assert.equal(buttons.length,3);
  const [first,...rest]=buttons;
  assert.equal(first?.type,"web_url");
  assert.ok(first&&"url" in first);
  const url=new URL(first.url);
  assert.equal(url.origin,"https://sistersflowers.vn");
  assert.equal(url.pathname,"/"+locale+"/ivory-guide");
  assert.equal(url.searchParams.get("city"),"danang");
  assert.equal(url.searchParams.get("guideView"),menu==="home"?"type":menu==="budget"?"price":menu);
  for(const b of rest){assert.ok("payload" in b);const title=ivoryGuidePostbackText(b.payload);assert.ok(title);assert.ok(interpretIvoryGuide(title,locale).canonical);}
  assert.ok(buttons.every(b=>Array.from(b.title).length<=20));
  assert.ok(block.prompt.includes(first.url));
 }
});
test("legacy DN postbacks still work, are deduped, and cannot target DL",()=>{
 const event=(payload:string,timestamp=1770000000000,recipient=DANANG_META_PAGE_ID)=>({sender:{id:"123456"},recipient:{id:recipient},timestamp,postback:{mid:"m1",title:"Untrusted title",payload}});
 const good=event("IVORY_GUIDE_V1:By occasion");
 const data={object:"page",entry:[{id:DANANG_META_PAGE_ID,messaging:[good,good,event("IVORY_GUIDE_V1:By budget",1770000000001),event("IVORY_GUIDE_V1:arbitrary command"),event("IVORY_GUIDE_V1:By flower type",1770000000003,"651380888656320"),{...good,timestamp:undefined}]}]};
 assert.deepEqual(danangMessengerEvents(data).map(x=>x.text),["By occasion","By budget"]);
});
test("guide URL uses the existing seven catalog filters, preserves locale and locks DN",()=>{
 assert.equal(GUIDE_STEPS.length,7);assert.equal(guideView("bad"),"type");
 for(const locale of ["vi","en","ru","ko","zh"] as const){
  const url=new URL(guideHref(locale,{productType:"bouquet",sizes:["mid500"],colors:["red"],accents:["rose"],categories:["birthday"],flowers:["rose","lily"],attrStyles:["romantic"],page:2},"results"),"https://sistersflowers.vn");
  const q=parseCatalogSearchParams(Object.fromEntries(url.searchParams));
  assert.equal(q.productType,"bouquet");assert.deepEqual(q.sizes,["mid500"]);assert.deepEqual(q.colors,["red"]);assert.deepEqual(q.accents,["rose"]);assert.deepEqual(q.categories,["birthday"]);assert.deepEqual(q.flowers,["rose","lily"]);assert.deepEqual(q.attrStyles,["romantic"]);assert.equal(q.page,2);assert.equal(url.searchParams.get("city"),"danang");
  assert.equal(guideProductHref(locale,"bouquet-img-0363"),"/"+locale+"/shop/bouquet-img-0363?store_code=SF-DANANG");
 }
});
test("single template retries only confirmed rejection, fallback retains guide URL",async()=>{
 const {sendIvoryMessengerGuide}=await import("./outbound");
 const keys=["IVORY_META_VERIFY_TOKEN","IVORY_META_APP_SECRET","IVORY_META_PAGE_TOKEN","IVORY_META_MESSENGER_ENABLED"],original=keys.map(k=>process.env[k]),origFetch=globalThis.fetch;
 const messages:Record<string,unknown>[]=[];let statuses=[200];
 try{
 for(const k of keys.slice(0,3))process.env[k]="test";process.env.IVORY_META_MESSENGER_ENABLED="true";
 globalThis.fetch=async(_url,init)=>{messages.push(JSON.parse(String(init?.body)).message);return new Response(null,{status:statuses.shift()??200})};
 const g=ivoryGuide("en");
 assert.equal(await sendIvoryMessengerGuide("test",g,g.prompt,"en",async()=>true),true);assert.equal(messages.length,1);
 messages.length=0;statuses=[400,400,200];assert.equal(await sendIvoryMessengerGuide("test",g,g.prompt,"en",async()=>true),true);assert.equal(messages.length,3);assert.match(String(messages[2]!.text),/sistersflowers.vn\/en\/ivory-guide/);
 messages.length=0;statuses=[500,200];assert.equal(await sendIvoryMessengerGuide("test",g,g.prompt,"en",async()=>true),false);assert.equal(messages.length,1);
 messages.length=0;assert.equal(await sendIvoryMessengerGuide("test",g,g.prompt,"en",async()=>false),true);assert.equal(messages.length,0);
 }finally{globalThis.fetch=origFetch;keys.forEach((k,i)=>original[i]===undefined?delete process.env[k]:process.env[k]=original[i]);}
});

test("welcome uses the lightweight original Ivory portrait in every language, other menus remain text cards",()=>{
 const photo=readFileSync("public/brand/ivory-messenger-welcome.jpg");
 assert.ok(photo.length>0 && photo.length<64*1024);
 assert.deepEqual([...photo.subarray(0,3)],[0xff,0xd8,0xff]);
 for(const locale of ["vi","en","ru","ko","zh"] as const){
  const guide=ivoryGuide(locale);
  const home=messengerGuideBlocks(guide,guide.prompt,locale)[0]!;
  const payload=home.message.attachment.payload;
  assert.equal(payload.template_type,"generic");
  assert.ok("elements" in payload && payload.elements);
  assert.equal(payload.elements[0]?.image_url,"https://sistersflowers.vn/brand/ivory-messenger-welcome.jpg");
  assert.equal(payload.elements[0]?.buttons.length,3);
  const budget=ivoryGuide(locale,"budget");
  assert.equal(messengerGuideBlocks(budget,budget.prompt,locale)[0]!.message.attachment.payload.template_type,"button");
  assert.equal(home.plainMessage.attachment.payload.template_type,"button");
 }
});

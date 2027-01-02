import assert from "node:assert/strict";
import { test } from "node:test";
import { messengerBudget, salesRequest, selectedMessengerCard, salesStaffPayload, salesStaffPostbackText, moreDesignPayload, moreDesignPostbackText, salesCopy } from "./messenger-sales";
import { messengerCatalogMessage, messengerSalesFooter } from "./messenger-catalog";
import { buildIvoryReply } from "./reply";
import { danangMessengerEvents, DANANG_META_PAGE_ID } from "./meta";
import { refineMessengerFollowup } from "./messenger-followup";
import { parseIvorySearch } from "./search";
import { detectIvoryLanguage } from "./language";
import type { Product } from "@/data/products";
import type { IvoryProductCard, IvoryCatalogPayload } from "./types";
const locales = ["vi","en","ru","ko","zh"] as const;
const cards: IvoryProductCard[] = [1,2,3].map(n=>({slug:"rose-"+n,sku:"SF-ROSE-"+n,name:"Rose "+n,priceVnd:600000,priceLabel:"600,000 ₫",imageUrl:"/rose.jpg",href:"/vi/shop/rose-"+n+"?store_code=SF-DANANG&size=md"}));
const prior = {...parseIvorySearch("red rose birthday bouquet under 800k"),city:"danang" as const};
test("VND extraction skips quantities, dates, clock times, SKU digits and house numbers",()=>{
 for (const input of ["giao 10h sáng mai, 2 bó hoa 800k", "deliver tomorrow at 10:00, red roses up to 800,000 VND", "SF-1234 dưới 800k", "800.000đ", "800k"]) assert.equal(messengerBudget(input)?.amount,800000,input);
 for(const input of ["10h sáng mai", "2 bó hoa", "giao 53 Lương Nhữ Hộc", "SF-2026", "31/12/2026", "10:30"])assert.equal(messengerBudget(input),undefined,input);
 assert.equal(messengerBudget("1,2 triệu")?.amount,1200000);
 assert.equal(messengerBudget("1.2m")?.amount,1200000);
 assert.equal(messengerBudget("1 000 000 VND")?.amount,1000000);
 assert.equal(messengerBudget("khoảng 800k")?.mode,"about");
});
test("combined catalog and timing in five languages",()=>{
 for(const msg of ["Hoa hồng đỏ sinh nhật dưới 800k, giao 10h sáng mai","Red roses for a birthday, deliver tomorrow at 10am, under 800k","Красные розы на день рождения, доставка завтра, до 800k","생일 빨간 장미, 내일 배송, 800k 이하","生日红色玫瑰，明天配送，800k以下"]){
   const r=salesRequest(msg);
   assert.equal(r.request.budgetMaxVnd,800000,msg);
   assert.equal(r.catalog,true,msg);
   assert.equal(r.timing,true,msg);
   assert.equal(r.request.flower,"rose",msg);assert.equal(r.request.color,"red",msg);assert.equal(r.request.occasion,"birthday",msg);
 }
 const r=salesRequest("hoa hồng đỏ sinh nhật dưới 800k, giao 10h sáng mai");
 assert.equal(r.request.flower,"rose");assert.equal(r.request.color,"red");assert.equal(r.request.occasion,"birthday");
 const fee=salesRequest("phí giao hàng 50k?",prior,cards);assert.equal(fee.catalog,false);
});
test("first order request asks for occasion and budget, instead of arbitrary catalog results",async()=>{
 for(const [locale,text] of [["vi","E muốn đặt hoa"],["en","I want to order flowers"],["ru","Хочу заказать цветы"],["ko","꽃 주문하고 싶어요"],["zh","我想订花"]] as const){
   const r=await buildIvoryReply({city:"danang",locale,text,lockedCity:true});
   assert.equal(r.payload?.kind,"guide",text);assert.equal(r.body,salesCopy[locale].ask,text);
 }
 assert.equal(detectIvoryLanguage("E muon dat hoa","en").locale,"vi");
});
test("changes preserve prior filters and explicit new purchases do not inherit them",()=>{
 const change=salesRequest("đổi sang màu trắng",prior,cards);
 assert.equal(change.request.color,"white");assert.equal(change.request.flower,"rose");assert.equal(change.request.occasion,"birthday");assert.equal(change.request.budgetMaxVnd,800000);
 const next=salesRequest("500k",prior,cards);assert.equal(next.request.budgetMaxVnd,500000);assert.equal(next.request.flower,"rose");
 assert.equal(salesRequest("white lilies",prior,cards).request.occasion,undefined);
 const s=salesRequest("Mình thích mẫu thứ hai, bó to hơn",prior,cards);
 assert.equal(s.selected?.sku,cards[1]!.sku);
 const refined=refineMessengerFollowup(s.request,prior,[s.selected!],"danang");
 assert.equal(refined?.request.sku,cards[1]!.sku);assert.equal(refined?.request.size,"lg");
 assert.equal(selectedMessengerCard("second",cards)?.sku,cards[1]!.sku);
 assert.equal(salesRequest("giao thứ hai",prior,cards).selected,undefined);
 assert.equal(salesRequest("second", {...prior,city:"dalat"},cards).selected,undefined);
});
test("cards keep real priced links, selected SKU/size staff action, and localized edit/more controls",()=>{
 for(const locale of locales){
 const p:IvoryCatalogPayload={kind:"catalog",intro:"Flowers",exact:cards,alternatives:[],viewAllHref:"/"+locale+"/shop?city=danang&max=800000",viewAllLabel:"View all",viewProductLabel:"View",sales:{filterHref:"/"+locale+"/ivory-guide?city=danang&max=800000",timing:true}};
 const m=messengerCatalogMessage(p)!;const e=m.attachment.payload.elements![1]!;
 assert.equal(e.title,"2. Rose 2");assert.equal(e.buttons.length,2);
 assert.equal(e.buttons[0]!.title,salesCopy[locale].order);
 assert.match(e.buttons[0]!.url!,/store_code=SF-DANANG&size=md/);
 assert.match(messengerSalesFooter(p)?.attachment.payload.buttons[1]?.url ?? "",/ivory-guide\?city=danang&max=800000/);
 const staff=e.buttons[1]!;
 assert.ok("payload" in staff);assert.match(salesStaffPostbackText(staff.payload)!,/SF-ROSE-2 · MD/);
 assert.ok(e.buttons.every(b=>Array.from(b.title).length<=20));
 assert.equal(messengerSalesFooter(p)?.attachment.payload.buttons.length,3);
 assert.ok(moreDesignPostbackText(moreDesignPayload(locale)));
 }
 assert.equal(salesStaffPostbackText("IVORY_STAFF_V1:vi:SF-ROSE-2:fake"),undefined);
 const p=salesStaffPayload("vi",cards[1]!)!;
 const event={sender:{id:"123"},recipient:{id:DANANG_META_PAGE_ID},timestamp:1790000000000,postback:{mid:"x",payload:p}};
 const data={object:"page",entry:[{id:DANANG_META_PAGE_ID,messaging:[event,event,{...event,recipient:{id:"651380888656320"}}]}]};
 assert.deepEqual(danangMessengerEvents(data).map(x=>x.text),["Gặp nhân viên · SF-ROSE-2 · MD"]);
});


test("complete reply pipeline uses actual offered prices and selected design, not arbitrary search results", async()=>{
 const products:Product[]=cards.map((card,i)=>({
   slug:card.slug,sku:card.sku,price:600000,image:card.imageUrl,accent:"red",
   names:{en:"Red Rose Bouquet "+(i+1),vi:"Bó hoa hồng đỏ "+(i+1)},tags:{en:"",vi:""},blurb:{en:"",vi:""},story:{en:"",vi:""},
   published:true,productType:"bouquet",sizePrices:{sm:450000,md:600000,lg:750000},
   categories:[{id:"birthday",slug:"birthday",nameEn:"Birthday",nameVi:"Sinh nhật",sortOrder:1}],
 }));
 products.push({...products[0]!,slug:"pink",sku:"SF-PINK",accent:"pink",names:{en:"Pink Rose",vi:"Hoa hồng màu hồng"}});
 products.push({...products[0]!,slug:"over",sku:"SF-OVER",price:900000,sizePrices:{sm:900000,md:1100000,lg:1400000}});
 const loadCatalog=async (city:string)=>{assert.equal(city,"danang");return products;};
 for(const [locale,text] of [["vi","hoa hồng đỏ sinh nhật dưới 800k, giao 10h sáng mai"],["en","red roses birthday under 800k deliver tomorrow at 10am"],["ru","Красные розы на день рождения, доставка завтра, до 800k"],["ko","생일 빨간 장미, 내일 배송, 800k 이하"],["zh","生日红色玫瑰，明天配送，800k以下"]] as const){
   const r=await buildIvoryReply({locale,city:"danang",lockedCity:true,text,loadCatalog});
   assert.equal(r.payload?.kind,"catalog",text);
   if(r.payload?.kind!=="catalog")throw Error("no catalog");
   assert.equal(r.payload.exact.length,3,text);
   assert.ok(r.payload.exact.every(c=>c.priceVnd<=800000 && c.href.includes("SF-DANANG")));
   assert.ok(r.body.includes(salesCopy[locale].timing),text);
   assert.equal(r.payload.sales?.timing,true);
   const next=await buildIvoryReply({locale,city:"danang",lockedCity:true,text:locale==="vi"?"Mình thích mẫu thứ hai":"second",previousSearch:r.payload.search,previousCards:r.payload.exact,loadCatalog});
   assert.equal(next.payload?.kind,"catalog");
   if(next.payload?.kind!=="catalog")throw Error("no catalog");
   assert.equal(next.payload.exact.length,3);
   const sku=r.payload.exact[1]?.sku;assert.ok(next.payload.exact.every(c=>c.sku===sku));
   assert.deepEqual(next.payload.exact.map(c=>c.priceVnd),[450000,600000,750000]);
   assert.ok(next.payload.sales?.filterHref.includes("max=800000"));
 }
});

test("native sales send checks staff ownership before each message, notifies timing, never retries ambiguous responses",async()=>{
 const {sendIvoryMessengerCatalog}=await import("./outbound");
 const keys=["IVORY_META_VERIFY_TOKEN","IVORY_META_APP_SECRET","IVORY_META_PAGE_TOKEN","IVORY_META_MESSENGER_ENABLED"];
 const old=keys.map(k=>process.env[k]),originalFetch=globalThis.fetch;
 const msgs:unknown[]=[];
 const p:IvoryCatalogPayload={kind:"catalog",intro:"Florist confirms requested time.",exact:cards,alternatives:[],viewAllHref:"/vi/shop?city=danang",viewAllLabel:"All",viewProductLabel:"View",sales:{filterHref:"/vi/ivory-guide?city=danang",timing:true}};
 try {
 for(const key of keys.slice(0,3))process.env[key]="test";
 process.env.IVORY_META_MESSENGER_ENABLED="true";
 let statuses=[200,200,200];
 globalThis.fetch=async(_url,init)=>{msgs.push(JSON.parse(String(init?.body)).message);return new Response(null,{status:statuses.shift()??200})};
 assert.equal(await sendIvoryMessengerCatalog("test",p),true);assert.equal(msgs.length,3);assert.deepEqual(msgs[0],{text:p.intro});
 msgs.length=0;statuses=[200,200];let count=0;
 assert.equal(await sendIvoryMessengerCatalog("test",p,async()=>++count===1),true);assert.equal(msgs.length,1);
 msgs.length=0;statuses=[200,500,200];
 assert.equal(await sendIvoryMessengerCatalog("test",p),false);assert.equal(msgs.length,2);
 }finally {globalThis.fetch=originalFetch;keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]);}
});


test("web Ivory answers a combined shopping + delivery request with real filtered cards, not just fees", async () => {
  const product: Product = {
    slug: "red-birthday", sku: "SF-WEB-RED", price: 450000, image: "/rose.jpg", accent: "red",
    names:{en:"Red Rose Birthday Bouquet",vi:"Bó hoa hồng đỏ sinh nhật"},
    tags:{en:"",vi:""},blurb:{en:"",vi:""},story:{en:"",vi:""},
    published:true,productType:"bouquet",sizePrices:{sm:450000,md:650000,lg:780000},
    categories:[{id:"birthday",slug:"birthday",nameEn:"Birthday",nameVi:"Sinh nhật",sortOrder:1}],
  };
  const pink: Product = {...product,slug:"pink",sku:"SF-PINK",accent:"pink",names:{en:"Pink Rose Birthday Bouquet",vi:"Bó hoa hồng màu hồng sinh nhật"}};
  const over: Product = {...product,slug:"over",sku:"SF-OVER",price:900000,sizePrices:{sm:900000,md:1100000,lg:1400000}};
  for (const [locale,text] of [
    ["vi","Mình muốn bó hoa hồng đỏ sinh nhật khoảng 800.000đ, giao ở Đà Nẵng hôm nay."],
    ["en","Red rose birthday bouquet around 800k, deliver today in Da Nang"],
    ["ru","Красные розы на день рождения, доставка завтра, до 800k"],
    ["ko","생일 빨간 장미, 내일 배송, 800k 이하"],
    ["zh","生日红色玫瑰，明天配送，800k以下"]
  ] as const) {
    const r = await buildIvoryReply({locale,city:"danang",text,absoluteLinks:false,loadCatalog:async city=>{assert.equal(city,"danang");return [product,pink,over];}});
    assert.equal(r.intent,"catalog",text);
    assert.equal(r.payload?.kind,"catalog",text);
    if (r.payload?.kind !== "catalog") throw Error("no catalog");
    assert.deepEqual(r.payload.exact.map(c=>c.sku),["SF-WEB-RED"],text);
    assert.ok(r.payload.exact[0]!.priceVnd <= 800000);
    assert.match(r.payload.exact[0]!.href,/store_code=SF-DANANG&size=/);
    assert.match(r.payload.viewAllHref,/city=danang/);
    assert.equal(r.payload.search?.flower,"rose");
    assert.equal(r.payload.search?.color,"red");
    assert.equal(r.payload.search?.occasion,"birthday");
    assert.equal(r.payload.search?.budgetMaxVnd,800000);
    assert.ok(r.body.includes(salesCopy[locale].timing),text);
  }
  const otherCity = await buildIvoryReply({locale:"vi",city:"danang",text:"Bó hoa hồng đỏ sinh nhật 800k ở Đà Lạt",absoluteLinks:false,loadCatalog:async city=>{assert.equal(city,"dalat");return [product];}});
  assert.equal(otherCity.payload?.kind,"catalog");
  if (otherCity.payload?.kind !== "catalog") throw Error("no catalog");
  assert.equal(otherCity.payload.exact.length,1);
  assert.ok(otherCity.payload.exact.every(card=>card.href.includes("store_code=SF-DALAT")));
  assert.match(otherCity.payload.viewAllHref,/city=dalat/);
  const followup = salesRequest("500k",{...prior,city:"dalat"},[],"dalat");
  assert.equal(followup.request.flower,"rose");
  assert.equal(followup.request.budgetMaxVnd,500000);
  assert.equal(salesRequest("phí giao hàng 50k?",prior,cards).feeOnly,true);
});

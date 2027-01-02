import assert from "node:assert/strict";
import { test } from "node:test";
import type { Product } from "@/data/products";
import type { AddonPublic } from "@/lib/addons";
import { buildIvoryReply } from "./reply";
import { canonicalProductUrl, catalogImageKey, productReference, purchaseCopy, parseRequestedSize, purchaseSelectPayload, purchaseSelectPostbackText } from "./purchase";
import { detectIvoryLanguage } from "./language";
import { matchVisiblePhoto } from "./photo-match";
import { danangMessengerEvents, DANANG_META_PAGE_ID } from "./meta";
import type { IvoryCatalogPayload, IvoryCity } from "./types";
import { randomUUID } from "node:crypto";
import { webMessageExternalId } from "./web-idempotency";

const products:Product[]=[
  {slug:"white-lily",sku:"SF-1001",price:400000,image:"/flowers/lily.jpg",accent:"white",names:{en:"White lily bouquet",vi:"Bó hoa ly trắng",ru:"Белые лилии",ko:"흰 백합",zh:"白百合"},tags:{en:"",vi:""},blurb:{en:"",vi:""},story:{en:"",vi:""},published:true,productType:"bouquet",sizePrices:{sm:400000,md:650000,lg:900000}},
  {slug:"red-rose",sku:"SF-1002",price:500000,image:"/flowers/rose.jpg",accent:"red",names:{en:"Red rose bouquet",vi:"Bó hoa hồng đỏ"},tags:{en:"",vi:""},blurb:{en:"",vi:""},story:{en:"",vi:""},published:true,productType:"bouquet",sizePrices:{sm:500000,lg:1100000}},
  {slug:"basket",sku:"SF-1003",price:800000,image:"/flowers/basket.jpg",accent:"pink",names:{en:"Flower basket",vi:"Giỏ hoa"},tags:{en:"",vi:""},blurb:{en:"",vi:""},story:{en:"",vi:""},published:true,productType:"flower-basket"},
];
const addons:AddonPublic[]=[{id:"card",slug:"handwritten-card",kind:"extra",nameEn:"Handwritten card",nameVi:"Thiệp viết tay",descriptionEn:"",descriptionVi:"",price:30000,image:"",requiresNote:true,partnerName:"",partnerCategory:"",commissionPercent:0,validityDays:90,sortOrder:1}];
const base={city:"danang" as const,loadCatalog:async()=>products,loadAddons:async()=>addons};
function catalog(reply:Awaited<ReturnType<typeof buildIvoryReply>>):IvoryCatalogPayload{
 assert.equal(reply.payload?.kind,"catalog");
 if(reply.payload?.kind!=="catalog")throw Error("missing catalog");
 return reply.payload;
}
const examples=[
 ["vi","Mình muốn hoa trắng","Mình chọn SF-1001","Vừa","Có, thêm thiệp","Giao tận nơi","Ngày mai lúc 10 giờ"],
 ["en","I want white flowers","I want SF-1001","Medium","Yes, add a card","Delivery","Tomorrow at 10am"],
 ["ru","Хочу белые цветы","Хочу SF-1001","Средний","Да, открытку","Доставка","Завтра в 10 часов"],
 ["ko","흰 꽃을 원해요","SF-1001 원해요","미디엄","네, 카드 추가","배송","내일 10시"],
 ["zh","我想要白色鲜花","我想要 SF-1001","中号","好，加贺卡","配送","明天10点"],
] as const;

test("five languages keep discovery separate from an exact product and progress without re-asking known details",async()=>{
 for(const [locale,discovery,exact,size,extra,method,date] of examples){
  const c=purchaseCopy[locale];
  let p=catalog(await buildIvoryReply({...base,locale,text:discovery}));
  assert.equal(p.purchase,undefined,locale);
  assert.equal(p.search?.color,"white");
  assert.deepEqual(p.exact.map(x=>x.sku),["SF-1001"]);
  const reply=async(text:string)=>catalog(await buildIvoryReply({...base,locale,text,previousSearch:p.search,previousPurchase:p.purchase,previousCards:p.exact}));
  p=await reply(exact);
  assert.equal(p.purchase?.stage,"size");
  assert.equal(p.exact.length,3);
  assert.ok(p.exact.every(x=>x.sku==="SF-1001"));
  assert.deepEqual(p.exact.map(x=>x.priceVnd),[400000,650000,900000]);
  assert.ok(p.intro.includes(c.fuller));
  p=await reply(size);
  assert.equal(p.purchase?.stage,"addons",locale);
  assert.equal(p.purchase?.size,"md");
  assert.equal(p.exact[0]?.priceVnd,650000);
  assert.ok(p.intro.includes("30")&&p.intro.includes(c.note));
  p=await reply(extra);
  assert.equal(p.purchase?.stage,"method",locale);
  assert.equal(p.intro.includes(c.note),false);
  p=await reply(method);
  assert.equal(p.purchase?.stage,"date",locale);
  assert.equal(p.purchase?.method,"delivery");
  assert.ok(p.intro.includes(c.fee));
  p=await reply(date);
  assert.equal(p.purchase?.stage,"checkout",locale);
  assert.ok(p.intro.includes(c.ready)&&p.intro.includes(c.timing));
  assert.ok(p.intro.includes(c.date)===false);
  assert.match(p.exact[0]!.href,/store_code=SF-DANANG&size=md/);
 }
});

test("a pasted first-party URL/SKU/image validates the product, city and real size",async()=>{
 const url="https://sistersflowers.vn/vi/shop/white-lily?store_code=SF-DALAT&size=md";
 const p=catalog(await buildIvoryReply({...base,locale:"en",text:url,loadCatalog:async city=>{assert.equal(city,"dalat");return products}}));
 assert.equal(p.purchase?.city,"dalat");assert.equal(p.purchase?.size,"md");
 assert.match(p.exact[0]!.href,/store_code=SF-DALAT&size=md/);
 const linked=catalog(await buildIvoryReply({...base,locale:"en",text:"I'd like this bouquet",pageProduct:url}));
 assert.equal(linked.purchase?.sku,"SF-1001");
 const discovery=catalog(await buildIvoryReply({...base,locale:"en",text:"white flowers",pageProduct:url}));
 assert.equal(discovery.purchase,undefined);
 assert.equal(discovery.search?.color,"white");
 const image=catalog(await buildIvoryReply({...base,locale:"en",text:"https://sistersflowers.vn/flowers/lily.jpg"}));
 assert.equal(image.purchase?.sku,"SF-1001");
 assert.equal(image.purchase?.size,undefined);
 assert.equal(canonicalProductUrl("https://sistersflowers.vn.evil.test/vi/shop/white-lily"),undefined);
 assert.equal(canonicalProductUrl("https://sistersflowers.vn/vi/shop/white-lily?store_code=SF-DANANG&city=dalat"),undefined);
 assert.equal(catalogImageKey("https://evil.test/flowers/lily.jpg"),undefined);
 assert.ok(productReference("SF-1001 or SF-1002").ambiguous);
 const blocked=await buildIvoryReply({...base,locale:"en",text:url,lockedCity:true,loadCatalog:async()=>{throw Error("must not load other city")}});
 assert.notEqual(blocked.payload?.kind,"catalog");
 const wrong=await buildIvoryReply({...base,locale:"en",text:"https://sistersflowers.vn/en/shop/white-lily SF-1002"});
 assert.equal(wrong.payload?.kind,"guide");
});

test("fixed-size and unavailable tiers are never invented; explicit budget respected",async()=>{
 const fixed=catalog(await buildIvoryReply({...base,locale:"en",text:"SF-1003"}));
 assert.equal(fixed.purchase?.stage,"addons");
 assert.equal(fixed.exact.length,1); assert.equal(fixed.exact[0]?.priceVnd,800000);
 const sized=catalog(await buildIvoryReply({...base,locale:"en",text:"SF-1002 medium"}));
 assert.equal(sized.purchase?.stage,"size");
 assert.deepEqual(sized.exact.map(x=>x.priceVnd),[500000,1100000]);
 assert.ok(sized.intro.includes(purchaseCopy.en.notSize));
 const budget=catalog(await buildIvoryReply({...base,locale:"en",text:"SF-1001 under 700,000 VND"}));
 assert.equal(budget.purchase?.stage,"size");
 assert.deepEqual(budget.exact.map(x=>x.priceVnd),[400000,650000,900000]);
 assert.match(budget.exact[2]!.priceLabel,/Above budget/);
 assert.ok(!budget.purchase?.size);
 const low=catalog(await buildIvoryReply({...base,locale:"en",text:"SF-1001 under 100k"}));
 assert.ok(low.intro.includes(purchaseCopy.en.overBudget));
 assert.ok(low.exact.every(x=>x.sku==="SF-1001"));
});

test("photo-only events are accepted only on the intended page, deduplicated, and answered honestly",async()=>{
 const event={sender:{id:"2345"},recipient:{id:DANANG_META_PAGE_ID},message:{mid:"photo-1",attachments:[{type:"image",payload:{url:"https://cdn.example.test/private.jpg"}}]}};
 const events=danangMessengerEvents({object:"page",entry:[{id:DANANG_META_PAGE_ID,messaging:[event,event,{...event,recipient:{id:"wrong"}}]}]});
 assert.deepEqual(events,[{sender:"2345",mid:"photo-1",text:"",photo:true}]);
 const result=await buildIvoryReply({...base,locale:"en",text:"",photo:true,loadCatalog:async()=>{throw Error("no speculative catalogue lookup")}});
 assert.equal(result.body,purchaseCopy.en.photo);
 assert.equal(result.payload?.kind,"guide");
 const exact=catalog(await buildIvoryReply({...base,locale:"en",photo:true,text:"SF-1001"}));
 assert.equal(exact.purchase?.sku,"SF-1001");
 const ambiguous=await buildIvoryReply({...base,locale:"en",text:"https://sistersflowers.vn/flowers/lily.jpg",loadCatalog:async()=>[...products,{...products[1]!,image:products[0]!.image}]});
 assert.equal(ambiguous.body,purchaseCopy.en.identify);
 const payload=purchaseSelectPayload(exact.exact[1]!)!;
 assert.equal(purchaseSelectPostbackText(payload),"SF-1001 md");
 assert.equal(purchaseSelectPostbackText("IVORY_SELECT_V1:SF-1001:xl"),undefined);
});

test("natural flower-only discovery and language keep their actual filters",async()=>{
 const p=catalog(await buildIvoryReply({...base,locale:"vi",text:"hoa ly trắng"}));
 assert.equal(p.search?.flower,"lily");
 assert.equal(p.search?.color,"white");
 assert.deepEqual(p.exact.map(x=>x.sku),["SF-1001"]);
 assert.equal(detectIvoryLanguage("white lilies","vi").locale,"en");
 assert.equal(parseRequestedSize("SF-1001 MD"),"md");
});

test("an explicitly new flower request resets the selected design even with delivery timing; optional extras can be skipped",async()=>{
 const selected=catalog(await buildIvoryReply({...base,locale:"en",text:"SF-1001 medium"}));
 assert.equal(selected.purchase?.stage,"addons");
 const newDesign=catalog(await buildIvoryReply({...base,locale:"en",text:"Red roses delivered tomorrow at 10am",previousSearch:selected.search,previousPurchase:selected.purchase,previousCards:selected.exact}));
 assert.equal(newDesign.purchase,undefined);
 assert.deepEqual(newDesign.exact.map(c=>c.sku),["SF-1002"]);
 const rush=catalog(await buildIvoryReply({...base,locale:"en",text:"Delivery tomorrow at 10am",previousSearch:selected.search,previousPurchase:selected.purchase,previousCards:selected.exact}));
 assert.equal(rush.purchase?.stage,"checkout");
 assert.equal(rush.purchase?.addonsAnswered,true);
});

test("web photo matching sends no customer bytes, accepts only an unambiguous exact visible image, and selects no size or city",async()=>{
 const originalFetch=globalThis.fetch;
 const bytes=new Uint8Array([255,216,255,217]);
 const good=new File([bytes],"customer-photo.jpg",{type:"image/jpeg"});
 const bad=new File([new Uint8Array([255,216,0,217])],"resized.jpg",{type:"image/jpeg"});
 const a={slug:"white-lily",sku:"SF-1001",href:"/en/shop/white-lily?store_code=SF-DANANG&size=md",imageUrl:"/flowers/lily.jpg"};
 const b={slug:"red-rose",sku:"SF-1002",href:"/en/shop/red-rose?store_code=SF-DALAT&size=lg",imageUrl:"/flowers/rose.jpg"};
 const evil={...a,imageUrl:"https://evil.test/lily.jpg"};
 const seen:string[]=[];
 try {
  globalThis.fetch=async(input,init)=>{
   seen.push(String(input));
   assert.equal(init?.credentials,"omit");
   assert.equal(init?.body,undefined);
   return new Response(bytes,{headers:{"content-type":"image/jpeg","content-length":String(bytes.length)}});
  };
  const link=await matchVisiblePhoto(good,[a,evil]);
  assert.equal(link,"https://sistersflowers.vn/en/shop/white-lily");
  assert.deepEqual(seen,["/flowers/lily.jpg"]);
  assert.equal(await matchVisiblePhoto(bad,[a]),undefined);
  assert.equal(await matchVisiblePhoto(good,[a,b]),undefined);
  globalThis.fetch=async()=>{throw Error("CORS unavailable")};
  assert.equal(await matchVisiblePhoto(good,[a]),undefined);
 }finally{globalThis.fetch=originalFetch}
});

test("pickup at the studio stays in the selected-product flow instead of escalating",async()=>{
 const selected=catalog(await buildIvoryReply({...base,locale:"en",text:"SF-1001 medium"}));
 const p=catalog(await buildIvoryReply({...base,locale:"en",text:"Pickup at the studio tomorrow at 10am",previousSearch:selected.search,previousPurchase:selected.purchase,previousCards:selected.exact}));
 assert.equal(p.purchase?.method,"pickup");
 assert.equal(p.purchase?.stage,"checkout");
 assert.ok(p.intro.includes(purchaseCopy.en.pickup));
});

test("an explicitly accepted above-budget size persists through optional add-ons and delivery",async()=>{
 let p=catalog(await buildIvoryReply({...base,locale:"en",text:"SF-1001 under 700k"}));
 const reply=async(text:string)=>catalog(await buildIvoryReply({...base,locale:"en",text,previousSearch:p.search,previousPurchase:p.purchase,previousCards:p.exact}));
 p=await reply("Large");
 assert.equal(p.purchase?.size,"lg");
 assert.equal(p.purchase?.stage,"addons");
 assert.equal(p.exact[0]?.priceVnd,900000);
 assert.match(p.exact[0]?.priceLabel||"",/Above budget/);
 p=await reply("No thanks");
 assert.equal(p.purchase?.size,"lg");
 assert.equal(p.purchase?.stage,"method");
 assert.equal(p.exact[0]?.priceVnd,900000);
 p=await reply("Delivery tomorrow at 10am");
 assert.equal(p.purchase?.stage,"checkout");
 assert.equal(p.purchase?.size,"lg");
 assert.match(p.exact[0]?.href||"",/store_code=SF-DANANG&size=lg/);
});
test("changing mood after selecting a product starts a real discovery, without reviving the selected SKU",async()=>{
 const selected=catalog(await buildIvoryReply({...base,locale:"en",text:"SF-1001 medium"}));
 const sage:Product={...products[0]!,slug:"sage-design",sku:"SF-SAGE",accent:"sage"};
 const next=catalog(await buildIvoryReply({...base,locale:"en",text:"sage tone",previousSearch:selected.search,previousPurchase:selected.purchase,previousCards:selected.exact,loadCatalog:async()=>[...products,sage]}));
 assert.equal(next.purchase,undefined);
 assert.equal(next.search?.sku,undefined);
 assert.equal(next.search?.accent,"sage");
 assert.deepEqual(next.exact.map(c=>c.sku),["SF-SAGE"]);
 assert.match(next.viewAllHref,/accent=sage/);
});
test("exact product revalidates city and fails honestly if the read is unavailable",async()=>{
 const blocked={...products[0]!,cityStock:[{cityId:"dn",citySlug:"danang",cityNameEn:"Da Nang",cityNameVi:"Đà Nẵng",available:false}]};
 const noStock=await buildIvoryReply({...base,locale:"en",text:"SF-1001",loadCatalog:async()=>[blocked,products[1]!]});
 assert.equal(noStock.payload?.kind,"guide");
 assert.match(noStock.body,/can’t confirm this exact design/i);
 const stages:string[]=[];
 const unavailable=await buildIvoryReply({...base,locale:"en",text:"SF-1001",loadCatalog:async()=>{throw Error("offline")},onTiming:phase=>stages.push(phase)});
 assert.equal(unavailable.payload,undefined);
 assert.doesNotMatch(unavailable.body,/can’t confirm this exact design/i);
 assert.deepEqual(stages,["catalog_read"]);
});
const isTestDb=/^postgres(?:ql)?:\/\/[^/]+@(?:127\.0\.0\.1|localhost):\d+\/sf_(?:ci|ivory_test)(?:\?|$)/.test(process.env.DATABASE_URL||"");
test("selected SKU, canonical URL/image and city block use the real compact Postgres reader",{skip:!isTestDb},async()=>{
 const {prisma}=await import("@/lib/db");
 const key=randomUUID().slice(0,8).toUpperCase(), slug="ivory-exact-"+key.toLowerCase(), sku="SF-EXACT-"+key;
 const citySlug=("ivory-exact-city-"+key.toLowerCase()) as IvoryCity;
 let cityId:string|undefined,productId:string|undefined;
 try{
  const city=await prisma.city.create({data:{slug:citySlug,nameEn:"Test",nameVi:"Test",status:"open"}});
  cityId=city.id;
  const product=await prisma.product.create({data:{sku,slug,price:450000,priceSm:450000,priceMd:700000,priceLg:1000000,image:"/flowers/"+slug+".jpg",productType:"bouquet",accent:"red",nameEn:"Selected design",nameVi:"Mẫu hoa",tagEn:"",tagVi:"",blurbEn:"",blurbVi:"",storyEn:"",storyVi:"",published:true}});
  productId=product.id;
  const phases:string[]=[];
  const exact=catalog(await buildIvoryReply({locale:"en",city:citySlug,text:sku,loadAddons:async()=>[],onTiming:phase=>phases.push(phase)}));
  assert.equal(exact.purchase?.sku,sku);
  assert.deepEqual(exact.exact.map(c=>c.priceVnd),[450000,700000,1000000]);
  assert.deepEqual(phases,["catalog_read","catalog_rank"]);
  const link=catalog(await buildIvoryReply({locale:"en",city:citySlug,text:"https://sistersflowers.vn/en/shop/"+slug+"?size=md",loadAddons:async()=>[]}));
  assert.equal(link.purchase?.size,"md");
  assert.equal(link.exact[0]?.priceVnd,700000);
  const image=catalog(await buildIvoryReply({locale:"en",city:citySlug,text:"https://sistersflowers.vn/flowers/"+slug+".jpg",loadAddons:async()=>[]}));
  assert.equal(image.purchase?.sku,sku);
  assert.equal(image.purchase?.size,undefined);
  await prisma.productCityAvailability.create({data:{productId:product.id,cityId:city.id,available:false}});
  const noStock=await buildIvoryReply({locale:"en",city:citySlug,text:sku,loadAddons:async()=>[]});
  assert.equal(noStock.payload?.kind,"guide");
 }finally{if(productId)await prisma.product.delete({where:{id:productId}});if(cityId)await prisma.city.delete({where:{id:cityId}});await prisma.$disconnect()}
});
test("a web photo-marker retry does not duplicate customer or assistant messages",{skip:!isTestDb},async()=>{
 const {prisma}=await import("@/lib/db");
 const {receiveIvoryCustomerMessage}=await import("./converse");
 const externalUserId="ivory-photo-retry-"+randomUUID(), externalId=webMessageExternalId(randomUUID());
 try{
  const input={channel:"web" as const,externalUserId,externalId,locale:"en",citySlug:"danang",text:"",photo:true};
  const replies=await Promise.all([receiveIvoryCustomerMessage(input),receiveIvoryCustomerMessage(input)]);
  assert.equal(replies.filter(r=>r.ok&&r.reply).length,1);
  const thread=await prisma.ivoryConversation.findUniqueOrThrow({where:{channel_externalUserId:{channel:"web",externalUserId}},include:{messages:true}});
  assert.equal(thread.messages.filter(m=>m.role==="customer").length,1);
  assert.equal(thread.messages.filter(m=>m.role==="assistant").length,1);
  assert.equal(thread.messages.find(m=>m.role==="customer")?.body,purchaseCopy.en.photoMarker);
 }finally{await prisma.ivoryConversation.deleteMany({where:{channel:"web",externalUserId}});await prisma.$disconnect()}
});

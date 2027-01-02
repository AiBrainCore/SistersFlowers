import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import type { Product } from "@/data/products";
import type { IvoryCity } from "./types";
import { ivoryCatalogQuery,listIvoryDiscoveryCatalog,withIvoryReadDeadline } from "./catalog-read";
import { type IvoryCatalogProduct, type IvoryCatalogRow, toIvoryCatalogProduct } from "./catalog-dto";
import { buildIvoryReply } from "./reply";
import { flowerEvidence,parseIvorySearch,rankIvoryProducts,rankIvoryAlternatives } from "./search";
import { ivoryTiming } from "./timing";
import { webMessageAttempt,webMessageExternalId } from "./web-idempotency";
import { ATTRIBUTE_LOCALE_NAMES } from "@/lib/attribute-locales";
import { CATALOG_TAXONOMY } from "@/lib/catalog-ai/taxonomy";

const row: IvoryCatalogRow={
 id:"x",slug:"red-rose",sku:"SF-SPEED-1",price:350000,priceSm:350000,priceMd:650000,priceLg:950000,
 image:"/x.jpg",productType:"bouquet",accent:"red",
 nameEn:"Red Rose Birthday Bouquet",nameVi:"Bó hoa hồng đỏ sinh nhật",nameRu:"Красные розы на день рождения",nameKo:"생일 빨간 장미",nameZh:"生日红色玫瑰",
 tagEn:"",tagVi:"",tagRu:"",tagKo:"",tagZh:"",ratingSum:4,ratingCount:1,sortOrder:1,
 categories:[{id:"birthday",slug:"birthday",nameEn:"Birthday",nameVi:"Sinh nhật",sortOrder:1}],
 attributes:[{slug:"rose",kind:"flower",nameEn:"Rose",nameVi:"Hoa hồng",confidence:.9}],
 mainFlowers:["rose"],secondaryFlowers:[],
};
const rose=toIvoryCatalogProduct(row);
const lily: IvoryCatalogProduct={...rose,slug:"lily",sku:"SF-SPEED-2",names:{en:"Red Lily",vi:"Hoa ly đỏ"},ivoryMainFlowers:["lily"],ivorySecondaryFlowers:["rose"]};
const main: IvoryCatalogProduct={...rose,slug:"main",sku:"SF-SPEED-3",names:{en:"Red Celebration Design",vi:"Mẫu hoa đỏ"},ivoryMainFlowers:["rose"]};
const high: Product={...rose,slug:"expensive",sku:"SF-SPEED-4",price:1200000,sizePrices:{sm:1200000,md:1400000}};
const conflict:IvoryCatalogProduct={...lily,slug:"conflict",sku:"SF-SPEED-5",names:{en:"Red Lily",vi:"Hoa hồng đỏ"}};

test("compact SQL includes city availability and current main/secondary analysis, no broad narratives or early cap",()=>{
 const query=ivoryCatalogQuery("danang",{productType:"bouquet",sku:"SF-SPEED-1",slug:"red-rose"});
 assert.match(query.sql,/FROM "City" city/);
 assert.match(query.sql,/"ProductCityAvailability"/);
 assert.match(query.sql,/"available" = FALSE/);
 assert.match(query.sql,/"mainFlowers"/);
 assert.match(query.sql,/"secondaryFlowers"/);
 assert.match(query.sql,/a\."imageHash" = p\."imageHash"/);
 assert.match(query.sql,/"staffGroups"/);
 assert.doesNotMatch(query.sql,/LIMIT|blurb|story|rawJson|INSERT|UPDATE/i);
 assert.deepEqual(query.values,["danang","bouquet","SF-SPEED-1","red-rose"]);
 assert.throws(()=>ivoryCatalogQuery("danang",{sku:"x' OR 1=1"}),/invalid_catalog_filter/);
});

test("flower name and current main data take priority; secondary-only or contradictory translations are alternatives",()=>{
 assert.equal(flowerEvidence(rose,"rose"),3);
 assert.equal(flowerEvidence(main,"rose"),2);
 assert.equal(flowerEvidence(lily,"rose"),1);
 assert.equal(flowerEvidence(conflict,"rose"),1);
 assert.equal(flowerEvidence({...lily,names:{vi:"Hoa ly màu hồng",en:"Pink Lily"},attributes:[],ivoryMainFlowers:["lily"],ivorySecondaryFlowers:[]},"rose"),0);
 assert.equal(parseIvorySearch("hoa màu hồng").flower,undefined);
 assert.equal(parseIvorySearch("hoa ly màu hồng").flower,"lily");
 assert.equal(parseIvorySearch("hoa hồng đỏ").flower,"rose");
 const req={...parseIvorySearch("red rose birthday under 800k"),city:"danang" as const};
 const blocked={...rose,slug:"blocked",sku:"SF-SPEED-6",cityStock:[{cityId:"dn",citySlug:"danang",cityNameEn:"Da Nang",cityNameVi:"Đà Nẵng",available:false}]};
 const exact=rankIvoryProducts([lily,main,high,rose,blocked,conflict],req);
 assert.deepEqual(exact.map(p=>p.sku),[rose.sku,main.sku]);
 const alt=rankIvoryAlternatives([lily,main,high,rose,blocked,conflict],req,new Set(exact.map(x=>x.slug)));
 assert.deepEqual(new Set(alt.map(p=>p.sku)),new Set([lily.sku,conflict.sku]));
});

test("five compound-language searches retain actual type/color/occasion/ceiling and label secondary cards separately",async()=>{
 for(const [locale,text] of [
  ["vi","Mình muốn bó hoa hồng đỏ sinh nhật khoảng 800.000đ, giao ở Đà Nẵng hôm nay."],
  ["en","Red rose birthday bouquet around 800k, deliver today in Da Nang"],
  ["ru","Красные розы на день рождения, доставка завтра, букет до 800k"],
  ["ko","생일 빨간 장미 꽃다발, 내일 배송, 800k 이하"],
  ["zh","生日红色玫瑰花束，明天配送，800k以下"],
 ] as const){
 const phases:string[]=[];
 const r=await buildIvoryReply({locale,city:"danang",text,loadCatalog:async city=>{
  assert.equal(city,"danang");return [lily,main,high,rose,{...rose,slug:"wrong-type",sku:"SF-SPEED-7",productType:"flower-basket"}]
 },onTiming:(phase,ms)=>{assert.ok(ms>=0);phases.push(phase)}});
 assert.equal(r.payload?.kind,"catalog",text);
 if(r.payload?.kind!=="catalog")throw Error("missing catalog");
 assert.deepEqual(r.payload.exact.map(p=>p.sku),[rose.sku,main.sku],text);
 assert.deepEqual(r.payload.alternatives.map(p=>p.sku),[lily.sku],text);
 assert.ok(r.payload.alternativesIntro,text);
 assert.ok([...r.payload.exact,...r.payload.alternatives].every(p=>p.priceVnd<=800000&&p.href.includes("SF-DANANG")));
 assert.equal(r.payload.search?.productType,"bouquet");
 assert.deepEqual(phases,["catalog_read","catalog_rank"]);
 }
});

test("an offer beyond the user's budget is clearly an alternative and cheapest real variant",async()=>{
 const r=await buildIvoryReply({locale:"en",city:"danang",text:"red rose bouquet under 800k",loadCatalog:async()=>[high]});
 assert.equal(r.payload?.kind,"catalog");
 if(r.payload?.kind!=="catalog")throw Error("catalog missing");
 assert.equal(r.payload.exact.length,0);
 assert.equal(r.payload.alternatives[0]?.priceVnd,1200000);
 assert.match(r.payload.alternatives[0]?.priceLabel||"",/Above budget/);
 assert.match(r.payload.alternatives[0]?.href||"",/size=sm/);
});

test("no inventory result cap before ranking and read failure has truthful bounded fallback",async()=>{
 const candidates=Array.from({length:600},(_,i)=>({...lily,slug:"alt-"+i,sku:"SF-ALT-"+i}));
 const ranked=rankIvoryProducts([...candidates,rose],parseIvorySearch("rose under 800k"));
 assert.deepEqual(ranked.map(p=>p.sku),[rose.sku]);
 await assert.rejects(()=>withIvoryReadDeadline(()=>new Promise(resolve=>setTimeout(resolve,25)),5),/ivory_read_timeout/);
 const p=await buildIvoryReply({locale:"en",city:"danang",text:"rose under 800k",loadCatalog:async()=>{throw Error("database unavailable")}});
 assert.equal(p.payload,undefined);
 assert.match(p.body,/\/en\/shop/);
 assert.doesNotMatch(p.body,/no exact match/i);
});

test("retry keys and timing contain no customer details",async()=>{
 const id="b4b33f6e-2dbb-4d3e-9bc4-107ecf3cffbf";
 const first=webMessageAttempt(null,"opaque local signature",()=>id);
 const same=webMessageAttempt(first,"opaque local signature",()=>{throw Error("must reuse")});
 assert.equal(first,same);
 assert.equal(webMessageExternalId(id),"web:"+id);
 assert.equal(webMessageExternalId("name@example.test"),undefined);
 const changed=webMessageAttempt(first,"changed",()=>randomUUID());assert.notEqual(changed.id,id);
 let now=0;const timing=ivoryTiming("web",()=>now);
 await timing.measure("conversation",async()=>{now=20});
 timing.record("catalog_read",52,20);now=100;
 assert.deepEqual(timing.report(),{channel:"web",totalMs:100,phases:{conversation:20,catalog_read:52},catalogRows:20});
});

const isTestDb=/^postgres(?:ql)?:\/\/[^/]+@(?:127\.0\.0\.1|localhost):\d+\/sf_(?:ci|ivory_test)(?:\?|$)/.test(process.env.DATABASE_URL||"");
test("actual Postgres DTO respects city stock, published status, exact SKU and fresh flower analysis",{skip:!isTestDb},async()=>{
 const {prisma}=await import("@/lib/db");
 const key=randomUUID().slice(0,8).toUpperCase();
 const created:string[]=[];
 let cityId:string|undefined;
 // A distinct disposable city avoids changing seeded DN/DL status while other
 // integration workers use the same ephemeral DB. Production callers remain typed IvoryCity.
 const fixtureCity=("ivory-speed-"+key.toLowerCase()) as IvoryCity;
 try{
  const city=await prisma.city.create({data:{slug:fixtureCity,nameEn:"Ivory test city",nameVi:"Test Ivory",status:"open"}});
  cityId=city.id;
  const make=async(suffix:string,published=true)=>{
   const p=await prisma.product.create({data:{sku:"SF-IT-"+key+"-"+suffix,slug:"ivory-speed-"+key.toLowerCase()+"-"+suffix.toLowerCase(),price:450000,priceSm:450000,priceMd:700000,priceLg:1000000,image:"/flowers/test.jpg",productType:"bouquet",accent:"red",nameEn:"Red Celebration Design",nameVi:"Mẫu hoa đỏ",tagEn:"",tagVi:"",blurbEn:"Marketing copy ".repeat(50),blurbVi:"",storyEn:"",storyVi:"",published,imageHash:"fresh-hash"}});
   created.push(p.id);return p;
  };
  const available=await make("LIVE"),blocked=await make("BLOCK"),draft=await make("DRAFT",false),stale=await make("STALE");
  await prisma.productCityAvailability.create({data:{productId:blocked.id,cityId:city.id,available:false}});
  await prisma.productAnalysis.createMany({data:[
    {productId:available.id,imageHash:"fresh-hash",mainFlowers:["rose"],secondaryFlowers:["lily"],confidence:.9,rawJson:{}},
    {productId:stale.id,imageHash:"old-hash",mainFlowers:["rose"],confidence:.9,rawJson:{}},
  ]});
  const exact=await listIvoryDiscoveryCatalog(fixtureCity,{sku:available.sku});
  assert.equal(exact.length,1);
  assert.equal(exact[0]?.sku,available.sku);
  assert.deepEqual(exact[0]?.ivoryMainFlowers,["rose"]);
  assert.deepEqual(exact[0]?.ivorySecondaryFlowers,["lily"]);
  assert.equal(exact[0]?.blurb.en,"");
  assert.equal(exact[0]?.price,450000);
  assert.deepEqual(exact[0]?.sizePrices,{sm:450000,md:700000,lg:1000000});
  assert.equal((await listIvoryDiscoveryCatalog(fixtureCity,{slug:available.slug}))[0]?.sku,available.sku);
  assert.equal((await listIvoryDiscoveryCatalog(fixtureCity,{sku:blocked.sku})).length,0);
  assert.equal((await listIvoryDiscoveryCatalog(fixtureCity,{sku:draft.sku})).length,0);
  assert.deepEqual((await listIvoryDiscoveryCatalog(fixtureCity,{sku:stale.sku}))[0]?.ivoryMainFlowers,[]);
 }finally{await prisma.product.deleteMany({where:{id:{in:created}}});if(cityId)await prisma.city.delete({where:{id:cityId}});await prisma.$disconnect()}
});

test("duplicate web retries create one customer turn and one assistant turn",{skip:!isTestDb},async()=>{
 const {prisma}=await import("@/lib/db");
 const {receiveIvoryCustomerMessage}=await import("./converse");
 const externalUserId="ivory-web-retry-"+randomUUID();
 const key=webMessageExternalId(randomUUID());
 try{
  const message={channel:"web" as const,externalUserId,locale:"en",citySlug:"danang",text:"Hello",externalId:key};
  const responses=await Promise.all([receiveIvoryCustomerMessage(message),receiveIvoryCustomerMessage(message)]);
  assert.equal(responses.filter(r=>r.ok&&r.reply).length,1);
  const thread=await prisma.ivoryConversation.findUniqueOrThrow({where:{channel_externalUserId:{channel:"web",externalUserId}},include:{messages:true}});
  assert.equal(thread.messages.filter(m=>m.role==="customer").length,1);
  assert.equal(thread.messages.filter(m=>m.role==="assistant").length,1);
 }finally{await prisma.ivoryConversation.deleteMany({where:{channel:"web",externalUserId}});await prisma.$disconnect()}
});

test("natural discovery covers each actual flower, colour and style taxonomy in all five languages",()=>{
 const locales=["vi","en","ru","ko","zh"] as const;
 for(const attr of CATALOG_TAXONOMY.filter(a=>a.kind==="flower"||a.kind==="color"||a.kind==="style")){
  const labels=ATTRIBUTE_LOCALE_NAMES[attr.slug]!;
  for(const locale of locales){
   // In Vietnamese hồng alone may mean roses; explicitly ask for the pink colour.
   const phrase=attr.kind==="color"&&attr.slug==="pink"&&locale==="vi"?"màu hồng":labels[locale]!;
   const parsed=parseIvorySearch(phrase);
   const actual=attr.kind==="flower"?parsed.flower:attr.kind==="color"?parsed.color:parsed.style;
   assert.equal(actual,attr.slug,attr.kind+" "+attr.slug+" "+locale+" "+phrase);
  }
 }
 assert.equal(parseIvorySearch("tìm hoa hồng").color,undefined);
 assert.equal(parseIvorySearch("hoa cẩm tú cầu").color,undefined);
 assert.equal(parseIvorySearch("hoa cẩm chướng").color,undefined);
 const moods=[["blush mood","blush"],["Hồng dịu","blush"],["Румянец","blush"],["블러시","blush"],["腮红粉","blush"],["deep rose mood","rose"],["Hồng đậm","rose"],["Глубокий розовый","rose"],["딥 로즈","rose"],["深玫红","rose"],["ivory palette","ivory"],["Ngà","ivory"],["Слоновая кость","ivory"],["아이보리","ivory"],["象牙白","ivory"],["sage tone","sage"],["Xanh sage","sage"],["Шалфей","sage"],["세이지","sage"],["鼠尾草绿","sage"]] as const;
 for(const [phrase,id] of moods)assert.equal(parseIvorySearch(phrase).accent,id);
 assert.equal(parseIvorySearch("deep rose mood").flower,undefined);
 assert.equal(parseIvorySearch("Hồng đậm").flower,undefined);
 assert.equal(parseIvorySearch("Ivory").accent,undefined);
 for(const [phrase,type] of [["bouquet","bouquet"],["flower basket","flower-basket"],["grand opening stand","stand-congrats"],["condolence stand","stand-funeral"],["flower tray stand","stand-tray"],["christmas tree","christmas-tree"]] as const)
  assert.equal(parseIvorySearch(phrase).productType,type);
 for(const [phrase,occasion] of [["birthday","birthday"],["anniversary","anniversary"],["grand opening","congratulations"],["wedding","wedding"],["graduation","graduation"],["condolences","condolences"],["just because","everyday"],["Christmas","christmas"],["romance","romance"]] as const)
  assert.equal(parseIvorySearch(phrase).occasion,occasion);
});
test("compound non-rose filters preserve actual product type, flower, color, mood, occasion, style and price",async()=>{
 const whiteLily:IvoryCatalogProduct={...lily,slug:"white-lily-basket",sku:"SF-SPEED-LILY",productType:"flower-basket",price:650000,sizePrices:{},accent:"blush",
  names:{en:"Elegant White Lily Birthday Basket",vi:"Giỏ hoa ly trắng thanh lịch sinh nhật"},
  attributes:[{slug:"lily",kind:"flower",nameEn:"Lily",nameVi:"Hoa ly"},{slug:"white",kind:"color",nameEn:"White",nameVi:"Trắng"},{slug:"elegant",kind:"style",nameEn:"Elegant",nameVi:"Thanh lịch"}],
  ivoryMainFlowers:["lily"],ivorySecondaryFlowers:[]};
 const r=await buildIvoryReply({locale:"en",city:"danang",text:"Elegant white lilies basket, blush mood, birthday, under 800k",loadCatalog:async()=>[rose,whiteLily,{...whiteLily,slug:"other-mood",sku:"SF-SPEED-MOOD",accent:"sage"}]});
 assert.equal(r.payload?.kind,"catalog");
 if(r.payload?.kind!=="catalog")throw Error("catalog missing");
 assert.deepEqual(r.payload.exact.map(c=>c.sku),[whiteLily.sku]);
 assert.equal(r.payload.exact[0]?.priceVnd,650000);
 const search=r.payload.search;
 assert.deepEqual([search?.flower,search?.color,search?.accent,search?.style,search?.occasion,search?.productType],["lily","white","blush","elegant","birthday","flower-basket"]);
 assert.match(r.payload.viewAllHref,/accent=blush/);
 assert.match(r.payload.viewAllHref,/attrStyle=elegant/);
});

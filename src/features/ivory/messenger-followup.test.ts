import { test } from "node:test";
import assert from "node:assert/strict";
import { parseIvorySearch, chooseIvoryOffer, rankIvoryProducts } from "./search";
import { refineMessengerFollowup } from "./messenger-followup";
import type { IvoryProductCard } from "./types";
import type { Product } from "@/data/products";
const rose: Product={slug:"rose-red",sku:"SF-ROSE",price:600000,image:"/rose.jpg",accent:"red",names:{en:"Red Rose Bouquet",vi:"Bó hoa hồng đỏ"},tags:{en:"",vi:""},blurb:{en:"",vi:""},story:{en:"",vi:""},published:true,productType:"bouquet",sizePrices:{sm:450000,md:600000,lg:900000}};
const card: IvoryProductCard={slug:rose.slug,sku:"SF-ROSE",name:"Bó hoa hồng đỏ",priceVnd:600000,priceLabel:"600,000đ",sizeLabel:"Vừa",imageUrl:"/rose.jpg",href:"/vi/shop/rose-red?store_code=SF-DANANG&size=md"};
const previous={...parseIvorySearch("Hoa hong do under 1000k"),city:"danang" as const};
test("exact Vietnamese bigger request keeps red roses and budget, returns existing large size at actual price",()=>{
  const f=refineMessengerFollowup(parseIvorySearch("Minh muon bo to hon"),previous,[card],"danang")!;
  assert.equal(f.request.flower,"rose");
  assert.equal(f.request.color,"red");
  assert.equal(f.request.budgetMaxVnd,1000000);
  assert.equal(f.request.size,"lg");
  assert.equal(chooseIvoryOffer(rose,f.request)?.priceVnd,900000);
  const noLarge={...rose,slug:"no-large",sizePrices:{sm:450000,md:600000}};
  const pink={...rose,slug:"pink",accent:"pink",names:{en:"Pink Rose Bouquet",vi:"Bó hoa hồng màu hồng"}};
  assert.deepEqual(rankIvoryProducts([noLarge,pink,rose],f.request).map(p=>p.slug),["rose-red"]);
  assert.equal(chooseIvoryOffer(rose,{...f.request,budgetMaxVnd:800000}),null);
  assert.equal(refineMessengerFollowup(parseIvorySearch("bó to hơn"),previous,[{...card,href:card.href.replace("size=md","size=lg")}],"danang")?.limitReached,true);
});
test("other designs keep the same red rose criteria and exclude previously shown designs across repeated requests",()=>{
  const f=refineMessengerFollowup(parseIvorySearch("Con mau nao khac khong"),previous,[card],"danang")!;
  assert.equal(f.request.flower,"rose");
  assert.equal(f.request.color,"red");
  assert.deepEqual(f.request.excludeSlugs,["rose-red"]);
  const next={...rose,slug:"rose-2"};
  assert.deepEqual(rankIvoryProducts([rose,next],f.request).map(p=>p.slug),["rose-2"]);
  const f2=refineMessengerFollowup(parseIvorySearch("other designs"),f.request,[{...card,slug:"rose-2"}],"danang")!;
  assert.deepEqual(f2.request.excludeSlugs,["rose-red","rose-2"]);
  assert.equal(refineMessengerFollowup(parseIvorySearch("other designs"),previous,[card],"dalat"),undefined);
  assert.equal(refineMessengerFollowup(parseIvorySearch("white lilies"),previous,[card],"danang"),undefined);
});
test("all five languages support a bigger request without borrowing a different city",()=>{
  for(const msg of ["bigger bouquet","bó lớn hơn","букет больше","더 큰 꽃다발","更大的花束"]){
    const f=refineMessengerFollowup(parseIvorySearch(msg),previous,[card],"danang")!;
    assert.equal(f.request.size,"lg");
    assert.equal(f.request.color,"red");
  }
  const f=refineMessengerFollowup(parseIvorySearch("bigger bouquet"),previous,[card],"dalat")!;
  assert.equal(f.request.flower,undefined);
  assert.equal(f.request.city,"dalat");
});

import type { Metadata } from "next";
import { IVORY_GREETING_POSTER } from "@/features/ivory/welcome-motion";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getStorefrontDictionary } from "@/lib/storefront";
import { getCityBySlug } from "@/lib/locations";
import { listProductTypesWithStock, listShopCatalogPage } from "@/lib/products";
import { listActiveCategories } from "@/lib/categories";
import { SHOP_OCCASION_CHIP_SLUGS,categoryDisplayName } from "@/lib/category-constants";
import { listAttributesForFilterChips } from "@/lib/catalog-attributes";
import { attributeDisplayName } from "@/lib/attribute-locales";
import { PRODUCT_TYPES } from "@/lib/product-types";
import { localizedName } from "@/lib/locale-text";
import { parseShopSearch } from "@/lib/shop-hubs";
import { CATALOG_PRICE_PRESETS } from "@/lib/catalog-query";
import { CATALOG_ACCENT_OPTIONS,catalogPricePresetLabel } from "@/lib/catalog-filter-options";
import { GUIDE_CHAT,GUIDE_CITY,GUIDE_STORE,GUIDE_STEPS,guideCopy,guideHref,guideProductHref,guideView } from "@/features/ivory/catalog-guide";
import CatalogGuide,{type GuideOptions} from "@/components/ivory/CatalogGuide";
import { ProductCard } from "@/components/product-card";
import { attachPromosToProducts } from "@/lib/attach-promotions";
import { listActivePromotions } from "@/lib/promotions";
export const dynamic = "force-dynamic";
export const metadata:Metadata={title:"Ivory · Sisters Flowers",robots:{index:false,follow:false}};
export default async function IvoryGuidePage({params,searchParams}:PageProps<"/[locale]/ivory-guide">){
  const {locale}=await params;
  if(!isLocale(locale))notFound();
  const raw=await searchParams;
  const city=await getCityBySlug(GUIDE_CITY);
  if(!city||!city.acceptsOrders)notFound();
  const query=parseShopSearch(raw);
  const view=guideView(raw.guideView);
  const [{dictionary},catalog,categories,flowers,colors,styles,stock,promos]=await Promise.all([
    getStorefrontDictionary(locale),
    listShopCatalogPage({...query,cityId:city.id,citySlug:city.slug,page:view==="results"?query.page:1}),
    listActiveCategories(),listAttributesForFilterChips("flower"),listAttributesForFilterChips("color"),listAttributesForFilterChips("style"),
    listProductTypesWithStock(city.id),view==="results"?listActivePromotions():Promise.resolve([]),
  ]);
  const t=dictionary.shop,c=guideCopy[locale];
  const attrs=(items:typeof flowers)=>items.map(a=>({id:a.slug,label:attributeDisplayName(a,locale)}));
  const bySlug=new Map(categories.filter(a=>(a.productCount??0)>0).map(a=>[a.slug,a]));
  const options:GuideOptions={
    type:PRODUCT_TYPES.filter(a=>stock.includes(a.slug)).map(a=>({id:a.slug,label:localizedName(a,locale)})),
    price:CATALOG_PRICE_PRESETS.map(id=>({id,label:catalogPricePresetLabel(id,t)})),
    color:attrs(colors),mood:CATALOG_ACCENT_OPTIONS.map(a=>({id:a.id,label:t.accents[a.id],swatch:a.swatch})),
    occasion:SHOP_OCCASION_CHIP_SLUGS.flatMap(slug=>{const a=bySlug.get(slug);return a?[{id:a.slug,label:categoryDisplayName(a,locale)}]:[]}),
    flower:attrs(flowers),style:attrs(styles),
  };
  if(view!=="results")return <CatalogGuide locale={locale} initial={query} options={options} firstStep={view} count={catalog.total} fromLabel={t.minPrice} toLabel={t.maxPrice} allLabel={t.typeAll} showResults={t.showResults}/>;
  const products=attachPromosToProducts(catalog.items,promos,city.id);
  const fields={type:"productType",price:"sizes",color:"colors",mood:"accents",occasion:"categories",flower:"flowers",style:"attrStyles"} as const;
  const chips=GUIDE_STEPS.flatMap(step=>options[step].filter(o=>step==="type"?query.productType===o.id:(query[fields[step]] as string[]|undefined)?.includes(o.id)).map(o=>({step,label:o.label,id:o.id})));
  if(query.minPrice!=null||query.maxPrice!=null)chips.push({step:"price",label:(query.minPrice??0)+"–"+(query.maxPrice??"…")+" ₫",id:"custom"});
  return <div className="mx-auto flex min-h-[100dvh] max-w-xl flex-col bg-paper">
    <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-[#e3d5c9] bg-paper px-4 py-3">
      <a href={guideHref(locale,{...query,page:undefined},"type")} aria-label={c.back} className="text-2xl text-moss">‹</a>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={IVORY_GREETING_POSTER} alt="" width={40} height={40} className="h-10 w-10 rounded-full object-cover"/>
      <div className="flex-1"><div className="font-semibold text-forest">Ivory</div><div className="text-xs text-moss">SISTERS FLOWERS · ĐÀ NẴNG</div></div>
      <a href={GUIDE_CHAT} aria-label={c.chat} className="p-2 text-2xl text-forest">×</a>
    </header>
    <main className="flex-1 px-4 pt-6 pb-5">
      <h1 className="serif text-3xl text-forest">{c.results}</h1>
      <p className="mt-2 text-sm text-moss">{t.showResults.replace("{count}",String(catalog.total))}</p>
      <div className="mt-3 flex flex-wrap gap-2">{chips.map(chip=><a key={chip.step+chip.id} href={guideHref(locale,{...query,page:undefined},chip.step)} className="rounded-full bg-[#f1e1d5] px-3 py-1.5 text-xs font-semibold text-citrus">{chip.label}</a>)}</div>
      {products.length===0?<p className="mt-6 text-moss">{t.empty}</p>:<div className="mt-6 grid grid-cols-2 gap-3">
        {products.map((product,i)=><div key={product.slug} className="flex flex-col rounded-2xl border border-[#e3d5c9] bg-white p-1.5"><ProductCard product={product} locale={locale} citySlug={GUIDE_CITY} storeCode={GUIDE_STORE} imageLoading={i<2?"eager":undefined}/><a href={guideProductHref(locale,product.slug)} className="mt-3 rounded-xl bg-citrus px-2 py-3 text-center text-xs font-semibold text-white">{c.view}</a></div>)}
      </div>}
      {catalog.totalPages>1&&<div className="mt-6 flex items-center justify-between text-sm text-citrus">{catalog.page>1?<a href={guideHref(locale,{...query,page:catalog.page-1},"results")}>‹ {t.previousPage}</a>:<span/>}<span>{catalog.page} / {catalog.totalPages}</span>{catalog.page<catalog.totalPages?<a href={guideHref(locale,{...query,page:catalog.page+1},"results")}>{t.nextPage} ›</a>:<span/>}</div>}
    </main>
    <footer className="sticky bottom-0 z-10 space-y-2 border-t border-[#e3d5c9] bg-paper px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <a href={guideHref(locale,{...query,page:undefined},"type")} className="block rounded-2xl bg-citrus p-3 text-center font-semibold text-white">{c.edit}</a>
      <a href={GUIDE_CHAT} className="block rounded-2xl border border-[#e3d5c9] p-3 text-center text-sm text-citrus">{c.chat}</a>
    </footer>
  </div>;
}

"use client";
import { useEffect, useMemo, useState } from "react";
import type { Locale } from "@/i18n/config";
import { IVORY_GREETING_POSTER } from "@/features/ivory/welcome-motion";
import { IvoryWelcomePortrait } from "./IvoryWelcomePortrait";
import { catalogQueryToSearchParams, type CatalogQuery } from "@/lib/catalog-query";
import { GUIDE_CHAT, GUIDE_STEPS, guideCopy, guideHref, type GuideStep } from "@/features/ivory/catalog-guide";
export type GuideOption = {id:string;label:string;swatch?:string};
export type GuideOptions = Record<GuideStep, GuideOption[]>;
const fields = {price:"sizes",color:"colors",mood:"accents",occasion:"categories",flower:"flowers",style:"attrStyles"} as const;
export default function CatalogGuide({locale,initial,options,firstStep,count,fromLabel,toLabel,allLabel,showResults}:{locale:Locale;initial:CatalogQuery;options:GuideOptions;firstStep:GuideStep;count:number;fromLabel:string;toLabel:string;allLabel:string;showResults:string}) {
  const c=guideCopy[locale];
  const [step,setStep]=useState(GUIDE_STEPS.indexOf(firstStep));
  const [query,setQuery]=useState<CatalogQuery>({...initial,page:undefined});
  const [min,setMin]=useState(initial.minPrice==null?"":String(initial.minPrice));
  const [max,setMax]=useState(initial.maxPrice==null?"":String(initial.maxPrice));
  const [preview,setPreview]=useState<{qs:string;count:number|null;error:boolean}>(()=>({qs:catalogQueryToSearchParams({...initial,page:undefined}).toString(),count,error:false}));
  const effective=useMemo(()=>{
    const a=min.trim()?Number(min):undefined,b=max.trim()?Number(max):undefined;
    return {...query,page:undefined,minPrice:a,maxPrice:b,sizes:a!=null||b!=null?undefined:query.sizes};
  },[query,min,max]);
  const qs=catalogQueryToSearchParams(effective).toString();
  const valid=Number.isSafeInteger(effective.minPrice??0)&&Number.isSafeInteger(effective.maxPrice??0)&&(effective.minPrice??0)>=0&&(effective.maxPrice??0)>=0&&(effective.minPrice==null||effective.maxPrice==null||effective.minPrice<=effective.maxPrice);
  useEffect(()=>{
    const a=new AbortController();let active=true;
    if(!valid)return ()=>{active=false;a.abort()};
    const timer=window.setTimeout(async()=>{
      try{
        const res=await fetch("/api/shop/ivory-guide-count?"+qs,{signal:a.signal});
        if(!res.ok)throw Error("count");
        const data=await res.json();
        if(active)setPreview({qs,count:typeof data.count==="number"?data.count:null,error:typeof data.count!=="number"});
      }catch{if(active)setPreview({qs,count:null,error:true})}
    },250);
    return ()=>{active=false;a.abort();window.clearTimeout(timer)};
  },[qs,valid]);
  const k=GUIDE_STEPS[step];
  function selected(id:string){
    if(k==="type")return (query.productType||"")===id;
    if(k==="price"&&(min||max))return false;
    return (query[fields[k]] as string[]|undefined)?.includes(id)||false;
  }
  function choose(id:string){
    if(k==="type"){setQuery(q=>({...q,productType:id||undefined}));return}
    if(k==="price"){setMin("");setMax("")}
    const field=fields[k];
    setQuery(q=>{const old=(q[field]||[]) as string[];const next=old.includes(id)?old.filter(x=>x!==id):[...old,id];return {...q,[field]:next}});
  }
  function clearStep(){
    if(k==="type")setQuery(q=>({...q,productType:undefined}));
    else setQuery(q=>({...q,[fields[k]]:undefined}));
    if(k==="price"){setMin("");setMax("")}
  }
  function advance(skip=false){
    if(skip&&step===6){window.location.assign(guideHref(locale,{...effective,attrStyles:undefined},"results"));return}
    if(skip)clearStep();
    if(step<6)setStep(s=>s+1);
  }
  const chips=GUIDE_STEPS.flatMap(key=>{
    const list=key==="type"?[query.productType]:key==="price"&&(min||max)?[]:query[fields[key]]||[];
    return options[key].filter(o=>o.id&&list.includes(o.id)).map(o=>({key,label:o.label,id:o.id}));
  });
  if(min||max)chips.push({key:"price",label:(min||"0")+"–"+(max||"…")+" ₫",id:"custom"});
  const visible=k==="type"?[{id:"",label:allLabel},...options.type]:options[k];
  const resultHref=guideHref(locale,effective,"results");
  const loading=valid&&preview.qs!==qs;
  const live=preview.qs===qs?preview.count:null;
  const error=preview.qs===qs&&preview.error;
  const buttonText=loading?c.loading:live==null?c.show:showResults.replace("{count}",String(live));
  const disabled=!valid;
  return <div className="mx-auto flex min-h-[100dvh] max-w-xl flex-col bg-paper">
    <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-[#e3d5c9] bg-paper px-4 py-3">
      <button type="button" aria-label={c.back} onClick={()=>step>0?setStep(s=>s-1):window.location.assign(GUIDE_CHAT)} className="text-2xl text-moss">‹</button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img alt="" src={IVORY_GREETING_POSTER} width={40} height={40} className="h-10 w-10 rounded-full object-cover"/>
      <div className="flex-1"><div className="font-semibold text-forest">Ivory</div><div className="text-xs text-moss">SISTERS FLOWERS · ĐÀ NẴNG</div></div>
      <a href={GUIDE_CHAT} aria-label={c.chat} className="p-2 text-2xl text-forest">×</a>
    </header>
    {step===GUIDE_STEPS.indexOf(firstStep)?<IvoryWelcomePortrait locale={locale}/>:null}
    <main className="flex-1 px-4 pt-5 pb-6">
      <div className="grid grid-cols-7 gap-1.5">{GUIDE_STEPS.map((s,i)=><button key={s} type="button" aria-label={c.steps.replace("{n}",String(i+1))} onClick={()=>setStep(i)} className="py-2"><span className={"block h-1 rounded-full "+(i<=step?"bg-citrus":"bg-[#e3d5c9]")}/></button>)}</div>
      <p className="mt-3 text-xs font-semibold tracking-wide text-citrus">{c.steps.replace("{n}",String(step+1))}</p>
      <h1 className="serif mt-3 text-3xl leading-tight text-forest">{c.questions[step]}</h1>
      <p className="mt-2 text-sm text-moss">{k==="type"?c.single:c.choose}</p>
      {chips.length>0&&<div className="mt-4 flex flex-wrap gap-2">{chips.map(chip=><button key={chip.key+chip.id} type="button" onClick={()=>setStep(GUIDE_STEPS.indexOf(chip.key))} className="rounded-full bg-[#f1e1d5] px-3 py-1.5 text-xs font-semibold text-citrus">{chip.label}</button>)}</div>}
      <div className={"mt-5 grid gap-2.5 "+(k==="flower"||k==="color"||k==="mood"||k==="style"?"grid-cols-2":"grid-cols-1")}>
        {visible.map(o=><button key={o.id} type="button" aria-pressed={selected(o.id)} onClick={()=>choose(o.id)} className={"flex min-h-12 items-center gap-2 rounded-2xl border-2 px-3 py-3 text-left text-sm break-words "+(selected(o.id)?"border-citrus bg-[#f5e1d5] font-semibold text-forest":"border-[#e3d5c9] bg-white text-forest")}><span aria-hidden="true" className={"flex h-5 w-5 shrink-0 items-center justify-center rounded-full border "+(selected(o.id)?"border-citrus bg-citrus text-white":"border-[#c8bcb0]")}>{selected(o.id)?"✓":""}</span>{o.swatch&&<span aria-hidden="true" style={{backgroundColor:o.swatch}} className="h-4 w-4 shrink-0 rounded-full border border-black/10"/>}<span className="min-w-0">{o.label}</span></button>)}
      </div>
      {k==="price"&&<div className="mt-4 grid grid-cols-2 gap-3">{[[fromLabel,min,setMin],[toLabel,max,setMax]].map(([label,value,set],i)=><label key={i} className="text-sm text-moss">{label as string}<input type="number" inputMode="numeric" min="0" value={value as string} onChange={e=>(set as (v:string)=>void)(e.target.value)} className="mt-1 block min-h-12 w-full rounded-2xl border border-[#e3d5c9] bg-white px-3 text-forest"/></label>)}</div>}
      {!valid&&<p role="alert" className="mt-3 text-sm text-citrus">{c.invalidPrice}</p>}
      {error&&<p role="status" className="mt-3 text-sm text-moss">{c.failed}</p>}
    </main>
    <footer className="sticky bottom-0 z-10 border-t border-[#e3d5c9] bg-paper px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <a aria-disabled={disabled} href={disabled?undefined:resultHref} className={"block rounded-2xl px-4 py-4 text-center font-semibold text-white "+(disabled?"bg-moss/40":"bg-citrus")}>{buttonText}</a>
      <div className="mt-4 flex justify-between text-sm font-semibold text-citrus"><button type="button" disabled={disabled&&step===6} onClick={()=>advance(true)} className="py-2 disabled:opacity-40">{c.skip}</button>{step<6?<button type="button" disabled={disabled} onClick={()=>advance()} className="py-2 disabled:opacity-40">{c.next} →</button>:<a href={disabled?undefined:resultHref} aria-disabled={disabled} className="py-2">{c.next} →</a>}</div>
    </footer>
  </div>;
}

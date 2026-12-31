"use client";
import {useState,useEffect,useRef,useCallback,memo} from "react";
import Image from "next/image";
import type {Locale} from "@/i18n/config";
import {rushCopy,voucherCopy} from "@/features/ivory/flower-rush-copy";
import {RUSH_SECONDS,RUSH_ATTEMPTS,RUSH_TIERS,rushStart,rushMove,rushPercent,rushVoucherStatus,type RushState} from "@/features/ivory/flower-rush";
import styles from "./flower-rush.module.css";
type Round={board:number[]|null;score:number;combo:number;moves:number;attempt:number;bestScore:number;endsAt:number|null;finished:boolean;percent:number;code:string|null;live:boolean;active:boolean;redeemed:boolean;expiresAt:number|null};
const initial:Round={board:null,score:0,combo:0,moves:0,attempt:0,bestScore:0,endsAt:null,finished:false,percent:0,code:null,live:false,active:false,redeemed:false,expiresAt:null};
const chat="https://m.me/134018413136950";
const flowerColors=["#c34c54","#e991ac","#edb245","#c9a5d4","#7f8ece","#f9f4e7"];
/** Lightweight, original botanical icons. Each kind has both a shape and a colour. */
const Bloom=memo(function Bloom({kind}:{kind:number}){
  const color=flowerColors[kind]??flowerColors[0];
  return <svg viewBox="0 0 48 48" aria-hidden="true" className={styles.bloom}>
    {kind===0?<><path d="M24 42V28M24 36Q11 30 12 38Q17 44 24 39M24 34Q37 28 37 35Q31 42 24 38" stroke="#527459" strokeWidth="2.4" fill="#8aa27a" strokeLinecap="round"/><path d="M24 7C34 1 45 11 39 22C43 32 30 36 24 30C14 35 5 27 10 18C5 9 16 2 24 7Z" fill={color}/><path d="M15 19C13 12 23 10 27 15C36 11 38 22 30 26C23 32 13 24 19 18C22 14 27 17 25 21" fill="none" stroke="#8e2b3e" strokeWidth="2.4" strokeLinecap="round"/><path d="M13 12Q22 5 33 12" fill="none" stroke="#f9c7c7" strokeWidth="2.1" strokeLinecap="round"/></>:
    kind===1?<><path d="M24 44V23M24 38Q9 24 11 36Q16 42 24 42M24 39Q36 24 39 31Q38 42 24 42" stroke="#66896b" strokeWidth="2.4" fill="#91ac82" strokeLinecap="round"/><path d="M10 7Q18 8 24 16Q27 8 38 6L38 19C38 32 10 32 10 19Z" fill={color}/><path d="M17 11Q24 1 30 11L31 23Q24 31 18 24Z" fill="#f6b9cc"/></>:
    kind===4?<><path d="M24 45V13M24 37L12 32M24 40L37 31" stroke="#66896b" strokeWidth="2.5" strokeLinecap="round"/>{Array.from({length:7},(_,i)=><ellipse key={i} cx={i%2?28:19} cy={6+i*4.4} rx="7.4" ry="5" fill={i%2?"#a7b1e8":color} transform={`rotate(${i%2?27:-27} ${i%2?28:19} ${6+i*4.4})`}/>)} </>:
    <>{Array.from({length:kind===2?10:kind===3?5:8},(_,i)=><ellipse key={i} cx="24" cy={kind===3?12:10} rx={kind===3?9:kind===2?5:4.2} ry={kind===3?10:9.2} transform={`rotate(${i*360/(kind===2?10:kind===3?5:8)} 24 24)`} fill={color} stroke={kind===5?"#caba94":"none"} strokeWidth=".8"/>)}<circle cx="24" cy="24" r={kind===2?10:kind===3?5:6.7} fill={kind===2?"#785331":"#deb162"}/>{kind===2?<circle cx="24" cy="24" r="5.2" stroke="#b28a46" strokeWidth="2" fill="none"/>:<circle cx="24" cy="24" r="2.2" fill="#fff1b7"/>}</>}
  </svg>;
});
function shopUrl(locale:Locale,fromMessenger:boolean){return `/${locale}/shop?city=danang`+(fromMessenger?"&utm_source=facebook&utm_medium=messenger&utm_campaign=flower_rush":"");}
export default function FlowerRush({locale,casualOnly=false,savedVoucher,onReturn}:{locale:Locale;casualOnly?:boolean;savedVoucher?:{round:Round;now:number};onReturn?:()=>void}){
  // The separate local-only game never receives the Messenger invitation token.
  // Keep the prize game mounted so its authoritative result survives any number of casual rounds.
  const [freePlay,setFreePlay]=useState(false);
  const c=rushCopy[locale],v=voucherCopy[locale];const [token,setToken]=useState("");const [ready,setReady]=useState(false);
  const [round,setRound]=useState<Round>(initial);const [seconds,setSeconds]=useState(RUSH_SECONDS);const [selected,setSelected]=useState<number|null>(null);
  const [best,setBest]=useState(0);const [busy,setBusy]=useState(false);const [error,setError]=useState(false);const [burst,setBurst]=useState(0);
  const [matching,setMatching]=useState<[number,number]|null>(null);const [copied,setCopied]=useState<"yes"|"failed"|null>(null);
  const [now,setNow]=useState(0);
  const codeRef=useRef<HTMLInputElement>(null);
  const local=useRef<RushState|null>(null);const pending=useRef(false);
  const call=useCallback(async(t:string,action:string,a?:number,b?:number,expectedMoves?:number,expectedAttempt?:number)=>{
    const start=performance.now();
    const res=await fetch("/api/ivory/flower-rush",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({token:t,action,a,b,expectedMoves,expectedAttempt}),cache:"no-store"});
    if(!res.ok)throw new Error("Round unavailable");const data=await res.json();if(!data.ok)throw new Error("Round unavailable");
    // Account for estimated transit time, rather than granting extra animation/network time.
    return {...data,endsAt:data.endsAt===null?null:Date.now()+Math.max(0,data.endsAt-data.serverTime-(performance.now()-start)/2)} as Round;
  },[]);
  useEffect(()=>{let cancelled=false;void(async()=>{
    const t=casualOnly?"":new URLSearchParams(window.location.hash.slice(1)).get("play")||"";
    try{const b=Number(localStorage.getItem("sf-flower-rush-best")||0);if(!cancelled&&Number.isFinite(b))setBest(b);}catch{}
    // The shell and icons render immediately; validate an invitation before starting it.
    if(t){setToken(t);try{const data=await call(t,"view");if(!cancelled){setRound(data);setNow(Date.now());}}catch{if(!cancelled)setError(true);}}
    if(casualOnly&&!cancelled){local.current=rushStart(Math.floor(Math.random()*2147483647));setRound({...initial,board:local.current.board,endsAt:Date.now()+RUSH_SECONDS*1000});}
    if(!cancelled)setReady(true);
  })();return()=>{cancelled=true;};},[call,casualOnly]);
  const finish=useCallback(async()=>{
    if(pending.current)return;pending.current=true;setBusy(true);setError(false);
    try{if(token){const data=await call(token,"finish",undefined,undefined,undefined,round.attempt);setRound(data);}else{setRound(r=>({...r,finished:true,percent:rushPercent(r.score)}));}setNow(Date.now());}catch{setError(true);}finally{pending.current=false;setBusy(false);}
  },[call,token,round.attempt]);
  useEffect(()=>{if(!round.endsAt||round.finished)return;const tick=()=>{const left=Math.max(0,Math.ceil((round.endsAt!-Date.now())/1000));setSeconds(left);if(left===0&&!pending.current&&!error)void finish();};const interval=setInterval(tick,100);return()=>clearInterval(interval);},[round.endsAt,round.finished,finish,error]);
  useEffect(()=>{if(round.finished){const result=Math.max(best,round.score);try{localStorage.setItem("sf-flower-rush-best",String(result));}catch{}}},[round.finished,round.score,best]);
  useEffect(()=>{if(!round.finished||!round.expiresAt)return;const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t);},[round.finished,round.expiresAt]);
  useEffect(()=>{if(!round.finished||!token)return;let active=true;const refresh=()=>{if(document.visibilityState==="visible")void call(token,"view").then(data=>{if(active){setRound(data);setNow(Date.now());}}).catch(()=>{});};document.addEventListener("visibilitychange",refresh);return()=>{active=false;document.removeEventListener("visibilitychange",refresh);};},[token,round.finished,call]);
  async function start(replay=false){
    if(pending.current)return;pending.current=true;setBusy(true);setSelected(null);setMatching(null);setCopied(null);setError(false);setSeconds(RUSH_SECONDS);setBurst(0);
    try{if(token){setRound(await call(token,replay?"replay":"start",undefined,undefined,undefined,replay?round.attempt:undefined));}else{if(replay){setBest(Math.max(best,round.score));}
      local.current=rushStart(Math.floor(Math.random()*2147483647));setRound({...initial,board:local.current.board,endsAt:Date.now()+RUSH_SECONDS*1000});}}
    catch{setError(true);}finally{pending.current=false;setBusy(false);}
  }
  async function retry(){if(!token){await start(true);return;}if(pending.current)return;pending.current=true;setBusy(true);try{const data=await call(token,"view");setRound(data);setNow(Date.now());setError(false);}catch{setError(true);}finally{pending.current=false;setBusy(false);}}
  async function tap(index:number){
    if(pending.current||error||round.finished||!round.board||!round.endsAt||seconds===0)return;
    if(selected===null||selected===index){setSelected(selected===index?null:index);return;}
    const near=Math.abs(selected-index)===6||(Math.abs(selected-index)===1&&Math.floor(selected/6)===Math.floor(index/6));
    if(!near||round.board[selected]!==round.board[index]){setSelected(index);return;}
    const a=selected;setSelected(null);setError(false);pending.current=true;setMatching([a,index]);
    try{if(token){const data=await call(token,"move",a,index,round.moves,round.attempt);if(data.score>round.score)setBurst(x=>x+1);setRound(data);}
      else if(local.current){const next=rushMove(local.current,a,index);if(next){local.current=next;setRound(r=>({...r,board:next.board,score:next.score,combo:next.combo,moves:next.moves}));setBurst(x=>x+1);}}}
    catch{setError(true);}finally{pending.current=false;setMatching(null);}
  }
  async function copyCode(){
    if(!round.code)return;
    try{await navigator.clipboard.writeText(round.code);setCopied("yes");}
    catch{codeRef.current?.focus();codeRef.current?.select();try{setCopied(document.execCommand("copy")?"yes":"failed");}catch{setCopied("failed");}}
  }
  const progress=Math.max(round.percent,rushPercent(round.score));
  const started=!!round.board&&!round.finished;
  const nextTier=[...RUSH_TIERS].reverse().find(t=>(token?round.bestScore:round.score)<t.score);
  const status=rushVoucherStatus(round,!!token,now||0);
  const prizeRound=!!token&&round.live;
  const canReplay=!token||round.attempt<RUSH_ATTEMPTS&&!round.redeemed&&(!round.live||round.active)&&(!round.expiresAt||now<round.expiresAt);
  const expiry=round.expiresAt?new Intl.DateTimeFormat(locale==="zh"?"zh-CN":locale,{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",hour12:false,timeZone:"Asia/Ho_Chi_Minh"}).format(round.expiresAt)+" ICT":null;
  async function returnToPrize(){
    setFreePlay(false);
    if(token){try{const data=await call(token,"view");setRound(data);setNow(Date.now());}catch{/* Keep the already verified result; expiry is checked locally. */}}
  }
  if(freePlay&&!casualOnly)return <FlowerRush locale={locale} casualOnly savedVoucher={{round,now}} onReturn={()=>void returnToPrize()}/>;
  const savedStatus=savedVoucher?rushVoucherStatus(savedVoucher.round,true,savedVoucher.now):"none";
  return <main className={styles.shell} lang={locale==="zh"?"zh-CN":locale} data-flower-rush="2">
    <header className={styles.header}><Image src="/brand/wordmark-stacked-white.png" alt="Sisters Flowers" width={118} height={75} priority/><a href={chat}>{c.back} ↗</a></header>
    <div className={styles.hero}><span className={styles.tag}>IVORY · MINI GAME</span><h1>Flower <em>Rush</em><span>✦</span></h1><p>{c.subtitle}</p></div>
    {casualOnly&&savedVoucher&&<aside className={styles.savedVoucher}>
      {savedVoucher.round.live&&savedVoucher.round.percent>0&&savedVoucher.round.code?<div>
        <strong>{v.voucher} · {savedVoucher.round.percent}%</strong>
        <span>{savedVoucher.round.code}</span>
        {savedStatus==="expired"||savedStatus==="redeemed"||savedStatus==="inactive"?<small>{v[savedStatus]}</small>:null}
      </div>:<strong>{v.freeAfter}</strong>}
      <button type="button" className={styles.savedVoucherButton} onClick={onReturn}>{savedVoucher.round.live&&savedVoucher.round.code?v.backVoucher:v.backResult} ↗</button>
    </aside>}
    {!ready?<p className={styles.notice}>{c.loading}</p>:<>
      <div className={styles.stats}><div><small>{c.score}</small><b>{round.score}</b></div><div className={seconds<=5&&started?styles.urgent:""}><small>{c.time}</small><b>{round.finished?0:seconds}<i>s</i></b></div><div><small>{c.best}</small><b>{token?round.bestScore:Math.max(best,round.score)}</b></div></div>
      {token&&<p className={styles.instructions}>{v.attempt} {Math.max(round.attempt,1)} / {RUSH_ATTEMPTS}</p>}
      <div className={styles.timer}><span style={{width:((round.finished?0:seconds)/RUSH_SECONDS*100)+"%"}}/></div>
      {prizeRound&&<div className={styles.progress}><strong>{nextTier?v.next+" · "+nextTier.percent+"%":v.max}</strong><div>{[...RUSH_TIERS].reverse().map(t=><span key={t.percent} className={progress>=t.percent?styles.achieved:""}>{t.percent}%</span>)}</div></div>}
      <section className={styles.stage}>
      {round.finished?<div className={styles.result}>
        <div className={styles.fireworks} aria-hidden="true">{Array.from({length:40},(_,i)=><i key={i} style={{"--angle":(i*137.5)+"deg","--distance":(95+i%6*29)+"px","--delay":(i%9*0.12)+"s","--color":["#b0542c","#e5a944","#c7658b","#66966d","#f7df9d"][i%5]} as React.CSSProperties}/>)}</div>
        <div className={styles.trophy}><Bloom kind={0}/><Bloom kind={1}/><Bloom kind={2}/></div><h2>{c.result}</h2><b className={styles.finishScore}>{round.score} <small>{c.score}</small></b>
        {prizeRound&&round.percent>0?<div className={styles.reward}>
          <span className={styles.voucherBrand}>SISTERS FLOWERS · ĐÀ NẴNG</span>
          <h3>{v.voucher}</h3>
          <div className={styles.percent}>{round.percent}<span>%</span></div>
          {round.code&&token&&<div className={styles.rewardCode}><input readOnly ref={codeRef} aria-label={v.voucher} value={round.code} onFocus={e=>e.currentTarget.select()}/><button type="button" onClick={copyCode}>{copied==="yes"?v.copied:v.copy}</button></div>}
          {copied==="failed"&&<p className={styles.notice} role="status">{v.copyFailed}</p>}
          {expiry&&token&&<p className={styles.expiry}>{v.expires}: {expiry}</p>}
          {status==="expired"||status==="redeemed"||status==="inactive"?<p className={styles.notice}>{v[status]}</p>:null}
        </div>:<p>{c.noReward}</p>}
        {status==="available"&&<><p className={styles.notice}>{c.staff}</p><a className={styles.primary} href={chat}>{v.use} →</a></>}
        <a className={status==="available"?styles.secondary:styles.primary} href={shopUrl(locale,!!token||casualOnly)}>{v.browse} →</a>
        {canReplay&&<button className={styles.secondary} onClick={()=>start(true)}>{c.replay} ↻{token?" ("+(RUSH_ATTEMPTS-round.attempt)+" "+v.left+")":""}</button>}
        {token&&!canReplay&&<button className={styles.secondary} disabled={busy} onClick={()=>setFreePlay(true)}>{v.freePlay} ↻</button>}
        <a className={styles.back} href={chat}>{c.back} ↗</a>
      </div>:!started?<div className={styles.intro}><div className={styles.bouquet}>{[1,0,2,3,5].map(f=><span key={f}><Bloom kind={f}/></span>)}</div><h2>{c.ready}</h2><p>{c.rules}</p>
      {!error&&<button className={styles.primary} disabled={busy} onClick={()=>start()}>{c.start} ✦</button>}
      <p className={styles.notice}>{prizeRound?c.terms:casualOnly?v.freeAfter:c.practice}</p></div>:<>
        <div className={styles.combo} key={burst}>{matching?v.matching:round.combo>1?("✦ "+c.combo+" ×"+round.combo):"✿"}</div>
        <div className={styles.board} aria-busy={!!matching}>{round.board?.map((f,i)=><button type="button" key={i} data-kind={f} className={matching?.includes(i)?styles.matching:selected===i?styles.selected:""} aria-pressed={selected===i} aria-label={c.flowers[f]+" "+(i+1)} onClick={()=>tap(i)} disabled={seconds===0||error}><Bloom kind={f}/></button>)}</div>
        <p className={styles.instructions}>{c.rules}</p>
      </>}
      {error&&<div role="alert" className={styles.notice}>{c.error} <button className={styles.retry} onClick={round.endsAt&&seconds===0?finish:retry}>{v.retry}</button>{!started&&!token&&<button className={styles.retry} onClick={()=>start(true)}>{c.replay}</button>}</div>}
      </section>
      <p className={styles.footer}>{prizeRound?c.terms:casualOnly?v.freeAfter:c.practice}</p>
      {!round.finished&&<a className={styles.back} href={chat}>{c.back} ↗</a>}
    </>}
  </main>;
}

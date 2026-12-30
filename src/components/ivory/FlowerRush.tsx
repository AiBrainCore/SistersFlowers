"use client";
import {useState,useEffect,useRef,useCallback} from "react";
import Image from "next/image";
import type {Locale} from "@/i18n/config";
import {rushCopy} from "@/features/ivory/flower-rush-copy";
import {RUSH_SECONDS,RUSH_FLOWERS,RUSH_TIERS,rushStart,rushMove,rushPercent,type RushState} from "@/features/ivory/flower-rush";
import styles from "./flower-rush.module.css";
type Round={board:number[]|null;score:number;combo:number;moves:number;endsAt:number|null;finished:boolean;percent:number;code:string|null;live:boolean;expiresAt:number|null};
const initial:Round={board:null,score:0,combo:0,moves:0,endsAt:null,finished:false,percent:0,code:null,live:false,expiresAt:null};
const chat="https://m.me/134018413136950";
export default function FlowerRush({locale}:{locale:Locale}){
  const c=rushCopy[locale];const [token,setToken]=useState("");const [ready,setReady]=useState(false);
  const [round,setRound]=useState<Round>(initial);const [seconds,setSeconds]=useState(RUSH_SECONDS);const [selected,setSelected]=useState<number|null>(null);
  const [best,setBest]=useState(0);const [busy,setBusy]=useState(false);const [error,setError]=useState(false);const [burst,setBurst]=useState(0);
  const local=useRef<RushState|null>(null);const pending=useRef(false);
  const call=useCallback(async(t:string,action:string,a?:number,b?:number)=>{
    const res=await fetch("/api/ivory/flower-rush",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({token:t,action,a,b}),cache:"no-store"});
    if(!res.ok)throw new Error("Round unavailable");const data=await res.json();if(!data.ok)throw new Error("Round unavailable");return {...data,endsAt:data.endsAt===null?null:Date.now()+Math.max(0,data.endsAt-data.serverTime)} as Round;
  },[]);
  useEffect(()=>{let cancelled=false;void(async()=>{
    const t=new URLSearchParams(window.location.hash.slice(1)).get("play")||"";
    try{const b=Number(localStorage.getItem("sf-flower-rush-best")||0);if(!cancelled&&Number.isFinite(b))setBest(b);}catch{}
    if(t){try{const data=await call(t,"view");if(!cancelled){setToken(t);setRound(data);}}catch{if(!cancelled)setError(true);}}
    if(!cancelled)setReady(true);
  })();return()=>{cancelled=true;};},[call]);
  const finish=useCallback(async()=>{
    if(pending.current)return;pending.current=true;setBusy(true);setError(false);
    try{if(token){const data=await call(token,"finish");setRound(data);}else{setRound(r=>({...r,finished:true,percent:rushPercent(r.score)}));}}catch{setError(true);}finally{pending.current=false;setBusy(false);}
  },[call,token]);
  useEffect(()=>{if(!round.endsAt||round.finished)return;const tick=()=>{const left=Math.max(0,Math.ceil((round.endsAt!-Date.now())/1000));setSeconds(left);if(left===0&&!pending.current&&!error)void finish();};const interval=setInterval(tick,150);return()=>clearInterval(interval);},[round.endsAt,round.finished,finish,error]);
  useEffect(()=>{if(round.finished){const result=Math.max(best,round.score);try{localStorage.setItem("sf-flower-rush-best",String(result));}catch{}}},[round.finished,round.score,best]);
  async function start(practice=false){
    if(pending.current)return;pending.current=true;setBusy(true);setSelected(null);setError(false);setSeconds(RUSH_SECONDS);setBurst(0);
    try{if(token&&!practice){setRound(await call(token,"start"));}else{if(practice){setBest(Math.max(best,round.score));setToken("");window.history.replaceState(null,"",window.location.pathname);}
      local.current=rushStart(Math.floor(Math.random()*2147483647));setRound({...initial,board:local.current.board,endsAt:Date.now()+RUSH_SECONDS*1000});}}
    catch{setError(true);}finally{pending.current=false;setBusy(false);}
  }
  async function tap(index:number){
    if(pending.current||round.finished||!round.board||!round.endsAt||seconds===0)return;
    if(selected===null||selected===index){setSelected(selected===index?null:index);return;}
    const near=Math.abs(selected-index)===6||(Math.abs(selected-index)===1&&Math.floor(selected/6)===Math.floor(index/6));
    if(!near||round.board[selected]!==round.board[index]){setSelected(index);return;}
    const a=selected;setSelected(null);setError(false);pending.current=true;setBusy(true);
    try{if(token){const data=await call(token,"move",a,index);if(data.score>round.score)setBurst(x=>x+1);setRound(data);}
      else if(local.current){const next=rushMove(local.current,a,index);if(next){local.current=next;setRound(r=>({...r,board:next.board,score:next.score,combo:next.combo,moves:next.moves}));setBurst(x=>x+1);}}}
    catch{setError(true);}finally{pending.current=false;setBusy(false);}
  }
  const progress=round.finished?round.percent:rushPercent(round.score);
  const started=!!round.board&&!round.finished;
  return <main className={styles.shell} lang={locale==="zh"?"zh-CN":locale}>
    <header className={styles.header}><Image src="/brand/wordmark-stacked-citrus-black.png" alt="Sisters Flowers" width={118} height={75} priority/><a href={chat}>{c.back} ↗</a></header>
    <div className={styles.hero}><span className={styles.tag}>IVORY · MINI GAME</span><h1>Flower <em>Rush</em><span>✦</span></h1><p>{c.subtitle}</p></div>
    {!ready?<p className={styles.notice}>{c.loading}</p>:<>
      <div className={styles.stats}><div><small>{c.score}</small><b>{round.score}</b></div><div className={seconds<=5&&started?styles.urgent:""}><small>{c.time}</small><b>{round.finished?0:seconds}<i>s</i></b></div><div><small>{c.best}</small><b>{Math.max(best,round.score)}</b></div></div>
      <div className={styles.timer}><span style={{width:((round.finished?0:seconds)/RUSH_SECONDS*100)+"%"}}/></div>
      <div className={styles.progress}><strong>{token&&round.live?c.reward:locale==="vi"?"Mốc điểm":locale==="ru"?"Уровень":locale==="ko"?"레벨":locale==="zh"?"等级":"Level"} {progress}%</strong><div>{[...RUSH_TIERS].reverse().map(t=><span key={t.percent} className={round.score>=t.score?styles.achieved:""}>{t.percent}%</span>)}</div></div>
      <section className={styles.stage}>
      {round.finished?<div className={styles.result}>
        <div className={styles.fireworks} aria-hidden="true">{Array.from({length:54},(_,i)=><i key={i} style={{"--angle":(i*137.5)+"deg","--distance":(95+i%6*29)+"px","--delay":(i%9*0.15)+"s","--color":["#b0542c","#e5a944","#c7658b","#66966d","#f7df9d"][i%5]} as React.CSSProperties}/>)}</div>
        <div className={styles.trophy}>💐</div><h2>{c.result}</h2><b className={styles.finishScore}>{round.score}</b>
        {round.percent>0?<div className={styles.reward}>{round.percent}%<small>{token?(round.live?c.reward:c.test):c.practice}</small>{token&&round.code&&<code>{round.code}</code>}</div>:<p>{c.noReward}</p>}
        {token&&round.live&&round.percent>0&&<p className={styles.notice}>{c.staff}</p>}
        <button className={styles.primary} onClick={()=>start(true)}>{c.replay} ↻</button><a className={styles.secondary} href={chat}>{c.back} →</a>
      </div>:!started?<div className={styles.intro}><div className={styles.bouquet}><span>🌷</span><span>🌹</span><span>🌻</span><span>🌸</span><span>🌼</span></div><h2>{c.ready}</h2><p>{c.rules}</p><button className={styles.primary} disabled={busy} onClick={()=>start()}>{c.start} ✦</button><p className={styles.notice}>{token?(round.live?c.terms:c.test):c.practice}</p></div>:<>
        <div className={styles.combo} key={burst}>{round.combo>1?("✦ "+c.combo+" ×"+round.combo):"✿"}</div>
        <div className={styles.board}>{round.board?.map((f,i)=><button type="button" key={i} className={selected===i?styles.selected:""} aria-pressed={selected===i} aria-label={c.flowers[f]+" "+(i+1)} onClick={()=>tap(i)} disabled={busy||seconds===0}>{RUSH_FLOWERS[f]}</button>)}</div>
        <p className={styles.instructions}>{c.rules}</p>
      </>}
      {error&&<div role="alert" className={styles.notice}>{c.error} {round.endsAt&&seconds===0?<button onClick={finish}>{c.loading}</button>:!started?<button onClick={()=>start(true)}>{c.replay}</button>:null}</div>}
      </section>
      <p className={styles.footer}>{token&&round.live?c.terms:token?c.test:c.practice}</p>
      <a className={styles.back} href={chat}>{c.back} ↗</a>
    </>}
  </main>;
}

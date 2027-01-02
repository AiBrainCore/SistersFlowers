import type { IvoryChannel } from "./types";

export type IvoryPhase = "conversation"|"customer_save"|"locale"|"service_hours"|"ownership"|"plan"|"catalog_read"|"catalog_rank"|"ownership_recheck"|"assistant_save";
export type IvoryTimingReport = {channel:IvoryChannel;totalMs:number;phases:Partial<Record<IvoryPhase,number>>;catalogRows?:number;failed?:boolean};

/** Aggregate durations only. No messages, IDs, customer addresses, SKUs or raw errors. */
export function ivoryTiming(channel:IvoryChannel, clock:()=>number=()=>performance.now()){
  const start=clock();
  const phases:Partial<Record<IvoryPhase,number>>={};
  let catalogRows:number|undefined;
  function record(phase:IvoryPhase,ms:number,rows?:number){
    phases[phase]=(phases[phase]||0)+Math.max(0,Math.round(ms));
    if(phase==="catalog_read"&&rows!=null)catalogRows=Math.max(0,Math.floor(rows));
  }
  async function measure<T>(phase:IvoryPhase,fn:()=>Promise<T>){
    const at=clock();
    try{return await fn()}finally{record(phase,clock()-at)}
  }
  function report(failed=false):IvoryTimingReport{
    return {channel,totalMs:Math.max(0,Math.round(clock()-start)),phases:{...phases},...(catalogRows!=null?{catalogRows}:{}),...(failed?{failed:true}:{})};
  }
  function finish(failed=false){if(process.env.NODE_ENV==="production")console.info("[ivory-timing]",JSON.stringify(report(failed)))}
  return {record,measure,report,finish};
}

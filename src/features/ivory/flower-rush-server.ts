import {createHash,randomBytes,randomInt} from "node:crypto";
import {prisma} from "@/lib/db";
import {rushStart,rushMove,rushPercent,rushVoucherStatus,RUSH_SECONDS,type RushState} from "./flower-rush";
import type {IvoryFlowerRush} from "@prisma/client";
const hash=(value:string)=>createHash("sha256").update(value).digest("hex");
const LIMIT=24*60*60*1000;
export function rushCampaign(){
  // Rewards are never advertised as spendable unless a reviewed promotion has been explicitly enabled.
  const id=process.env.IVORY_FLOWER_RUSH_REWARD_CAMPAIGN?.trim();
  return id && /^[A-Za-z0-9_-]{1,40}$/.test(id) ? {campaign:"live:"+id,live:true} : {campaign:"test",live:false};
}
/** Server-only, evaluated on each staff request; expired/paused rewards have no redeem form. */
export function staffRushVoucherStatus(row:Pick<IvoryFlowerRush,"rewardCode"|"rewardPercent"|"rewardIsLive"|"campaign"|"redeemedAt"|"rewardExpiresAt">){
  const campaign=rushCampaign();
  return rushVoucherStatus({code:row.rewardCode,percent:row.rewardPercent,live:row.rewardIsLive,active:campaign.live&&campaign.campaign===row.campaign,redeemed:!!row.redeemedAt,expiresAt:row.rewardExpiresAt?.getTime()??null},true,Date.now());
}
export async function createRushInvitation(conversationId:string){
  const c=await prisma.ivoryConversation.findUnique({where:{id:conversationId},select:{channel:true,citySlug:true,status:true}});
  if(c?.channel!=="messenger"||c.citySlug!=="danang"||c.status!=="waiting_staff")return null;
  const {campaign,live}=rushCampaign();
  const token=randomBytes(32).toString("base64url");
  const res=await prisma.ivoryFlowerRush.createMany({data:{conversationId,campaign,tokenHash:hash(token),rewardIsLive:live},skipDuplicates:true});
  if(res.count!==1)return null;
  return {token,campaign,live};
}
export async function createRushInvite(conversationId:string){
  return (await createRushInvitation(conversationId))?.token ?? null;
}
function view(row:IvoryFlowerRush){
  const state=row.state as unknown as RushState|null;
  return {serverTime:Date.now(),board:state?.board??null,score:state?.score??0,combo:state?.combo??0,moves:state?.moves??0,endsAt:row.endsAt?.getTime()??null,finished:!!row.finishedAt,percent:row.rewardPercent,code:row.rewardCode,live:row.rewardIsLive,active:row.rewardIsLive&&rushCampaign().campaign===row.campaign&&rushCampaign().live,redeemed:!!row.redeemedAt,expiresAt:row.rewardExpiresAt?.getTime()??null};
}
export async function rushAction(input:{token:string;action:"view"|"start"|"move"|"finish";a?:number;b?:number;expectedMoves?:number}){
  if(!/^[A-Za-z0-9_-]{43}$/.test(input.token))return null;
  const row=await prisma.ivoryFlowerRush.findUnique({where:{tokenHash:hash(input.token)},include:{conversation:{select:{channel:true,citySlug:true,status:true}}}});
  if(!row||row.conversation.channel!=="messenger"||row.conversation.citySlug!=="danang")return null;
  // A completed voucher remains viewable for its whole validity window, even
  // when the customer played near the end of the original invitation lifetime.
  const tokenExpiresAt=Math.max(row.createdAt.getTime()+LIMIT,row.rewardExpiresAt?.getTime()??0);
  if(Date.now()>tokenExpiresAt)return null;
  const now=new Date();
  if(input.action==="view"||row.finishedAt)return view(row);
  if(input.action==="start"){
    if(row.startedAt)return view(row);
    if(!["waiting_staff","staff"].includes(row.conversation.status))return null;
    await prisma.ivoryFlowerRush.updateMany({where:{id:row.id,startedAt:null},data:{startedAt:now,endsAt:new Date(now.getTime()+RUSH_SECONDS*1000),state:rushStart(randomInt(1,2147483647)),version:{increment:1}}});
  }else if(input.action==="move"){
    if(!row.startedAt||!row.endsAt||now>=row.endsAt||!row.state||row.lastMoveAt&&now.getTime()-row.lastMoveAt.getTime()<180)return view(row);
    const previous=row.state as unknown as RushState;
    if(input.expectedMoves!==undefined&&input.expectedMoves!==previous.moves)return view(row);
    const state=rushMove(previous,input.a??-1,input.b??-1);
    if(!state)return view(row);
    const updated=await prisma.ivoryFlowerRush.updateMany({where:{id:row.id,version:row.version,finishedAt:null},data:{state,lastMoveAt:now,version:{increment:1}}});
    // A successful optimistic write already proves the authoritative state.
    // Avoid an extra database round trip on every valid pair; conflicts still reload.
    if(updated.count===1)return view({...row,state,lastMoveAt:now,version:row.version+1});
  }else if(input.action==="finish"){
    if(!row.startedAt||!row.endsAt||now<row.endsAt)return view(row);
    const state=row.state as unknown as RushState;
    const percent=rushPercent(state?.score||0);
    const live=row.rewardIsLive && rushCampaign().campaign===row.campaign && rushCampaign().live;
    await prisma.ivoryFlowerRush.updateMany({where:{id:row.id,version:row.version,finishedAt:null},data:{finishedAt:now,rewardPercent:percent,rewardIsLive:live,rewardCode:percent>0?(live?"FR-":"FR-TEST-")+randomBytes(8).toString("hex").toUpperCase():null,rewardExpiresAt:percent>0?new Date(now.getTime()+LIMIT):null,version:{increment:1}}});
  }
  const latest=await prisma.ivoryFlowerRush.findUniqueOrThrow({where:{id:row.id}});
  return view(latest);
}


/** Staff confirms the already quoted price and records a single redemption, never modifies payment totals. */
export async function recordRushRedemption(input:{conversationId:string;rewardId:string;orderReference:string;staffId:string}){
  const campaign=rushCampaign();if(!campaign.live)return false;
  try{return await prisma.$transaction(async tx=>{
    const order=await tx.order.findFirst({where:{OR:[{reference:input.orderReference},{saleCode:input.orderReference}],branch:{city:{slug:"danang"}},source:"studio",acquisitionSource:"facebook",status:{not:"cancelled"}},select:{id:true,notes:true}});
    if(!order)return false;
    const reward=await tx.ivoryFlowerRush.findFirst({where:{id:input.rewardId,conversationId:input.conversationId,conversation:{channel:"messenger",citySlug:"danang"},campaign:campaign.campaign,rewardIsLive:true,rewardPercent:{gt:0},finishedAt:{not:null},rewardExpiresAt:{gt:new Date()},redeemedAt:null}});
    if(!reward)return false;
    const used=await tx.ivoryFlowerRush.updateMany({where:{id:reward.id,redeemedAt:null,rewardExpiresAt:{gt:new Date()}},data:{redeemedAt:new Date(),redeemedOrderId:order.id}});
    if(used.count!==1)return false;
    await tx.ivoryMessage.create({data:{conversationId:input.conversationId,role:"system",staffId:input.staffId,body:"Flower Rush "+reward.rewardPercent+"% · "+reward.rewardCode+" · redeemed on "+input.orderReference}});
    await tx.order.update({where:{id:order.id},data:{notes:[order.notes,"Flower Rush "+reward.rewardCode+" · "+reward.rewardPercent+"% verified by florist"].filter(Boolean).join("\n")}});
    return true;
  });}catch{return false;}
}

import assert from "node:assert/strict";
import {test} from "node:test";
import {randomUUID} from "node:crypto";
import {rushStart,rushMove,rushPairs,rushPercent,rushRewardAmount,rushVoucherStatus} from "./flower-rush";
test("boards always have a legal match, scoring is deterministic and bounded",()=>{
  for(let seed=1;seed<=50;seed++){
    let s=rushStart(seed);
    for(let i=0;i<30;i++){
      const pair=rushPairs(s.board)[0];assert.ok(pair);
      const next=rushMove(s,...pair);assert.ok(next);assert.deepEqual(next,rushMove(s,...pair));assert.equal(next.moves,i+1);assert.ok(next.score>s.score);s=next;
    }
    assert.equal(s.board.length,36);assert.ok(s.board.every(n=>n>=0&&n<6));
  }
  const s=rushStart(1);assert.equal(rushMove(s,5,6),null);assert.equal(rushMove(s,-1,0),null);assert.equal(rushMove(s,2,2),null);
  assert.deepEqual([0,199,200,499,500,799,800,1199,1200,1599,1600,99999].map(rushPercent),[0,0,2,2,4,4,6,6,8,8,10,10]);
  assert.equal(rushPercent(780),4);
  assert.equal(rushPercent(1340),8);
  assert.equal(rushRewardAmount(2000000,10),100000);
});
const dbUrl=process.env.DATABASE_URL||"";
const testDb=/^postgres(?:ql)?:\/\/[^/]+@(?:127\.0\.0\.1|localhost):\d+\/sf_(?:ci|ivory_test)(?:\?|$)/.test(dbUrl);
test("one invitation per campaign, authoritative score, no early reward, concurrent finish, test vouchers nonredeemable",{skip:!testDb},async()=>{
  const {prisma}=await import("@/lib/db");const {createRushInvite,rushAction}=await import("./flower-rush-server");
  const thread=await prisma.ivoryConversation.create({data:{channel:"messenger",externalUserId:"rush-"+randomUUID(),citySlug:"danang",status:"waiting_staff"}});
  const other=await prisma.ivoryConversation.create({data:{channel:"messenger",externalUserId:"rush-"+randomUUID(),citySlug:"dalat",status:"waiting_staff"}});
  try{
    delete process.env.IVORY_FLOWER_RUSH_REWARD_CAMPAIGN;
    assert.equal(await createRushInvite(other.id),null);
    const tokens=await Promise.all(Array.from({length:4},()=>createRushInvite(thread.id)));const token=tokens.find(Boolean)!;assert.equal(tokens.filter(Boolean).length,1);
    assert.equal(await rushAction({token:"fake",action:"start"}),null);
    let result:Awaited<ReturnType<typeof rushAction>>=await rushAction({token,action:"start"});assert.ok(result?.board);
    assert.equal((await rushAction({token,action:"finish"}))?.finished,false);
    for(let i=0;i<6;i++){
      const pair:[number,number]=rushPairs(result!.board!)[0];assert.ok(pair);
      await prisma.ivoryFlowerRush.updateMany({where:{conversationId:thread.id},data:{lastMoveAt:new Date(Date.now()-250)}});
      const input:Parameters<typeof rushAction>[0]={token,action:"move",a:pair[0],b:pair[1],expectedMoves:i};
      if(i===0){const both=await Promise.all([rushAction(input),rushAction(input)]);assert.ok(both.every(r=>r?.moves===1));result=both[0];}
      else result=await rushAction(input);
      assert.equal(result?.moves,i+1);
    }
    assert.equal(result!.score,380);
    const replayPair=rushPairs(result!.board!)[0];
    await prisma.ivoryFlowerRush.updateMany({where:{conversationId:thread.id},data:{lastMoveAt:new Date(Date.now()-250)}});
    assert.equal((await rushAction({token,action:"move",a:replayPair[0],b:replayPair[1],expectedMoves:0}))?.moves,6);
    assert.equal((await rushAction({token,action:"move",a:0,b:0}))?.score,result!.score);
    await prisma.ivoryFlowerRush.updateMany({where:{conversationId:thread.id},data:{endsAt:new Date(Date.now()-1000)}});
    const results=await Promise.all([rushAction({token,action:"finish"}),rushAction({token,action:"finish"})]);
    assert.ok(results.every(r=>r?.finished&&r.percent===2&&!r.live&&r.code));
    assert.equal(results[0]?.code,results[1]?.code);assert.match(results[0]!.code!,/^FR-TEST-/);assert.equal(results[0]!.active,false);assert.equal(results[0]!.redeemed,false);
    assert.equal((await rushAction({token,action:"move",a:0,b:1}))?.score,result!.score);
    await prisma.ivoryFlowerRush.updateMany({where:{conversationId:thread.id},data:{createdAt:new Date(Date.now()-25*60*60*1000)}});
    assert.equal((await rushAction({token,action:"view"}))?.code,results[0]?.code);
  }finally{await prisma.ivoryConversation.deleteMany({where:{id:{in:[thread.id,other.id]}}});}
});


test("live reward can be recorded only once against an eligible actual DN order; test prize can never be recorded",{skip:!testDb},async()=>{
  const {prisma}=await import("@/lib/db");const {recordRushRedemption}=await import("./flower-rush-server");
  const id=randomUUID(),previous=process.env.IVORY_FLOWER_RUSH_REWARD_CAMPAIGN;
  process.env.IVORY_FLOWER_RUSH_REWARD_CAMPAIGN="test-"+id.slice(0,8);
  await prisma.city.createMany({data:{slug:"danang",nameEn:"Da Nang",nameVi:"Đà Nẵng"},skipDuplicates:true});
  const city=await prisma.city.findUniqueOrThrow({where:{slug:"danang"}});
  const branch=await prisma.branch.create({data:{cityId:city.id,slug:"rush-"+id,nameEn:"Test",nameVi:"Test"}});
  const c=await prisma.ivoryConversation.create({data:{channel:"messenger",externalUserId:"rush-"+id,citySlug:"danang",status:"staff"}});
  const order=await prisma.order.create({data:{reference:"rush-"+id,source:"studio",acquisitionSource:"facebook",branchId:branch.id,locale:"vi",customerName:"Test",phone:"—",zone:"danang",address:"Test",subtotal:450000,deliveryTotal:450000}});
  try{
    const data={conversationId:c.id,tokenHash:"test-"+id,campaign:"live:"+process.env.IVORY_FLOWER_RUSH_REWARD_CAMPAIGN,finishedAt:new Date(),rewardPercent:10,rewardCode:"FR-"+id,rewardExpiresAt:new Date(Date.now()+100000),rewardIsLive:false};
    const reward=await prisma.ivoryFlowerRush.create({data});
    const input={conversationId:c.id,rewardId:reward.id,orderReference:order.reference,staffId:"test-manager"};
    assert.equal(await recordRushRedemption(input),false);
    await prisma.ivoryFlowerRush.update({where:{id:reward.id},data:{rewardIsLive:true}});
    assert.equal(await recordRushRedemption({...input,orderReference:"wrong"}),false);
    const result=await Promise.all([recordRushRedemption(input),recordRushRedemption(input)]);
    assert.equal(result.filter(Boolean).length,1);
    assert.equal(await recordRushRedemption(input),false);
    const checked=await prisma.order.findUniqueOrThrow({where:{id:order.id}});assert.equal(checked.subtotal,450000);assert.equal(checked.deliveryTotal,450000);assert.match(checked.notes||"",/Flower Rush/);
  }finally{
    if(previous===undefined)delete process.env.IVORY_FLOWER_RUSH_REWARD_CAMPAIGN;else process.env.IVORY_FLOWER_RUSH_REWARD_CAMPAIGN=previous;
    await prisma.ivoryConversation.delete({where:{id:c.id}});await prisma.order.delete({where:{id:order.id}});await prisma.branch.delete({where:{id:branch.id}});
  }
});

test("voucher display distinguishes practice, test, expired, used and inactive offers",()=>{
  const now=100_000;
  const round={code:"FR-123",percent:5,live:true,active:true,redeemed:false,expiresAt:now+1000};
  assert.equal(rushVoucherStatus(round,false,now),"practice");
  assert.equal(rushVoucherStatus({...round,code:null},true,now),"none");
  assert.equal(rushVoucherStatus({...round,live:false},true,now),"test");
  assert.equal(rushVoucherStatus({...round,redeemed:true},true,now),"redeemed");
  assert.equal(rushVoucherStatus(round,true,now+1000),"expired");
  assert.equal(rushVoucherStatus({...round,active:false},true,now),"inactive");
  assert.equal(rushVoucherStatus(round,true,now),"available");
});

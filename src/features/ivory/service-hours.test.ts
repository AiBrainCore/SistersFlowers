import assert from "node:assert/strict";
import {test} from "node:test";
import {defaultServiceHours,serviceIsOpen,nextOpening,formatLocalTime,workMinutes,estimateService,validServiceHours,markIvoryOrderUrl,serviceSlots,serviceCopy} from "./service-hours";
import {rushHandoffPrompt} from "./flower-rush-copy";
import {buildIvoryReply} from "./reply";
import {messengerGuideBlocks} from "./messenger-guide";
import {ivoryGuide} from "./guidance";
import {randomUUID} from "node:crypto";
const settings={...defaultServiceHours,enabled:true};
const date=(time:string)=>new Date(time+"+07:00");

test("Asia/Saigon schedule uses inclusive open and exclusive close; disabled is legacy daytime",()=>{
  assert.equal(serviceIsOpen(settings,date("2026-12-31T06:59:59")),false);
  assert.equal(serviceIsOpen(settings,date("2026-12-31T07:00:00")),true);
  assert.equal(serviceIsOpen(settings,date("2026-12-31T20:59:59")),true);
  assert.equal(serviceIsOpen(settings,date("2026-12-31T21:00:00")),false);
  assert.equal(serviceIsOpen(defaultServiceHours,date("2026-12-31T22:00:00")),true);
  assert.equal(nextOpening(settings,date("2026-12-31T23:59:00")).toISOString(),"2027-01-01T00:00:00.000Z");
  assert.equal(formatLocalTime(nextOpening(settings,date("2027-01-01T02:00:00"))),"07:00");
  assert.equal(validServiceHours(settings),true);
  assert.equal(validServiceHours({...settings,opensAt:"21:00",closesAt:"07:00"}),false);
  assert.equal(validServiceHours({...settings,simpleMinutes:180}),false);
  assert.deepEqual(serviceSlots({...settings,opensAt:"07:10",closesAt:"07:40"}),["07:15","07:30"]);
});
test("overnight order cannot promise 07:00; preparation, size, quantity and route buffer are additive",()=>{
  const now=date("2026-12-31T23:30:00");
  const small=workMinutes(settings,{productType:"bouquet",size:"sm",qty:1});
  const medium=workMinutes(settings,{productType:"bouquet",size:"md",qty:2});
  assert.equal(small,45);assert.equal(medium,180);
  assert.equal(workMinutes(settings,{productType:"stand-congrats",qty:1}),120);
  assert.equal(workMinutes(settings,{qty:1,kind:"addon"}),0);
  const pick=estimateService(settings,now,"2027-01-01",small,0,false)!;
  assert.equal(formatLocalTime(pick.earliest),"07:45");
  assert.equal(pick.productionDate,"2027-01-01");
  const delivery=estimateService(settings,now,"2027-01-01",small,90,true)!;
  assert.equal(formatLocalTime(delivery.earliest),"10:00");
  const rollover=estimateService(settings,date("2027-01-01T20:40:00"),"2027-01-01",120,0,true)!;
  assert.equal(rollover.productionDate,"2027-01-02");
  assert.equal(formatLocalTime(rollover.earliest),"09:45");
  assert.equal(estimateService(settings,now,"2027-01-01",1000,0,true),null);
  const late=estimateService(settings,now,"2027-01-01",45,840,true)!;
  assert.equal(late.productionDate,"2027-01-02");
  // A previously scheduled order must not delay a future date after its workday,
  // but work scheduled on the requested day consumes capacity.
  const future=estimateService(settings,now,"2027-01-03",45,[{day:"2027-01-01",minutes:120},{day:"2027-01-03",minutes:90}],false)!;
  assert.equal(formatLocalTime(future.earliest),"09:15");
});
test("all locales retain compact native Ivory card and checkout context; only live invitations advertise discount",async()=>{
  for(const locale of ["vi","en","ru","ko","zh"] as const){
    const text=serviceCopy[locale].night;
    const guide=ivoryGuide(locale);
    const block=messengerGuideBlocks(guide,text,locale)[0]!;
    assert.ok(block.prompt.includes("ivory_order=1"));
    assert.match(block.prompt,/sistersflowers\.vn/);
    assert.ok(!rushHandoffPrompt(locale,false).includes("10%"));
    assert.ok(rushHandoffPrompt(locale,true).includes("10%"));
    assert.ok(rushHandoffPrompt(locale,true).length<110);
  }
  const en=await buildIvoryReply({city:"danang",locale:"en",text:"Hello",lockedCity:true,afterHours:true});
  assert.equal(en.body,serviceCopy.en.night);
  assert.equal(en.payload?.kind,"guide");
  assert.equal(markIvoryOrderUrl("/en/shop?city=danang"),"/en/shop?city=danang&ivory_order=1");
  assert.equal(markIvoryOrderUrl("https://evil.example/en"),"https://evil.example/en");
});

const testDb=/^postgres(?:ql)?:\/\/[^/]+@(?:127\.0\.0\.1|localhost):\d+\/sf_(?:ci|ivory_test)(?:\?|$)/.test(process.env.DATABASE_URL||"");
test("real Messenger inbound: after-hours handoff remains autonomous, staff-owned and other-city threads untouched",{skip:!testDb},async()=>{
  const {prisma}=await import("@/lib/db");
  const {receiveIvoryCustomerMessage}=await import("./converse");
  const ids:string[]=[];
  try{
    const input={channel:"messenger" as const,locale:"en",citySlug:"danang",now:date("2027-01-01T01:00:00"),serviceHours:settings};
    const externalUserId="night-"+randomUUID();
    const hello=await receiveIvoryCustomerMessage({...input,externalUserId,text:"Hello",externalId:"hello"});
    assert.equal(hello.ok,true);if(!hello.ok)throw new Error("hello failed");
    ids.push(hello.conversationId);
    assert.equal(hello.reply,serviceCopy.en.night);
    const help=await receiveIvoryCustomerMessage({...input,externalUserId,text:"Talk to staff",externalId:"staff"});
    assert.equal(help.ok,true);if(!help.ok)throw new Error("help failed");
    assert.equal(help.status,"bot");assert.match(help.reply||"",/07:00/);
    const flagged=await prisma.ivoryConversation.findUniqueOrThrow({where:{id:hello.conversationId}});
    assert.ok(flagged.nightStaffRequestedAt);
    await prisma.ivoryConversation.update({where:{id:hello.conversationId},data:{status:"staff",assignedStaffId:"test"}});
    const owned=await receiveIvoryCustomerMessage({...input,externalUserId,text:"Hello",externalId:"owned"});
    assert.equal(owned.ok&&owned.reply,null);
    const other=await prisma.ivoryConversation.create({data:{channel:"messenger",externalUserId:"other-"+randomUUID(),citySlug:"dalat",status:"waiting_staff"}});
    ids.push(other.id);
    const untouched=await receiveIvoryCustomerMessage({...input,externalUserId:other.externalUserId,text:"Hello",externalId:"other"});
    assert.equal(untouched.ok&&untouched.reply,null);
    assert.equal((await prisma.ivoryConversation.findUniqueOrThrow({where:{id:other.id}})).citySlug,"dalat");
  }finally{
    await prisma.ivoryConversation.deleteMany({where:{id:{in:ids}}});

  }
});

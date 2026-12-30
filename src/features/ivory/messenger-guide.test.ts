import assert from "node:assert/strict";
import { test } from "node:test";
import { ivoryGuide, interpretIvoryGuide } from "./guidance";
import { messengerGuideBlocks, ivoryGuidePostbackText } from "./messenger-guide";
import { DANANG_META_PAGE_ID, danangMessengerEvents } from "./meta";

test("all five visible welcome options, and all submenu options, are native vertical buttons in 3+2 groups", () => {
  for (const locale of ["vi", "en", "ru", "ko", "zh"] as const) {
    for (const menu of ["home","occasion","budget","flower"] as const) {
      const guide=ivoryGuide(locale,menu);
      const blocks=messengerGuideBlocks(guide,guide.prompt,locale);
      assert.deepEqual(blocks.map(b=>b.options.length),menu==="budget"?[3]:[3,2]);
      assert.deepEqual(blocks.flatMap(b=>b.plainMessage.attachment.payload.buttons.map(x=>x.title)),guide.options.map(x=>x.title));
      for(const block of blocks) {
        const template=block.message.attachment.payload;
        if ("elements" in template) {
          assert.equal(menu,"home");
          assert.equal(template.elements[0]?.image_url,"https://sistersflowers.vn/brand/wordmark-citrus-square.png");
          assert.deepEqual(template.elements[0]?.buttons,block.plainMessage.attachment.payload.buttons);
        } else assert.equal(template.template_type,"button");
        for(const btn of block.plainMessage.attachment.payload.buttons) {
          assert.equal(btn.type,"postback");
          assert.equal(ivoryGuidePostbackText(btn.payload),btn.title);
          const action=interpretIvoryGuide(btn.title,locale);
          assert.ok(action.menu || action.canonical);
        }
      }
    }
  }
});

test("only valid DN guide taps are processed; repeat events are deduped but another tap is distinct",()=>{
  const buttons=messengerGuideBlocks(ivoryGuide("en"),"Choose flowers","en")[0]!.plainMessage.attachment.payload.buttons;
  const event=(payload:string,timestamp=1770000000000,recipient=DANANG_META_PAGE_ID)=>({sender:{id:"123456"},recipient:{id:recipient},timestamp,postback:{mid:"m1",title:"Untrusted title",payload}});
  const good=event(buttons[0]!.payload);
  const second=event(buttons[1]!.payload,1770000000001);
  const third=event(buttons[0]!.payload,1770000000002);
  const data={object:"page",entry:[{id:DANANG_META_PAGE_ID,messaging:[good,good,second,third,event("IVORY_GUIDE_V1:arbitrary command"),event(buttons[0]!.payload,1770000000003,"651380888656320"),{...good,timestamp:undefined}]},{id:"651380888656320",messaging:[good]}]};
  const result=danangMessengerEvents(data);
  assert.deepEqual(result.map(x=>x.text),["By occasion","By budget","By occasion"]);
  assert.equal(new Set(result.map(x=>x.mid)).size,3);
  assert.deepEqual(danangMessengerEvents({...data,object:"instagram"}),[]);
});

test("two button blocks are sent in order; accepted blocks are not duplicated on definitive fallback",async()=>{
  const { sendIvoryMessengerGuide }=await import("./outbound");
  const keys=["IVORY_META_VERIFY_TOKEN","IVORY_META_APP_SECRET","IVORY_META_PAGE_TOKEN","IVORY_META_MESSENGER_ENABLED"];
  const original=keys.map(k=>process.env[k]); const origFetch=globalThis.fetch;
  const messages: Record<string,unknown>[]=[]; let statuses=[200,200];
  try {
    for(const k of keys.slice(0,3)) process.env[k]="test";
    process.env.IVORY_META_MESSENGER_ENABLED="true";
    globalThis.fetch=async(_url,init)=>{messages.push(JSON.parse(String(init?.body)).message);return new Response(null,{status:statuses.shift()??200})};
    const guide=ivoryGuide("en");
    assert.equal(await sendIvoryMessengerGuide("test",guide,guide.prompt,"en",async()=>true),true);
    assert.equal(messages.length,2);
    assert.ok(messages.every(m=>"attachment" in m));
    messages.length=0; statuses=[200,400,200];
    assert.equal(await sendIvoryMessengerGuide("test",guide,guide.prompt,"en",async()=>true),true);
    assert.equal(messages.length,3);
    assert.ok("quick_replies" in messages[2]!);
    messages.length=0; statuses=[400,200,200];
    assert.equal(await sendIvoryMessengerGuide("test",guide,guide.prompt,"en",async()=>true),true);
    assert.equal(messages.length,3);
    assert.ok(messages.every(m=>"attachment" in m));
    messages.length=0; statuses=[500,200];
    assert.equal(await sendIvoryMessengerGuide("test",guide,guide.prompt,"en",async()=>true),false);
    assert.equal(messages.length,1);
    messages.length=0; statuses=[200,200];
    let checked=0;
    assert.equal(await sendIvoryMessengerGuide("test",guide,guide.prompt,"en",async()=>++checked===1),true);
    assert.equal(messages.length,1);
  } finally {
    globalThis.fetch=origFetch;
    keys.forEach((k,i)=>original[i]===undefined?delete process.env[k]:process.env[k]=original[i]);
  }
});

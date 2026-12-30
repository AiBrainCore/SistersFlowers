import assert from "node:assert/strict";
import { test } from "node:test";
import { createHmac, randomUUID } from "node:crypto";
import { DANANG_META_PAGE_ID, danangMessengerEvents, messengerQuickReplies } from "./meta";
import { ivoryGuide, interpretIvoryGuide } from "./guidance";
import { detectIvoryLanguage } from "./language";
import { parseIvorySearch, refineIvorySearch } from "./search";
import { metaMessengerEnabled, verifyMetaSignature } from "./channels";

function event(mid: string, recipient = DANANG_META_PAGE_ID, sender = "1234567") {
  return { sender: { id: sender }, recipient: { id: recipient }, message: { mid, text: "hello" } };
}
test("only the approved Da Nang page and recipient are accepted; malformed events and repeats are ignored", () => {
  const other = "651380888656320";
  const good = event("m-good");
  const payload = { object: "page", entry: [
    { id: other, messaging: [event("m-dl", other)] },
    { id: DANANG_META_PAGE_ID, messaging: [good, good, event("m-bad-recipient", other),
      { ...event("m-echo"), message: { mid: "m-echo", text: "echo", is_echo: true } },
      { ...event("m-missing"), message: { text: "hello" } },
      event("m-self", DANANG_META_PAGE_ID, DANANG_META_PAGE_ID), null, { sender: { id: 1 } },
    ] },
  ] };
  assert.deepEqual(danangMessengerEvents(payload), [{ sender: "1234567", mid: "m-good", text: "hello" }]);
  assert.deepEqual(danangMessengerEvents({ ...payload, object: "instagram" }), []);
  assert.deepEqual(danangMessengerEvents({ object: "page", entry: [{}] }), []);
  assert.deepEqual(danangMessengerEvents(null), []);
});
test("activation is explicit even with all credentials, and signed content is checked", () => {
  const names = ["IVORY_META_VERIFY_TOKEN", "IVORY_META_APP_SECRET", "IVORY_META_PAGE_TOKEN", "IVORY_META_MESSENGER_ENABLED"];
  const original = names.map(name => process.env[name]);
  try {
    for (const name of names.slice(0,3)) process.env[name] = "test-only";
    delete process.env.IVORY_META_MESSENGER_ENABLED;
    assert.equal(metaMessengerEnabled(), false);
    process.env.IVORY_META_MESSENGER_ENABLED = "true";
    assert.equal(metaMessengerEnabled(), true);
    delete process.env.IVORY_META_PAGE_TOKEN;
    assert.equal(metaMessengerEnabled(), false);
    const body = JSON.stringify({ object: "page", entry: [] });
    const sig = "sha256=" + createHmac("sha256","test-only").update(body).digest("hex");
    assert.equal(verifyMetaSignature(body, sig, "test-only"), true);
    assert.equal(verifyMetaSignature(body+" ", sig, "test-only"), false);
  } finally {
    names.forEach((name, i) => original[i] === undefined ? delete process.env[name] : process.env[name] = original[i]);
  }
});
test("five locale quick reply labels remain short and resolve to canonical search or guided questions", () => {
  for (const locale of ["vi", "en", "ru", "ko", "zh"] as const) {
    const home = ivoryGuide(locale);
    assert.equal(home.options.length, 5);
    assert.equal(interpretIvoryGuide(home.options[0]!.title, locale).menu, "occasion");
    assert.equal(interpretIvoryGuide(home.options[3]!.title, locale).canonical, "delivery fee");
    const occasion = ivoryGuide(locale, "occasion");
    assert.equal(interpretIvoryGuide(occasion.options[0]!.title,locale).canonical,"birthday");
    for (const menu of ["home","occasion","budget","flower"] as const) {
      const options=ivoryGuide(locale,menu).options;
      assert.ok(options.every(o => Array.from(o.title).length <= 20));
      assert.equal(messengerQuickReplies(options).length,options.length);
    }
  }
  assert.equal(detectIvoryLanguage("Hello","vi").locale,"en");
  assert.equal(detectIvoryLanguage("300k","en").locale,"en");
  assert.equal(detectIvoryLanguage("Xin chào","en").locale,"vi");
});
test("a lower budget refines a previous search in the same city only", () => {
  const previous={...parseIvorySearch("red birthday rose bouquet under 500k"),city:"danang" as const};
  const current=parseIvorySearch("300k");
  const refined=refineIvorySearch(current,previous,"danang");
  assert.equal(refined.color,"red");
  assert.equal(refined.occasion,"birthday");
  assert.equal(refined.flower,"rose");
  assert.equal(refined.budgetMaxVnd,300000);
  assert.equal(refineIvorySearch(current,previous,"dalat").color,undefined);
  assert.equal(refineIvorySearch(parseIvorySearch("address 300"),previous,"danang").color,undefined);
  assert.equal(refineIvorySearch(parseIvorySearch("white flowers under 300k"),previous,"danang").color,"white");
});

// Only a disposable local PostgreSQL database (CI or explicitly named local test DB).
const url = process.env.DATABASE_URL || "";
const isTestDb = /^postgres(?:ql)?:\/\/[^/]+@(?:127\.0\.0\.1|localhost):\d+\/sf_(?:ci|ivory_test)(?:\?|$)/.test(url);
test("concurrent webhook deliveries claim one customer message and produce one response; staff pauses the bot", {skip: !isTestDb},async () => {
  const { prisma }=await import("@/lib/db");
  const { receiveIvoryCustomerMessage }=await import("./converse");
  const externalUserId="ivory-test-"+randomUUID();
  const input={channel:"messenger" as const,externalUserId,locale:"vi",citySlug:"danang",text:"Hello",externalId:"m1"};
  try {
    const results=await Promise.all([receiveIvoryCustomerMessage(input),receiveIvoryCustomerMessage(input)]);
    assert.equal(results.filter(r => r.ok && r.reply).length,1);
    const thread=await prisma.ivoryConversation.findUniqueOrThrow({where:{channel_externalUserId:{channel:"messenger",externalUserId}},include:{messages:true}});
    assert.equal(thread.locale,"en");
    assert.equal(thread.citySlug,"danang");
    assert.equal(thread.messages.filter(m => m.role==="customer").length,1);
    assert.equal(thread.messages.filter(m => m.role==="assistant").length,1);
    await prisma.ivoryConversation.update({where:{id:thread.id},data:{status:"staff"}});
    const waiting=await receiveIvoryCustomerMessage({...input,text:"By occasion",externalId:"m2"});
    assert.equal(waiting.ok && waiting.reply,null);
    const history=await prisma.ivoryMessage.count({where:{conversationId:thread.id,role:"assistant"}});
    assert.equal(history,1);
    await prisma.ivoryConversation.update({where:{id:thread.id},data:{status:"closed"}});
    const repeated=await receiveIvoryCustomerMessage(input);
    assert.equal(repeated.ok && repeated.reply,null);
    assert.equal((await prisma.ivoryConversation.findUniqueOrThrow({where:{id:thread.id}})).status,"closed");
  } finally {
    await prisma.ivoryConversation.deleteMany({where:{channel:"messenger",externalUserId}});
    await prisma.$disconnect();
  }
});

test("webhook handler verifies GET, rejects an invalid POST signature, and leaves an inactive app without side effects", async () => {
  const { GET, POST } = await import("@/app/api/ivory/channels/meta/route");
  const keys=["IVORY_META_VERIFY_TOKEN", "IVORY_META_APP_SECRET", "IVORY_META_PAGE_TOKEN", "IVORY_META_MESSENGER_ENABLED"];
  const original=keys.map(k=>process.env[k]);
  try {
    process.env.IVORY_META_VERIFY_TOKEN="test-verify"; process.env.IVORY_META_APP_SECRET="test-secret"; process.env.IVORY_META_PAGE_TOKEN="test-page"; delete process.env.IVORY_META_MESSENGER_ENABLED;
    const good=await GET(new Request("https://example.test/api?hub.mode=subscribe&hub.verify_token=test-verify&hub.challenge=abc"));
    assert.equal(good.status,200); assert.equal(await good.text(),"abc");
    assert.equal((await GET(new Request("https://example.test/api?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=abc"))).status,403);
    const body=JSON.stringify({object:"page",entry:[{id:DANANG_META_PAGE_ID,messaging:[event("m-test")]}]});
    const bad=await POST(new Request("https://example.test/api",{method:"POST",body,headers:{"x-hub-signature-256":"sha256=bad"}}));
    assert.equal(bad.status,401);
    const sig="sha256="+createHmac("sha256","test-secret").update(body).digest("hex");
    const off=await POST(new Request("https://example.test/api",{method:"POST",body,headers:{"x-hub-signature-256":sig}}));
    assert.equal(off.status,200); assert.deepEqual(await off.json(),{ok:true,ignored:true});
  } finally { keys.forEach((k,i)=>original[i]===undefined?delete process.env[k]:process.env[k]=original[i]); }
});

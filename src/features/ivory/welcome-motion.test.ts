import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  canPlayIvoryGreeting, ivoryGreetingControls, IVORY_GREETING_POSTER,
  IVORY_GREETING_ANIMATION, IVORY_GREETING_DURATION_MS, IVORY_GREETING_PIXELS,
} from "./welcome-motion";

test("Ivory motion is allowed only for visible pages without reduced motion or data saving", () => {
  assert.equal(canPlayIvoryGreeting({ reduceMotion: false, visible: true }), true);
  for (const input of [
    { reduceMotion: true, visible: true },
    { reduceMotion: false, visible: false },
    { reduceMotion: false, visible: true, saveData: true },
  ]) assert.equal(canPlayIvoryGreeting(input), false);
});

test("Ivory avatar motion controls are localized in all five storefront languages", () => {
  assert.deepEqual(Object.keys(ivoryGreetingControls).sort(), ["en", "ko", "ru", "vi", "zh"]);
  for (const control of Object.values(ivoryGreetingControls)) {
    assert.ok(control.play.includes("Ivory"));
    assert.ok(control.pause.includes("Ivory"));
    assert.notEqual(control.play, control.pause);
  }
});

test("original Ivory avatar and poster are local alpha-channel WebPs below 160 KiB total", () => {
  const animation = readFileSync("public" + IVORY_GREETING_ANIMATION);
  const poster = readFileSync("public" + IVORY_GREETING_POSTER);
  for (const file of [animation, poster]) {
    assert.equal(file.toString("ascii", 0, 4), "RIFF");
    assert.equal(file.toString("ascii", 8, 12), "WEBP");
    assert.equal(file.toString("ascii", 12, 16), "VP8X");
    assert.ok((file[20]! & 0x10) !== 0, "WebP needs a real alpha channel");
  }
  assert.ok((animation[20]! & 0x02) !== 0, "Animated WebP flag");
  assert.ok((poster[20]! & 0x02) === 0, "Poster is static");
  assert.ok(animation.length + poster.length < 160 * 1024);
  for (const [file, hash] of [
    [animation, "885bd7cc081ca1e2d003bf0b82ec56b442f364188d537a2a6ff1b804b034ca6b"],
    [poster, "06779769210cab69e637d47f7bdf1575c6ed729a634f7a202a1f4d418f131a00"],
  ] as const) assert.equal(createHash("sha256").update(file).digest("hex"), hash);
});

test("decode all 42 actual original avatar frames, each with transparent pixels and genuine motion", async () => {
  const { default: sharp } = await import("sharp");
  const file = readFileSync("public" + IVORY_GREETING_ANIMATION);
  const metadata = await sharp(file, { animated: true }).metadata();
  assert.equal(metadata.width, IVORY_GREETING_PIXELS);
  assert.equal(metadata.pageHeight, IVORY_GREETING_PIXELS);
  assert.equal(metadata.pages, 42);
  assert.equal(metadata.hasAlpha, true);
  assert.equal(metadata.loop, 0);
  assert.equal(metadata.delay?.reduce((a,b) => a+b,0), IVORY_GREETING_DURATION_MS);
  const { data, info } = await sharp(file, { animated: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.channels, 4);
  const frameSize = IVORY_GREETING_PIXELS ** 2 * info.channels;
  assert.equal(data.length, frameSize * 42);
  const distinct = new Set<string>();
  for (let frame=0;frame<42;frame++) {
    const raw = data.subarray(frame * frameSize, (frame+1)*frameSize);
    let transparent=0, partial=0;
    for (let p=3;p<raw.length;p+=4) {
      const a=raw[p]!;
      if (a === 0) transparent++;
      else if (a < 255) partial++;
    }
    assert.ok(transparent > 3500, "Each frame needs a genuine cutout, not a filled rectangle");
    assert.ok(partial > 100, "Preserve feathered alpha edges");
    distinct.add(createHash("sha256").update(raw).digest("hex"));
  }
  assert.ok(distinct.size >= 35, "Original body and face motion, not a still image");
});

test("Ivory appears in circular launcher and conversation headers with no video or banner", () => {
  const launcher = readFileSync("src/components/ivory/IvoryLauncher.tsx", "utf8");
  const chat = readFileSync("src/components/ivory/IvoryChat.tsx", "utf8");
  const assistant = readFileSync("src/app/[locale]/assistant/page.tsx", "utf8");
  const portrait = readFileSync("src/components/ivory/IvoryWelcomePortrait.tsx", "utf8");
  const guide = readFileSync("src/components/ivory/CatalogGuide.tsx", "utf8");
  const results = readFileSync("src/app/[locale]/ivory-guide/page.tsx", "utf8");
  assert.match(launcher, /h-16 w-16[^"]*rounded-full/);
  assert.match(launcher, /<IvoryAvatar\s+animate=\{!open && !checkout[^}]*\}\s+defer\s+once/);
  assert.match(launcher, /animateAvatar=\{!checkout\}/);
  assert.doesNotMatch(launcher, /greetingRequested/);
  assert.match(chat, /<IvoryHeaderAvatar locale=\{locale\} animate=\{animateAvatar\}/);
  assert.match(assistant, /<IvoryChat locale=\{locale\}/);
  for (const entry of [guide,results]) assert.match(entry, /<IvoryHeaderAvatar locale=\{locale\}/);
  for (const entry of [launcher,assistant,chat,guide,results]) {
    assert.doesNotMatch(entry, /<IvoryWelcomePortrait|<video/);
  }
  assert.doesNotMatch(portrait, /<video|autoPlay/);
  assert.match(portrait, /src=\{animated \? IVORY_GREETING_ANIMATION : IVORY_GREETING_POSTER\}/);
  assert.match(portrait, /unoptimized/);
  assert.match(portrait, /rounded-full/);
  assert.match(portrait, /document.readyState === "complete"/);
  assert.match(portrait, /animate && allowMotion && \(!defer \|\| idleReady\)/);
});

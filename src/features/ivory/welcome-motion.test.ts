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

test("refined Ivory avatar and poster use new content-versioned alpha-channel WebPs below 160 KiB total", () => {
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
  assert.equal(animation.length, 145426);
  assert.equal(poster.length, 4172);
  assert.ok(animation.length + poster.length < 160 * 1024);
  assert.match(IVORY_GREETING_ANIMATION, /-5ded8928\.webp$/);
  assert.match(IVORY_GREETING_POSTER, /-ba5b3197\.webp$/);
  for (const [file, hash] of [
    [animation, "5ded8928a77bda57a0e068c8d02130e22d03210fa63a9d5c3dcb981d3eb49fd0"],
    [poster, "ba5b3197dfb0e579f4721c8ae2b5ec04677341e3548807fc391837fa45c2759f"],
  ] as const) assert.equal(createHash("sha256").update(file).digest("hex"), hash);
});

/** The foreground's alpha >8 pixels must form one 8-connected cutout.
 * A navy-like outer-boundary pixel is a regression of the removed backdrop,
 * not a color of the original hat, face, scarf, apron or hands. */
function assertCleanMatte(raw: Buffer, width: number, height: number) {
  const count = width * height;
  assert.equal(raw.length, count * 4);
  const mask = new Uint8Array(count);
  let transparent = 0;
  let partial = 0;
  let foreground = 0;
  let first = -1;
  for (let i=0;i<count;i++) {
    const a = raw[i*4+3]!;
    if (a === 0) transparent++;
    else if (a < 255) partial++;
    if (a > 8) {
      mask[i] = 1;
      foreground++;
      if (first < 0) first = i;
    }
  }
  assert.ok(transparent >= 5500, "Real transparent background on every frame");
  assert.ok(partial >= 650, "Keep natural antialiased edges");
  assert.ok(first >= 0, "The original character must remain");
  const seen = new Uint8Array(count);
  const queue = new Int32Array(count);
  let read = 0;
  let write = 1;
  queue[0] = first;
  seen[first] = 1;
  while (read < write) {
    const i = queue[read++]!;
    const x = i % width;
    const y = Math.floor(i / width);
    for (let dy=-1;dy<=1;dy++) {
      for (let dx=-1;dx<=1;dx++) {
        const nx = x+dx;
        const ny = y+dy;
        if ((dx === 0 && dy === 0) || nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const next = ny*width+nx;
        if (mask[next] && !seen[next]) {
          seen[next] = 1;
          queue[write++] = next;
        }
      }
    }
  }
  assert.equal(write, foreground, "No separate alpha specks outside the character");
  let navyEdge = 0;
  for (let i=0;i<count;i++) {
    if (!mask[i]) continue;
    const x=i%width,y=Math.floor(i/width);
    const edge=x===0||x===width-1||y===0||y===height-1||
      !mask[i-1]||!mask[i+1]||!mask[i-width]||!mask[i+width];
    if (!edge) continue;
    const r=raw[i*4]!,g=raw[i*4+1]!,b=raw[i*4+2]!;
    if (b>r+7 && b>g+4) navyEdge++;
  }
  assert.equal(navyEdge, 0, "No navy backdrop pixels on the cutout boundary");
}

test("decode all 42 refined original avatar frames and verify clean alpha edges", async () => {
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
    assertCleanMatte(raw, IVORY_GREETING_PIXELS, IVORY_GREETING_PIXELS);
    distinct.add(createHash("sha256").update(raw).digest("hex"));
  }
  assert.ok(distinct.size >= 40, "Original body and face motion, not a still image");
  const poster = readFileSync("public" + IVORY_GREETING_POSTER);
  const still = await sharp(poster).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(still.info.width, IVORY_GREETING_PIXELS);
  assert.equal(still.info.height, IVORY_GREETING_PIXELS);
  assert.equal(still.info.channels, 4);
  assertCleanMatte(still.data, IVORY_GREETING_PIXELS, IVORY_GREETING_PIXELS);
});

test("Ivory appears in circular launcher and conversation headers with no video or banner", () => {
  const launcher = readFileSync("src/components/ivory/IvoryLauncher.tsx", "utf8");
  const chat = readFileSync("src/components/ivory/IvoryChat.tsx", "utf8");
  const assistant = readFileSync("src/app/[locale]/assistant/page.tsx", "utf8");
  const portrait = readFileSync("src/components/ivory/IvoryWelcomePortrait.tsx", "utf8");
  const guide = readFileSync("src/components/ivory/CatalogGuide.tsx", "utf8");
  const results = readFileSync("src/app/[locale]/ivory-guide/page.tsx", "utf8");
  assert.match(launcher, /h-\[72px\] w-\[72px\][^"]*rounded-full/);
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
  const headerAvatar = portrait.slice(portrait.indexOf("export function IvoryHeaderAvatar"));
  assert.match(headerAvatar, /h-14 w-14 bg-\[#f5e5d8\]/);
  assert.match(headerAvatar, /h-14 w-14 shrink-0 rounded-full focus-visible:outline/);
  assert.match(headerAvatar, /aria-label=\{label\}/);
  assert.match(headerAvatar, /title=\{label\}/);
  assert.match(headerAvatar, /onClick=\{\(\) => setPaused\(value => !value\)\}/);
  assert.match(headerAvatar, /paused \? ivoryGreetingControls\[locale\]\.play : ivoryGreetingControls\[locale\]\.pause/);
  assert.match(headerAvatar, /animate=\{motionControl && !paused\}/);
  assert.match(headerAvatar, /if \(!motionControl\) return avatar/);
  assert.doesNotMatch(headerAvatar, /<svg|<path|<rect|pointer-events-none/);
  assert.match(portrait, /document.readyState === "complete"/);
  assert.match(portrait, /animate && allowMotion && \(!defer \|\| idleReady\)/);
});

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { canPlayIvoryGreeting, ivoryGreetingControls, IVORY_GREETING_POSTER, IVORY_GREETING_VIDEO } from "./welcome-motion";

test("Ivory video is allowed only for visible pages without reduced motion or data saving", () => {
  assert.equal(canPlayIvoryGreeting({ reduceMotion: false, visible: true }), true);
  for (const input of [
    { reduceMotion: true, visible: true },
    { reduceMotion: false, visible: false },
    { reduceMotion: false, visible: true, saveData: true },
  ]) assert.equal(canPlayIvoryGreeting(input), false);
});

test("Ivory animation controls are localized in all five storefront languages", () => {
  assert.deepEqual(Object.keys(ivoryGreetingControls).sort(), ["en", "ko", "ru", "vi", "zh"]);
  for (const control of Object.values(ivoryGreetingControls)) {
    assert.ok(control.play.includes("Ivory"));
    assert.ok(control.pause.includes("Ivory"));
    assert.notEqual(control.play, control.pause);
  }
});

test("the curated original Ivory loop and poster are local and under 100 KiB in total", () => {
  const video = readFileSync("public" + IVORY_GREETING_VIDEO);
  const poster = readFileSync("public" + IVORY_GREETING_POSTER);
  assert.equal(video.toString("ascii", 4, 8), "ftyp");
  assert.equal(poster.toString("ascii", 0, 4), "RIFF");
  assert.equal(poster.toString("ascii", 8, 12), "WEBP");
  assert.ok(video.length + poster.length < 100 * 1024);
  for (const [file, hash] of [
    [video, "244bf0b94ca686b572f0c7858c6adfb8555e4b2af1b49adeee8cc5d0d8e8a9ee"],
    [poster, "89ee2f090a0de319ed7c5df54c231fee2e65ab8da6a4d4539c18070281ad426b"],
  ] as const) assert.equal(createHash("sha256").update(file).digest("hex"), hash);
});

test("motion mounts inside the open website conversation, not the closed global launcher", () => {
  const launcher = readFileSync("src/components/ivory/IvoryLauncher.tsx", "utf8");
  const assistant = readFileSync("src/app/[locale]/assistant/page.tsx", "utf8");
  const portrait = readFileSync("src/components/ivory/IvoryWelcomePortrait.tsx", "utf8");
  assert.match(launcher, /\{open \? \([\s\S]*?<IvoryWelcomePortrait\s+locale=\{locale\}/);
  assert.doesNotMatch(launcher.split("{open ? (")[0]!, /<IvoryWelcomePortrait/);
  assert.match(launcher, /animate=\{greetingRequested && !pathname\?\.includes\("\/checkout"\)\}/);
  assert.match(launcher, /\[greetingRequested, setGreetingRequested\] = useState\(false\)/);
  const guide = readFileSync("src/components/ivory/CatalogGuide.tsx", "utf8");
  assert.match(guide, /step===GUIDE_STEPS.indexOf\(firstStep\)\?<IvoryWelcomePortrait/);
  assert.match(assistant, /<IvoryWelcomePortrait locale=\{locale\}/);
  assert.match(portrait, /<video[\s\S]*?muted[\s\S]*?playsInline[\s\S]*?loop[\s\S]*?preload="none"/);
  assert.match(portrait, /\{hasVideo \? \([\s\S]*?<video/);
  assert.match(portrait, /hasVideo = animate && allowMotion && !failed/);
});

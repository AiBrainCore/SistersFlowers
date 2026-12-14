import { spawn } from "child_process";
import { createHash, randomUUID } from "crypto";
import { mkdir, readdir, readFile, stat, writeFile } from "fs/promises";
import path from "path";
import sharp from "sharp";
import { prisma } from "@/lib/db";
import { AnimationStudioError, LeaseLostError } from "./errors";
import { MAX_SOURCE_BYTES, readPrivateObject } from "./storage";
import { vietnameseCues } from "./timeline-cues";
import { assertManifestCurrent, type ComposeManifest } from "./timeline-manifest";
import { loadApprovedTimeline } from "./timeline";
import { assertTimelineReady } from "./timeline-readiness";

const WIDTH = 1080;
const HEIGHT = 1920;
const FPS = 24;
const TIMEOUT_MS = 180_000;
const COMPOSE_DEADLINE_MS = 8 * 60 * 1000;
const MAX_OUTPUT_BYTES = 80 * 1024 * 1024;
const MAX_AGGREGATE_SOURCE_BYTES = 180 * 1024 * 1024;
const MAX_TEMP_BYTES = 400 * 1024 * 1024;
const LOCK_ID = "timeline";

let busy = false;

type ComposeControl = {
  startedAt: number;
  workDir: string;
  holder: string;
  fence: number;
  heartbeat?: () => Promise<boolean | void>;
};

function run(command: string, args: string[], timeoutMs = TIMEOUT_MS, control?: ComposeControl): Promise<string> {
  if (control && Date.now() - control.startedAt > COMPOSE_DEADLINE_MS) {
    return Promise.reject(new AnimationStudioError("ffmpeg_timeout"));
  }
  const bounded = control
    ? Math.max(1_000, Math.min(timeoutMs, COMPOSE_DEADLINE_MS - (Date.now() - control.startedAt)))
    : timeoutMs;
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new AnimationStudioError("ffmpeg_timeout"));
    }, bounded);
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
      if (stdout.length > 200_000) stdout = stdout.slice(-200_000);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
      if (stderr.length > 4000) stderr = stderr.slice(-4000);
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(stdout);
      else reject(new AnimationStudioError("ffmpeg_failed", `ffmpeg exited ${code}`));
    });
  });
}

function seconds(ms: number) {
  return (ms / 1000).toFixed(3);
}

function srtTime(ms: number) {
  const clamped = Math.max(0, ms);
  const hours = Math.floor(clamped / 3_600_000);
  const minutes = Math.floor((clamped % 3_600_000) / 60_000);
  const secs = Math.floor((clamped % 60_000) / 1000);
  const millis = clamped % 1000;
  const pad = (value: number, size = 2) => String(value).padStart(size, "0");
  return `${pad(hours)}:${pad(minutes)}:${pad(secs)},${pad(millis, 3)}`;
}

function extensionFor(mimeType: string) {
  if (mimeType === "image/jpeg") return "jpg";
  if (mimeType === "image/webp") return "webp";
  if (mimeType === "image/png") return "png";
  if (mimeType === "video/mp4") return "mp4";
  if (mimeType === "audio/mpeg") return "mp3";
  return "wav";
}

function cropFilter(shot: { cropMode: string; cropX: number; cropY: number; cameraFraming: string }) {
  const zoom =
    shot.cameraFraming === "close" ? 1.28 : shot.cameraFraming === "insert" ? 1.45 : shot.cameraFraming === "medium" ? 1.12 : 1;
  if (shot.cropMode === "contain") {
    return `scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=decrease,pad=${WIDTH}:${HEIGHT}:(ow-iw)/2:(oh-ih)/2:color=0x1a120c,setsar=1,fps=${FPS},format=yuv420p`;
  }
  const scaledW = Math.round(WIDTH * zoom);
  const scaledH = Math.round(HEIGHT * zoom);
  return [
    `scale=${scaledW}:${scaledH}:force_original_aspect_ratio=increase`,
    `crop=${WIDTH}:${HEIGHT}:(iw-${WIDTH})*${shot.cropX}/100:(ih-${HEIGHT})*${shot.cropY}/100`,
    "setsar=1",
    `fps=${FPS}`,
    "format=yuv420p",
  ].join(",");
}

async function workDirBytes(dir: string): Promise<number> {
  let total = 0;
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) total += await workDirBytes(full);
    else total += (await stat(full)).size;
  }
  return total;
}

async function assertTempBudget(workDir: string) {
  if ((await workDirBytes(workDir)) > MAX_TEMP_BYTES) {
    throw new AnimationStudioError("temp_storage_exceeded");
  }
}

async function pulse(control: ComposeControl) {
  if (Date.now() - control.startedAt > COMPOSE_DEADLINE_MS) {
    throw new AnimationStudioError("ffmpeg_timeout");
  }
  await renewComposeSlot(control.holder, control.fence);
  if (!control.heartbeat) return;
  const alive = await control.heartbeat();
  if (alive === false) throw new LeaseLostError();
}

export async function acquireComposeSlot(holder: string): Promise<number> {
  await prisma.$executeRaw`
    INSERT INTO "AnimComposeLock" ("id", "holder", "fence", "leaseUntil")
    VALUES (${LOCK_ID}, '', 0, NOW())
    ON CONFLICT ("id") DO NOTHING
  `;
  const rows = await prisma.$queryRaw<Array<{ fence: number }>>`
    UPDATE "AnimComposeLock"
    SET "holder" = ${holder}, "fence" = "fence" + 1, "leaseUntil" = NOW() + INTERVAL '2 minutes'
    WHERE "id" = ${LOCK_ID}
      AND ("leaseUntil" < NOW() OR "holder" = '')
    RETURNING "fence"
  `;
  if (!rows[0]) throw new AnimationStudioError("ffmpeg_busy");
  return Number(rows[0].fence);
}

export async function renewComposeSlot(holder: string, fence: number) {
  const updated = await prisma.$executeRaw`
    UPDATE "AnimComposeLock"
    SET "leaseUntil" = NOW() + INTERVAL '2 minutes'
    WHERE "id" = ${LOCK_ID}
      AND "holder" = ${holder}
      AND "fence" = ${fence}
      AND "leaseUntil" >= NOW()
  `;
  if (updated !== 1) throw new AnimationStudioError("ffmpeg_lock_lost");
}

export async function assertComposeSlot(holder: string, fence: number) {
  const rows = await prisma.$queryRaw<Array<{ holder: string; fence: number }>>`
    SELECT "holder", "fence"
    FROM "AnimComposeLock"
    WHERE "id" = ${LOCK_ID}
      AND "holder" = ${holder}
      AND "fence" = ${fence}
      AND "leaseUntil" >= NOW()
  `;
  if (!rows[0]) throw new AnimationStudioError("ffmpeg_lock_lost");
}

export async function releaseComposeSlot(holder: string, fence?: number) {
  await prisma.$executeRaw`
    UPDATE "AnimComposeLock"
    SET "holder" = '', "leaseUntil" = NOW()
    WHERE "id" = ${LOCK_ID}
      AND "holder" = ${holder}
      AND (${fence ?? null}::int IS NULL OR "fence" = ${fence ?? 0})
  `;
}

async function loadSource(assetId: string, expectedSha256: string | undefined, workDir: string, name: string) {
  const asset = await prisma.animAsset.findUniqueOrThrow({ where: { id: assetId } });
  if (asset.byteSize > MAX_SOURCE_BYTES) throw new AnimationStudioError("asset_too_large");
  const bytes = await readPrivateObject(asset.storageKey, MAX_SOURCE_BYTES);
  const digest = createHash("sha256").update(bytes).digest("hex");
  if (digest !== asset.sha256 || (expectedSha256 && digest !== expectedSha256)) {
    throw new AnimationStudioError("asset_checksum_mismatch");
  }
  const filePath = path.join(workDir, `${name}.${extensionFor(asset.mimeType)}`);
  await writeFile(filePath, bytes, { mode: 0o600 });
  return { asset, bytes, filePath };
}

export type TimelineComposeResult = {
  outputPath: string;
  byteSize: number;
  width: number;
  height: number;
  durationSec: number;
  videoCodec: string;
  hasAudio: boolean;
  hasSubtitles: boolean;
};

/**
 * Assemble approved shot media into a vertical episode.
 * This path never substitutes the solid-color mock render.
 */
export async function composeApprovedTimeline(input: {
  episodeId: string;
  workDir: string;
  outputPath: string;
  manifest?: ComposeManifest | null;
  heartbeat?: () => Promise<boolean | void>;
}): Promise<TimelineComposeResult> {
  if (busy) throw new AnimationStudioError("ffmpeg_busy");
  busy = true;
  const holder = randomUUID();
  let locked = false;
  let fence = 0;
  let lockLost = false;
  let beat: ReturnType<typeof setInterval> | undefined;
  const startedAt = Date.now();
  try {
    fence = await acquireComposeSlot(holder);
    locked = true;
    beat = setInterval(() => {
      void renewComposeSlot(holder, fence).catch(() => {
        lockLost = true;
      });
    }, 20_000);
    if (typeof beat.unref === "function") beat.unref();
    await assertTimelineReady(input.episodeId);
    await renewComposeSlot(holder, fence);
    if (!input.manifest) throw new AnimationStudioError("compose_manifest_required");
    const manifest = input.manifest;
    await assertManifestCurrent(input.episodeId, manifest);
    await assertComposeSlot(holder, fence);
    if (lockLost) throw new AnimationStudioError("ffmpeg_lock_lost");

    const timeline = await loadApprovedTimeline(input.episodeId);
    if (!timeline || timeline.id !== manifest.timelineId) {
      throw new AnimationStudioError("timeline_snapshot_changed");
    }
    await mkdir(input.workDir, { recursive: true, mode: 0o700 });
    const control: ComposeControl = {
      startedAt,
      workDir: input.workDir,
      holder,
      fence,
      heartbeat: input.heartbeat,
    };
    await pulse(control);

    const shots = timeline.scenes.flatMap((scene) => scene.shots);
    const sourceIds = [
      ...shots.map((shot) => shot.assetId),
      ...shots.flatMap((shot) => shot.dialogue.map((cue) => cue.audioAssetId)),
      timeline.audioAssetId,
      timeline.logoAssetId,
    ].filter((id): id is string => Boolean(id));
    const sourceRows = await prisma.animAsset.findMany({ where: { id: { in: sourceIds } } });
    const aggregate = sourceRows.reduce((sum, row) => sum + row.byteSize, 0);
    if (aggregate > MAX_AGGREGATE_SOURCE_BYTES) throw new AnimationStudioError("resource_limit");

    const shaById = new Map(manifest.assets.map((asset) => [asset.id, asset.sha256]));
    const clipPaths: string[] = [];
    const clipMeta: Array<{ durationMs: number; transition: string; transitionMs: number }> = [];
    const subtitleCues: Array<{ startMs: number; endMs: number; text: string }> = [];
    let cursorMs = 0;
    let shotIndex = 0;

    for (const scene of timeline.scenes) {
      for (const shot of scene.shots) {
        shotIndex += 1;
        await pulse(control);
        const source = await loadSource(shot.assetId!, shaById.get(shot.assetId!), input.workDir, `src-${shotIndex}`);
        if (source.asset.mimeType.startsWith("image/")) {
          try {
            await sharp(source.bytes, { failOn: "error", limitInputPixels: 25_000_000 }).metadata();
          } catch {
            throw new AnimationStudioError("ffmpeg_failed", "approved shot image could not be decoded");
          }
        }
        const clipPath = path.join(input.workDir, `clip-${shotIndex}.mp4`);
        const duration = seconds(shot.durationMs);
        const filters = [cropFilter(shot)];
        const isFirst = shotIndex === 1;
        const isLast = shotIndex === shots.length;
        if (isFirst && shot.transition === "fade" && shot.transitionMs > 0) {
          filters.push(`fade=t=in:st=0:d=${seconds(shot.transitionMs)}`);
        }
        if (isLast && shot.transition === "fade" && shot.transitionMs > 0) {
          filters.push(`fade=t=out:st=${seconds(Math.max(0, shot.durationMs - shot.transitionMs))}:d=${seconds(shot.transitionMs)}`);
        }
        const encode = ["-threads", "2", "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-r", String(FPS), clipPath];
        const args =
          source.asset.mimeType === "video/mp4"
            ? ["-y", "-stream_loop", "-1", "-i", source.filePath, "-t", duration, "-vf", filters.join(","), "-an", ...encode]
            : ["-y", "-loop", "1", "-i", source.filePath, "-t", duration, "-vf", filters.join(","), "-an", ...encode];
        await run("ffmpeg", args, TIMEOUT_MS, control);
        await assertTempBudget(input.workDir);
        clipPaths.push(clipPath);
        clipMeta.push({ durationMs: shot.durationMs, transition: shot.transition, transitionMs: shot.transitionMs });
        for (const cue of shot.subtitles) {
          subtitleCues.push({
            startMs: cursorMs + cue.startMs,
            endMs: cursorMs + cue.endMs,
            text: cue.text,
          });
        }
        cursorMs += shot.durationMs;
      }
    }

    let picturePath = clipPaths[0];
    let prefixMs = clipMeta[0]?.durationMs || 0;
    for (let index = 1; index < clipPaths.length; index += 1) {
      await pulse(control);
      const next = clipMeta[index];
      const out = path.join(input.workDir, `join-${index}.mp4`);
      if (next.transition === "dissolve") {
        const fade = seconds(next.transitionMs);
        await run(
          "ffmpeg",
          [
            "-y",
            "-i",
            picturePath,
            "-i",
            clipPaths[index],
            "-filter_complex",
            `[0:v]tpad=stop_mode=clone:stop_duration=${fade},fps=${FPS},format=yuv420p,settb=1/${FPS}[a];[1:v]fps=${FPS},format=yuv420p,settb=1/${FPS}[b];[a][b]xfade=transition=dissolve:duration=${fade}:offset=${seconds(prefixMs)}[v]`,
            "-map",
            "[v]",
            "-an",
            "-threads",
            "2",
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-pix_fmt",
            "yuv420p",
            out,
          ],
          TIMEOUT_MS,
          control,
        );
      } else if (next.transition === "fade") {
        const fade = seconds(next.transitionMs);
        const fadeOutAt = seconds(Math.max(0, prefixMs - next.transitionMs));
        await run(
          "ffmpeg",
          [
            "-y",
            "-i",
            picturePath,
            "-i",
            clipPaths[index],
            "-filter_complex",
            `[0:v]fade=t=out:st=${fadeOutAt}:d=${fade},fps=${FPS},format=yuv420p,settb=AVTB[a];[1:v]fade=t=in:st=0:d=${fade},fps=${FPS},format=yuv420p,settb=AVTB[b];[a][b]concat=n=2:v=1:a=0[v]`,
            "-map",
            "[v]",
            "-an",
            "-threads",
            "2",
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-pix_fmt",
            "yuv420p",
            out,
          ],
          TIMEOUT_MS,
          control,
        );
      } else {
        await run(
          "ffmpeg",
          [
            "-y",
            "-i",
            picturePath,
            "-i",
            clipPaths[index],
            "-filter_complex",
            `[0:v]fps=${FPS},format=yuv420p,settb=AVTB[a];[1:v]fps=${FPS},format=yuv420p,settb=AVTB[b];[a][b]concat=n=2:v=1:a=0[v]`,
            "-map",
            "[v]",
            "-an",
            "-threads",
            "2",
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-pix_fmt",
            "yuv420p",
            out,
          ],
          TIMEOUT_MS,
          control,
        );
      }
      picturePath = out;
      prefixMs += next.durationMs;
      await assertTempBudget(input.workDir);
    }

    if (timeline.logoAssetId) {
      const logo = await loadSource(timeline.logoAssetId, shaById.get(timeline.logoAssetId), input.workDir, "logo");
      const logoOut = path.join(input.workDir, "with-logo.mp4");
      await run(
        "ffmpeg",
        [
          "-y",
          "-i",
          picturePath,
          "-i",
          logo.filePath,
          "-filter_complex",
          "[1:v]scale=280:-1[logo];[0:v][logo]overlay=72:96",
          "-threads",
          "2",
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-pix_fmt",
          "yuv420p",
          "-an",
          logoOut,
        ],
        TIMEOUT_MS,
        control,
      );
      picturePath = logoOut;
    }

    const srtPath = path.join(input.workDir, "en-captions.srt");
    const srt = subtitleCues
      .map((cue, index) => `${index + 1}\n${srtTime(cue.startMs)} --> ${srtTime(cue.endMs)}\n${cue.text}\n`)
      .join("\n");
    await writeFile(srtPath, srt, "utf8");

    const durationSec = timeline.durationMs / 1000;
    const mixedAudio = path.join(input.workDir, "dialogue-mix.wav");
    const cues = vietnameseCues(shots);
    const perCue = cues.length > 0 && cues.every((cue) => cue.audioAssetId);
    if (perCue) {
      const chunkPaths: string[] = [];
      for (let index = 0; index < cues.length; index += 1) {
        const cue = cues[index];
        const chunk = await loadSource(cue.audioAssetId!, shaById.get(cue.audioAssetId!), input.workDir, `voice-${index}`);
        chunkPaths.push(chunk.filePath);
      }
      const inputs = chunkPaths.flatMap((filePath) => ["-i", filePath]);
      const filters = [
        `anullsrc=r=44100:cl=mono:d=${durationSec.toFixed(3)}[bed]`,
        ...cues.map(
          (cue, index) =>
            `[${index}:a]aformat=sample_rates=44100:channel_layouts=mono,atrim=0:${seconds(cue.endMs - cue.startMs)},adelay=${cue.absoluteStartMs}|${cue.absoluteStartMs}[v${index}]`,
        ),
        `[bed]${cues.map((_, index) => `[v${index}]`).join("")}amix=inputs=${cues.length + 1}:duration=first:normalize=0,atrim=0:${durationSec.toFixed(3)}[mix]`,
      ];
      await run(
        "ffmpeg",
        ["-y", ...inputs, "-filter_complex", filters.join(";"), "-map", "[mix]", "-ac", "1", mixedAudio],
        TIMEOUT_MS,
        control,
      );
    } else {
      const audio = await loadSource(timeline.audioAssetId!, shaById.get(timeline.audioAssetId!), input.workDir, "dialogue");
      await run(
        "ffmpeg",
        [
          "-y",
          "-i",
          audio.filePath,
          "-af",
          `aformat=sample_rates=44100:channel_layouts=mono,apad,atrim=0:${durationSec.toFixed(3)}`,
          mixedAudio,
        ],
        TIMEOUT_MS,
        control,
      );
    }

    const burnedPath = path.join(input.workDir, "burned.mp4");
    const subtitleFilter = `subtitles=${srtPath.replace(/\\/g, "/").replace(/:/g, "\\:")}:force_style='FontName=Inter,FontSize=22,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=2,Alignment=2,MarginL=72,MarginR=72,MarginV=180'`;
    await run(
      "ffmpeg",
      [
        "-y",
        "-i",
        picturePath,
        "-vf",
        subtitleFilter,
        "-threads",
        "2",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-pix_fmt",
        "yuv420p",
        "-an",
        burnedPath,
      ],
      TIMEOUT_MS,
      control,
    );

    await run(
      "ffmpeg",
      [
        "-y",
        "-i",
        burnedPath,
        "-i",
        mixedAudio,
        "-i",
        srtPath,
        "-map",
        "0:v",
        "-map",
        "1:a",
        "-map",
        "2:s",
        "-c:v",
        "copy",
        "-c:a",
        "aac",
        "-c:s",
        "mov_text",
        "-metadata:s:a:0",
        "language=vie",
        "-metadata:s:s:0",
        "language=eng",
        "-t",
        durationSec.toFixed(3),
        "-movflags",
        "+faststart",
        input.outputPath,
      ],
      TIMEOUT_MS,
      control,
    );

    await assertComposeSlot(holder, fence);
    await assertManifestCurrent(input.episodeId, manifest);
    const info = await stat(input.outputPath);
    if (info.size > MAX_OUTPUT_BYTES) throw new AnimationStudioError("output_too_large");
    const probe = await probeTimelineOutput(input.outputPath, durationSec);
    await assertAudible(input.outputPath);
    return { outputPath: input.outputPath, byteSize: info.size, ...probe };
  } finally {
    if (beat) clearInterval(beat);
    if (locked) await releaseComposeSlot(holder, fence).catch(() => null);
    busy = false;
  }
}

export async function probeTimelineOutput(filePath: string, expectedSec: number) {
  const raw = await run(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration:stream=codec_type,codec_name,duration,width,height",
      "-of",
      "json",
      filePath,
    ],
    15_000,
  );
  const parsed = JSON.parse(raw) as {
    format?: { duration?: string };
    streams?: Array<{ codec_type?: string; codec_name?: string; duration?: string; width?: number; height?: number }>;
  };
  const video = parsed.streams?.find((stream) => stream.codec_type === "video");
  const audio = parsed.streams?.find((stream) => stream.codec_type === "audio");
  const subtitle = parsed.streams?.find((stream) => stream.codec_type === "subtitle");
  const durationSec = Number(parsed.format?.duration || 0);
  const videoClock = Number(video?.duration || durationSec);
  const audioClock = Number(audio?.duration || durationSec);
  if (!video || video.codec_name !== "h264" || video.width !== WIDTH || video.height !== HEIGHT) {
    throw new AnimationStudioError("invalid_output_size");
  }
  if (!audio || audio.codec_name !== "aac") throw new AnimationStudioError("audio_missing");
  if (!subtitle || subtitle.codec_name !== "mov_text") throw new AnimationStudioError("subtitles_missing");
  if (durationSec < 29.2 || durationSec > 45.8 || Math.abs(durationSec - expectedSec) > 1.2) {
    throw new AnimationStudioError("invalid_duration");
  }
  if (Number.isFinite(videoClock) && Math.abs(videoClock - expectedSec) > 1.2) {
    throw new AnimationStudioError("invalid_duration");
  }
  if (Number.isFinite(audioClock) && Math.abs(audioClock - expectedSec) > 1.2) {
    throw new AnimationStudioError("invalid_duration");
  }
  if (Number.isFinite(videoClock) && Number.isFinite(audioClock) && Math.abs(videoClock - audioClock) > 0.6) {
    throw new AnimationStudioError("invalid_duration");
  }
  return {
    width: video.width,
    height: video.height,
    durationSec,
    videoCodec: video.codec_name,
    hasAudio: true,
    hasSubtitles: true,
  };
}

async function assertAudible(filePath: string) {
  const stderr = await new Promise<string>((resolve, reject) => {
    const child = spawn("ffmpeg", ["-i", filePath, "-af", "volumedetect", "-f", "null", "-"], {
      stdio: ["ignore", "ignore", "pipe"],
    });
    let out = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new AnimationStudioError("ffmpeg_timeout"));
    }, 30_000);
    child.stderr.on("data", (chunk: Buffer) => {
      out += chunk.toString("utf8");
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", () => {
      clearTimeout(timer);
      resolve(out);
    });
  });
  const match = stderr.match(/mean_volume:\s*(-?[\d.]+)\s*dB/);
  const mean = match ? Number(match[1]) : -100;
  if (!Number.isFinite(mean) || mean < -50) throw new AnimationStudioError("audio_missing");
}

export async function sampleFrameRgb(filePath: string, atSec: number): Promise<Buffer> {
  const { mkdtemp, rm } = await import("fs/promises");
  const { tmpdir } = await import("os");
  const dir = await mkdtemp(path.join(tmpdir(), "sf-anim-frame-"));
  const frame = path.join(dir, "frame.rgb");
  try {
    await run("ffmpeg", [
      "-y",
      "-ss",
      atSec.toFixed(3),
      "-i",
      filePath,
      "-frames:v",
      "1",
      "-f",
      "rawvideo",
      "-pix_fmt",
      "rgb24",
      frame,
    ]);
    return await readFile(frame);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

import { spawn } from "child_process";
import { mkdir, readFile, stat, writeFile } from "fs/promises";
import path from "path";
import sharp from "sharp";
import { prisma } from "@/lib/db";
import { AnimationStudioError } from "./errors";
import { readPrivateObject } from "./storage";
import { loadApprovedTimeline } from "./timeline";
import { assertTimelineReady } from "./timeline-readiness";

const WIDTH = 1080;
const HEIGHT = 1920;
const FPS = 24;
const TIMEOUT_MS = 180_000;
const MAX_OUTPUT_BYTES = 80 * 1024 * 1024;

let busy = false;

function run(command: string, args: string[], timeoutMs = TIMEOUT_MS): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new AnimationStudioError("ffmpeg_timeout"));
    }, timeoutMs);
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
}): Promise<TimelineComposeResult> {
  if (busy) throw new AnimationStudioError("ffmpeg_busy");
  busy = true;
  try {
    await assertTimelineReady(input.episodeId);
    const timeline = await loadApprovedTimeline(input.episodeId);
    if (!timeline) throw new AnimationStudioError("missing_approved_media", "approved_timeline");
    await mkdir(input.workDir, { recursive: true, mode: 0o700 });

    const clipPaths: string[] = [];
    const subtitleCues: Array<{ startMs: number; endMs: number; text: string }> = [];
    let cursorMs = 0;
    let shotIndex = 0;

    for (const scene of timeline.scenes) {
      for (const shot of scene.shots) {
        shotIndex += 1;
        const asset = await prisma.animAsset.findUniqueOrThrow({ where: { id: shot.assetId! } });
        const sourcePath = path.join(input.workDir, `src-${shotIndex}.${extensionFor(asset.mimeType)}`);
        const sourceBytes = await readPrivateObject(asset.storageKey);
        if (asset.mimeType.startsWith("image/")) {
          try {
            await sharp(sourceBytes, { failOn: "error", limitInputPixels: 25_000_000 }).metadata();
          } catch {
            throw new AnimationStudioError("ffmpeg_failed", "approved shot image could not be decoded");
          }
        }
        await writeFile(sourcePath, sourceBytes, { mode: 0o600 });
        const clipPath = path.join(input.workDir, `clip-${shotIndex}.mp4`);
        const duration = seconds(shot.durationMs);
        const filters = [cropFilter(shot)];
        if (shot.transition !== "cut" && shot.transitionMs > 0) {
          const fade = seconds(shot.transitionMs);
          filters.push(`fade=t=in:st=0:d=${fade}`);
          filters.push(`fade=t=out:st=${seconds(Math.max(0, shot.durationMs - shot.transitionMs))}:d=${fade}`);
        }
        const args =
          asset.mimeType === "video/mp4"
            ? ["-y", "-stream_loop", "-1", "-i", sourcePath, "-t", duration, "-vf", filters.join(","), "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", clipPath]
            : ["-y", "-loop", "1", "-i", sourcePath, "-t", duration, "-vf", filters.join(","), "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", clipPath];
        await run("ffmpeg", args);
        clipPaths.push(clipPath);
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

    const listPath = path.join(input.workDir, "clips.txt");
    await writeFile(listPath, clipPaths.map((clip) => `file '${clip.replace(/'/g, "'\\''")}'`).join("\n"), "utf8");
    const joinedPath = path.join(input.workDir, "joined.mp4");
    await run("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", listPath, "-c", "copy", joinedPath]);

    let picturePath = joinedPath;
    if (timeline.logoAssetId) {
      const logo = await prisma.animAsset.findUniqueOrThrow({ where: { id: timeline.logoAssetId } });
      const logoPath = path.join(input.workDir, `logo.${extensionFor(logo.mimeType)}`);
      await writeFile(logoPath, await readPrivateObject(logo.storageKey), { mode: 0o600 });
      const logoOut = path.join(input.workDir, "with-logo.mp4");
      await run("ffmpeg", [
        "-y",
        "-i",
        joinedPath,
        "-i",
        logoPath,
        "-filter_complex",
        "[1:v]scale=280:-1[logo];[0:v][logo]overlay=72:96",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-an",
        logoOut,
      ]);
      picturePath = logoOut;
    }

    const srtPath = path.join(input.workDir, "en-captions.srt");
    const srt = subtitleCues
      .map((cue, index) => `${index + 1}\n${srtTime(cue.startMs)} --> ${srtTime(cue.endMs)}\n${cue.text}\n`)
      .join("\n");
    await writeFile(srtPath, srt, "utf8");

    const audioAsset = await prisma.animAsset.findUniqueOrThrow({ where: { id: timeline.audioAssetId! } });
    const audioPath = path.join(input.workDir, `dialogue.${extensionFor(audioAsset.mimeType)}`);
    await writeFile(audioPath, await readPrivateObject(audioAsset.storageKey), { mode: 0o600 });
    const durationSec = timeline.durationMs / 1000;
    const mixedAudio = path.join(input.workDir, "dialogue-mix.wav");
    await run("ffmpeg", [
      "-y",
      "-i",
      audioPath,
      "-af",
      `aformat=sample_rates=44100:channel_layouts=mono,apad,atrim=0:${durationSec.toFixed(3)}`,
      mixedAudio,
    ]);

    const burnedPath = path.join(input.workDir, "burned.mp4");
    const subtitleFilter = `subtitles=${srtPath.replace(/\\/g, "/").replace(/:/g, "\\:")}:force_style='FontName=Inter,FontSize=22,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=2,Alignment=2,MarginL=72,MarginR=72,MarginV=180'`;
    await run("ffmpeg", [
      "-y",
      "-i",
      picturePath,
      "-vf",
      subtitleFilter,
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-an",
      burnedPath,
    ]);

    await run("ffmpeg", [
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
    ]);

    const info = await stat(input.outputPath);
    if (info.size > MAX_OUTPUT_BYTES) throw new AnimationStudioError("output_too_large");
    const probe = await probeTimelineOutput(input.outputPath, durationSec);
    await assertAudible(input.outputPath);
    return { outputPath: input.outputPath, byteSize: info.size, ...probe };
  } finally {
    busy = false;
  }
}

export async function probeTimelineOutput(filePath: string, expectedSec: number) {
  const raw = await run(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration:stream=codec_type,codec_name,width,height", "-of", "json", filePath],
    15_000,
  );
  const parsed = JSON.parse(raw) as {
    format?: { duration?: string };
    streams?: Array<{ codec_type?: string; codec_name?: string; width?: number; height?: number }>;
  };
  const video = parsed.streams?.find((stream) => stream.codec_type === "video");
  const audio = parsed.streams?.find((stream) => stream.codec_type === "audio");
  const subtitle = parsed.streams?.find((stream) => stream.codec_type === "subtitle");
  const durationSec = Number(parsed.format?.duration || 0);
  if (!video || video.codec_name !== "h264" || video.width !== WIDTH || video.height !== HEIGHT) {
    throw new AnimationStudioError("invalid_output_size");
  }
  if (!audio) throw new AnimationStudioError("audio_missing");
  if (!subtitle) throw new AnimationStudioError("subtitles_missing");
  if (durationSec < 29.2 || durationSec > 45.8 || Math.abs(durationSec - expectedSec) > 1.2) {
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

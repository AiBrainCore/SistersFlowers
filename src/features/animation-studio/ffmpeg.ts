import { spawn } from "child_process";
import { mkdir, stat, writeFile } from "fs/promises";
import path from "path";
import { AnimationStudioError } from "./errors";

const MAX_DURATION_SEC = 45;
const MIN_DURATION_SEC = 1;
const TIMEOUT_MS = 90_000;
const MAX_OUTPUT_BYTES = 80 * 1024 * 1024;

let busy = false;

function run(command: string, args: string[], timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new AnimationStudioError("ffmpeg_timeout"));
    }, timeoutMs);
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
      if (code === 0) resolve();
      else reject(new AnimationStudioError("ffmpeg_failed", `ffmpeg exited ${code}`));
    });
  });
}

export type ComposeInput = {
  workDir: string;
  outputPath: string;
  durationSec: number;
  /**
   * Optional real audio file. When omitted, the mock pipeline writes a generated
   * tone and tags that placeholder track as Vietnamese. This is not a spoken voice.
   */
  audioPath?: string;
  captionsSrt?: string;
};

/**
 * Pipeline smoke-test render: 1080x1920 MP4, placeholder tone tagged `vie`,
 * and English `mov_text` captions. This is not scene animation and not a spoken Vietnamese performance.
 * One compose may run at a time in this process.
 */
export async function composeVerticalMp4(input: ComposeInput): Promise<{
  outputPath: string;
  byteSize: number;
  width: number;
  height: number;
}> {
  if (busy) throw new AnimationStudioError("ffmpeg_busy");
  const duration = Math.round(input.durationSec);
  if (duration < MIN_DURATION_SEC || duration > MAX_DURATION_SEC) {
    throw new AnimationStudioError("invalid_duration");
  }
  busy = true;
  try {
    await mkdir(input.workDir, { recursive: true });
    const audioPath = input.audioPath || path.join(input.workDir, "vi-audio.wav");
    if (!input.audioPath) {
      await run(
        "ffmpeg",
        [
          "-y",
          "-f",
          "lavfi",
          "-i",
          `sine=frequency=440:sample_rate=44100:duration=${duration}`,
          "-ac",
          "1",
          audioPath,
        ],
        20_000,
      );
    }
    const captionsPath = path.join(input.workDir, "en-captions.srt");
    const srt =
      input.captionsSrt ||
      `1\n00:00:00,000 --> 00:00:02,000\nSisters Flowers\n`;
    await writeFile(captionsPath, srt, "utf8");

    await run(
      "ffmpeg",
      [
        "-y",
        "-f",
        "lavfi",
        "-i",
        `color=c=0xC24712:s=1080x1920:d=${duration}:r=24`,
        "-i",
        audioPath,
        "-i",
        captionsPath,
        "-map",
        "0:v",
        "-map",
        "1:a",
        "-map",
        "2:s",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-c:s",
        "mov_text",
        "-metadata:s:a:0",
        "language=vie",
        "-metadata:s:s:0",
        "language=eng",
        "-t",
        String(duration),
        "-movflags",
        "+faststart",
        input.outputPath,
      ],
      TIMEOUT_MS,
    );

    const info = await stat(input.outputPath);
    if (info.size > MAX_OUTPUT_BYTES) throw new AnimationStudioError("output_too_large");
    const probe = await probeVideo(input.outputPath);
    if (probe.width !== 1080 || probe.height !== 1920) {
      throw new AnimationStudioError("invalid_output_size");
    }
    return { outputPath: input.outputPath, byteSize: info.size, ...probe };
  } finally {
    busy = false;
  }
}

function probeVideo(filePath: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "ffprobe",
      [
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=width,height",
        "-of",
        "csv=p=0",
        filePath,
      ],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    let out = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new AnimationStudioError("ffprobe_timeout"));
    }, 15_000);
    child.stdout.on("data", (chunk: Buffer) => {
      out += chunk.toString("utf8");
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new AnimationStudioError("ffprobe_failed"));
        return;
      }
      const [width, height] = out.trim().split(",").map((part) => Number(part));
      resolve({ width, height });
    });
  });
}

export async function probeStreams(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "ffprobe",
      ["-v", "error", "-show_entries", "stream=codec_type,codec_name:stream_tags=language", "-of", "json", filePath],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    let out = "";
    child.stdout.on("data", (chunk: Buffer) => {
      out += chunk.toString("utf8");
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) reject(new AnimationStudioError("ffprobe_failed"));
      else resolve(out);
    });
  });
}

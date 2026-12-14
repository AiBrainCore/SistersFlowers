import { spawn } from "child_process";
import { mkdtemp, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { AnimationStudioError } from "./errors";

function runCapture(command: string, args: string[], timeoutMs: number): Promise<string> {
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
      if (stdout.length > 20_000) stdout = stdout.slice(-20_000);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
      if (stderr.length > 8000) stderr = stderr.slice(-8000);
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(`${stdout}\n${stderr}`);
      else reject(new AnimationStudioError("voice_unreadable"));
    });
  });
}

async function withTempAudio<T>(bytes: Buffer, extension: string, fn: (filePath: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(path.join(tmpdir(), "sf-anim-voice-"));
  const filePath = path.join(dir, `clip.${extension}`);
  try {
    await writeFile(filePath, bytes, { mode: 0o600 });
    return await fn(filePath);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function probeAudioDurationMs(bytes: Buffer, mimeType: string): Promise<number> {
  const extension = mimeType === "audio/mpeg" ? "mp3" : "wav";
  return withTempAudio(bytes, extension, async (filePath) => {
    const raw = await runCapture(
      "ffprobe",
      ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", filePath],
      15_000,
    );
    const seconds = Number(raw.trim().split("\n")[0]);
    if (!Number.isFinite(seconds) || seconds <= 0) throw new AnimationStudioError("voice_unreadable");
    return Math.round(seconds * 1000);
  });
}

export async function windowMeanVolumeDb(
  bytes: Buffer,
  mimeType: string,
  startMs: number,
  durationMs: number,
): Promise<number> {
  const extension = mimeType === "audio/mpeg" ? "mp3" : "wav";
  return withTempAudio(bytes, extension, async (filePath) => {
    const raw = await runCapture(
      "ffmpeg",
      [
        "-v",
        "info",
        "-ss",
        (Math.max(0, startMs) / 1000).toFixed(3),
        "-t",
        (Math.max(200, durationMs) / 1000).toFixed(3),
        "-i",
        filePath,
        "-af",
        "volumedetect",
        "-f",
        "null",
        "-",
      ],
      20_000,
    );
    const match = raw.match(/mean_volume:\s*(-?[\d.]+)\s*dB/);
    const mean = match ? Number(match[1]) : -100;
    if (!Number.isFinite(mean)) throw new AnimationStudioError("voice_unreadable");
    return mean;
  });
}

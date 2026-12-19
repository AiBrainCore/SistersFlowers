import { spawn } from "child_process";
import { mkdtemp, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import sharp from "sharp";
import { AnimationStudioError } from "./errors";

const IMAGE_FORMATS: Record<string, string> = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

function startsWith(bytes: Buffer, signature: number[]) {
  if (bytes.length < signature.length) return false;
  return signature.every((value, index) => bytes[index] === value);
}

function ascii(bytes: Buffer, start: number, length: number) {
  return bytes.subarray(start, start + length).toString("ascii");
}

export function sniffMediaType(bytes: Buffer): string | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") {
    return "image/webp";
  }
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WAVE") {
    return "audio/wav";
  }
  if (bytes.length >= 3 && ascii(bytes, 0, 3) === "ID3") return "audio/mpeg";
  if (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return "audio/mpeg";
  if (bytes.length >= 12 && ascii(bytes, 4, 4) === "ftyp") return "video/mp4";
  if (looksLikeText(bytes)) {
    const text = bytes.toString("utf8").trimStart();
    if (text.startsWith("WEBVTT")) return "text/vtt";
    if (/^\d+\s*\n\d{2}:\d{2}:\d{2}/.test(text) || text.includes("-->")) return "application/x-subrip";
    return "text/plain";
  }
  return null;
}

function looksLikeText(bytes: Buffer) {
  if (bytes.includes(0)) return false;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return !/[\u0001-\u0008\u000b\u000c\u000e-\u001f]/.test(text);
  } catch {
    return false;
  }
}

function rejectMarkup(bytes: Buffer) {
  const head = bytes.subarray(0, Math.min(bytes.length, 512)).toString("utf8").trimStart().toLowerCase();
  const imageSignature =
    startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) ||
    startsWith(bytes, [0xff, 0xd8, 0xff]) ||
    (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP");
  if (
    head.startsWith("<svg") ||
    head.startsWith("<?xml") ||
    head.startsWith("<!doctype") ||
    head.startsWith("<html") ||
    head.startsWith("<script") ||
    (!imageSignature && head.includes("<svg"))
  ) {
    throw new AnimationStudioError("unsupported_media");
  }
}

async function assertDecodedImage(bytes: Buffer, mimeType: string) {
  const image = sharp(bytes, { failOn: "error", limitInputPixels: 25_000_000, animated: false });
  const meta = await image.metadata();
  const detected = meta.format ? IMAGE_FORMATS[meta.format] : undefined;
  if (!detected || detected !== mimeType || !meta.width || !meta.height) {
    throw new AnimationStudioError("unsupported_media");
  }
  await image.clone().resize(8, 8, { fit: "inside" }).raw().toBuffer();
}

function probeFile(filePath: string): Promise<{
  streams?: Array<{ codec_type?: string; codec_name?: string }>;
}> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "ffprobe",
      [
        "-v",
        "error",
        "-protocol_whitelist",
        "file",
        "-show_streams",
        "-of",
        "json",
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
      if (out.length > 200_000) {
        child.kill("SIGKILL");
        reject(new AnimationStudioError("unsupported_media"));
      }
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new AnimationStudioError("unsupported_media"));
        return;
      }
      try {
        resolve(JSON.parse(out) as { streams?: Array<{ codec_type?: string; codec_name?: string }> });
      } catch {
        reject(new AnimationStudioError("unsupported_media"));
      }
    });
  });
}

const AUDIO_CODECS = new Set(["pcm_s16le", "pcm_s24le", "pcm_f32le", "pcm_u8", "mp3", "aac"]);
const VIDEO_CODECS = new Set(["h264", "aac", "mp3"]);

async function assertProbedMedia(bytes: Buffer, mimeType: string) {
  const workDir = await mkdtemp(path.join(tmpdir(), "sf-anim-probe-"));
  const filePath = path.join(workDir, "upload.bin");
  try {
    await writeFile(filePath, bytes, { mode: 0o600 });
    const probe = await probeFile(filePath);
    const streams = probe.streams || [];
    if (!streams.length) throw new AnimationStudioError("unsupported_media");
    if (mimeType === "video/mp4") {
      const video = streams.find((stream) => stream.codec_type === "video");
      if (!video || !VIDEO_CODECS.has(video.codec_name || "")) {
        throw new AnimationStudioError("unsupported_media");
      }
      for (const stream of streams) {
        if (stream.codec_type === "audio" && !AUDIO_CODECS.has(stream.codec_name || "")) {
          throw new AnimationStudioError("unsupported_media");
        }
        if (stream.codec_type === "video" && stream.codec_name !== "h264") {
          throw new AnimationStudioError("unsupported_media");
        }
        if (
          stream.codec_type !== "video" &&
          stream.codec_type !== "audio" &&
          stream.codec_type !== "subtitle"
        ) {
          throw new AnimationStudioError("unsupported_media");
        }
      }
      return;
    }
    const audio = streams.find((stream) => stream.codec_type === "audio");
    if (!audio || !AUDIO_CODECS.has(audio.codec_name || "")) {
      throw new AnimationStudioError("unsupported_media");
    }
    if (mimeType === "audio/mpeg" && audio.codec_name !== "mp3") {
      throw new AnimationStudioError("unsupported_media");
    }
    if (mimeType === "audio/wav" && !(audio.codec_name || "").startsWith("pcm_")) {
      throw new AnimationStudioError("unsupported_media");
    }
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

/**
 * Accept media only when the declared type matches the bytes.
 * Images are decoded. Audio and video are probed. SVG and markup polyglots are rejected.
 */
export async function validateAssetBytes(bytes: Buffer, declaredMime: string): Promise<string> {
  const declared = declaredMime.split(";")[0].trim().toLowerCase();
  rejectMarkup(bytes);
  const sniffed = sniffMediaType(bytes);
  if (!sniffed || sniffed !== declared) throw new AnimationStudioError("unsupported_media");

  if (declared === "image/png" || declared === "image/jpeg" || declared === "image/webp") {
    await assertDecodedImage(bytes, declared);
  } else if (declared === "audio/wav" || declared === "audio/mpeg" || declared === "video/mp4") {
    await assertProbedMedia(bytes, declared);
  } else if (
    declared === "text/plain" ||
    declared === "application/x-subrip" ||
    declared === "text/vtt"
  ) {
    if (!looksLikeText(bytes)) throw new AnimationStudioError("unsupported_media");
  } else {
    throw new AnimationStudioError("unsupported_media");
  }
  return declared;
}

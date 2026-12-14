import { NextResponse } from "next/server";
import { getStaffSession } from "@/lib/admin-auth";
import { canUseAnimationStudio } from "@/features/animation-studio/authz";
import { AnimationStudioError } from "@/features/animation-studio/errors";
import { synthesizeReadAloud } from "@/features/animation-studio/read-aloud";
import { getStudioSettings, isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { probeAudioDurationMs } from "@/features/animation-studio/timeline-audio";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const staff = await getStaffSession();
  if (!staff || !canUseAnimationStudio(staff.role)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!(await isAnimationStudioEnabled())) {
    return NextResponse.json({ error: "module_disabled" }, { status: 404 });
  }
  const settings = await getStudioSettings();
  let body: { text?: unknown; voiceId?: unknown; language?: unknown; cueDurationMs?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid_read_aloud" }, { status: 400 });
  }
  try {
    const result = await synthesizeReadAloud(
      {
        text: typeof body.text === "string" ? body.text : "",
        voiceId: typeof body.voiceId === "string" ? body.voiceId : undefined,
        language: typeof body.language === "string" ? body.language : undefined,
        cueDurationMs: typeof body.cueDurationMs === "number" ? body.cueDurationMs : undefined,
      },
      {
        paidGenerationEnabled: settings.paidGenerationEnabled,
        probeDurationMs: probeAudioDurationMs,
      },
    );
    const headers = new Headers({
      "Content-Type": result.contentType,
      "Content-Length": String(result.bytes.byteLength),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    if (result.durationMs != null) headers.set("X-Voice-Duration-Ms", String(result.durationMs));
    if (result.fitsCue != null) headers.set("X-Voice-Fits-Cue", result.fitsCue ? "1" : "0");
    return new NextResponse(new Uint8Array(result.bytes), { status: 200, headers });
  } catch (error) {
    const code = error instanceof AnimationStudioError ? error.code : "voice_preview_failed";
    const status =
      code === "paid_generation_disabled" || code === "voice_key_missing"
        ? 409
        : code === "unknown_voice"
          ? 404
          : 400;
    return NextResponse.json({ error: code }, { status });
  }
}

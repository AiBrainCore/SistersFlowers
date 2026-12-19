import { buildFalInput, type FalMediaInput } from "./fal";

export type VideoProviderId = "fal" | "replicate" | "wavespeed" | "kie" | "runninghub";

export type VideoProviderAdapter = {
  id: VideoProviderId;
  label: string;
  implemented: boolean;
  buildRequest(input: FalMediaInput): { endpoint: string; body: Record<string, unknown> };
};

export const falVideoAdapter: VideoProviderAdapter = {
  id: "fal",
  label: "fal.ai",
  implemented: true,
  buildRequest: buildFalInput,
};

/** Listed for a later adapter. These providers are not connected in this stage. */
export const FUTURE_VIDEO_PROVIDERS: Array<{ id: VideoProviderId; label: string; implemented: false }> = [
  { id: "replicate", label: "Replicate", implemented: false },
  { id: "wavespeed", label: "WaveSpeedAI", implemented: false },
  { id: "kie", label: "Kie AI", implemented: false },
  { id: "runninghub", label: "RunningHub", implemented: false },
];

export function videoProviderAdapter(id: VideoProviderId): VideoProviderAdapter | null {
  if (id === "fal") return falVideoAdapter;
  return null;
}

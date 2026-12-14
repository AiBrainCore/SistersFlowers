export type MediaKind = "generate_image" | "generate_video";

export type MediaCapability = {
  id: string;
  family: "mock" | "wan" | "hailuo" | "kling";
  endpoint: string;
  kind: MediaKind;
  modelVersion: string;
  /** first_frame | first_and_last_frame | reference_images */
  referenceMode: "first_frame" | "first_and_last_frame" | "reference_images" | "none";
  durationsSec: number[];
  aspectRatios: string[];
  resolutions: string[];
  pricingVerified: boolean;
  pricingNote: string;
  pricingSource: string;
  estimateMicros(input: { durationSec: number; resolution: string }): bigint;
};

function perSecond(durationSec: number, microsPerSecond: number): bigint {
  return BigInt(Math.max(1, durationSec)) * BigInt(microsPerSecond);
}

const WAN_SECONDS = Array.from({ length: 29 }, (_, index) => index + 2);

export const MEDIA_CAPABILITIES: MediaCapability[] = [
  {
    id: "mock-video",
    family: "mock",
    endpoint: "mock",
    kind: "generate_video",
    modelVersion: "mock-1",
    referenceMode: "first_frame",
    durationsSec: [5, 6, 10],
    aspectRatios: ["9:16"],
    resolutions: ["720p", "1080p"],
    pricingVerified: true,
    pricingNote: "Mock generation records the estimate as internal cost and bills 0.",
    pricingSource: "local",
    estimateMicros: ({ durationSec }) => perSecond(durationSec, 10000),
  },
  {
    id: "mock-image",
    family: "mock",
    endpoint: "mock",
    kind: "generate_image",
    modelVersion: "mock-1",
    referenceMode: "reference_images",
    durationsSec: [0],
    aspectRatios: ["9:16", "1:1"],
    resolutions: ["720p", "1080p"],
    pricingVerified: true,
    pricingNote: "Mock stills record the estimate as internal cost and bill 0.",
    pricingSource: "local",
    estimateMicros: () => BigInt(20000),
  },
  {
    id: "wan-3.0-image-to-video",
    family: "wan",
    endpoint: "alibaba/wan-3.0/image-to-video",
    kind: "generate_video",
    modelVersion: "wan-3.0",
    referenceMode: "first_and_last_frame",
    durationsSec: WAN_SECONDS,
    aspectRatios: ["adaptive", "16:9", "4:3", "1:1", "3:4", "9:16"],
    resolutions: ["480p", "720p", "1080p"],
    pricingVerified: true,
    pricingNote: "USD per output second: 480p 0.05, 720p 0.10, 1080p 0.20. Audio is included.",
    pricingSource: "https://fal.ai/learn/tools/how-to-use-wan-3",
    estimateMicros: ({ durationSec, resolution }) => {
      const rate = resolution === "1080p" ? 200000 : resolution === "480p" ? 50000 : 100000;
      return perSecond(durationSec, rate);
    },
  },
  {
    id: "wan-3.0-reference-to-video",
    family: "wan",
    endpoint: "alibaba/wan-3.0/reference-to-video",
    kind: "generate_video",
    modelVersion: "wan-3.0",
    referenceMode: "reference_images",
    durationsSec: WAN_SECONDS,
    aspectRatios: ["adaptive", "16:9", "4:3", "1:1", "3:4", "9:16"],
    resolutions: ["480p", "720p", "1080p"],
    pricingVerified: true,
    pricingNote: "Same per-second rates as Wan 3.0 image-to-video. Reference files are not priced separately.",
    pricingSource: "https://fal.ai/learn/tools/how-to-use-wan-3",
    estimateMicros: ({ durationSec, resolution }) => {
      const rate = resolution === "1080p" ? 200000 : resolution === "480p" ? 50000 : 100000;
      return perSecond(durationSec, rate);
    },
  },
  {
    id: "hailuo-2.3-standard-image-to-video",
    family: "hailuo",
    endpoint: "fal-ai/minimax/hailuo-2.3/standard/image-to-video",
    kind: "generate_video",
    modelVersion: "hailuo-2.3-standard",
    referenceMode: "first_frame",
    durationsSec: [6, 10],
    aspectRatios: [],
    resolutions: ["768p"],
    pricingVerified: true,
    pricingNote: "USD 0.28 per 6 second video and 0.56 per 10 second video. No aspect-ratio field is documented.",
    pricingSource: "https://fal.ai/models/fal-ai/minimax/hailuo-2.3/standard/image-to-video",
    estimateMicros: ({ durationSec }) => (durationSec === 10 ? BigInt(560000) : BigInt(280000)),
  },
  {
    id: "hailuo-2.3-pro-image-to-video",
    family: "hailuo",
    endpoint: "fal-ai/minimax/hailuo-2.3/pro/image-to-video",
    kind: "generate_video",
    modelVersion: "hailuo-2.3-pro",
    referenceMode: "first_frame",
    durationsSec: [6],
    aspectRatios: [],
    resolutions: ["1080p"],
    pricingVerified: false,
    pricingNote: "The public model page lists prompt and image_url. Duration and price were not published on that page.",
    pricingSource: "https://fal.ai/models/fal-ai/minimax/hailuo-2.3/pro/image-to-video/api",
    estimateMicros: () => BigInt(560000),
  },
  {
    id: "kling-2.5-turbo-pro-image-to-video",
    family: "kling",
    endpoint: "fal-ai/kling-video/v2.5-turbo/pro/image-to-video",
    kind: "generate_video",
    modelVersion: "kling-2.5-turbo-pro",
    referenceMode: "first_and_last_frame",
    durationsSec: [5, 10],
    aspectRatios: [],
    resolutions: [],
    pricingVerified: false,
    pricingNote: "Duration is 5 or 10 seconds. A public unit price was not listed on the API page used for this registry.",
    pricingSource: "https://fal.ai/models/fal-ai/kling-video/v2.5-turbo/pro/image-to-video/api",
    estimateMicros: ({ durationSec }) => perSecond(durationSec, 140000),
  },
];

export function mediaCapability(modelId: string): MediaCapability | null {
  const configured = process.env[`ANIMATION_MODEL_${modelId.replace(/[^a-zA-Z0-9]/g, "_").toUpperCase()}`]?.trim();
  const found = MEDIA_CAPABILITIES.find((row) => row.id === modelId);
  if (!found) return null;
  if (!configured) return found;
  return { ...found, endpoint: configured };
}

export function assertMediaRequestSupported(
  capability: MediaCapability,
  input: { durationSec: number; aspectRatio: string; resolution: string; hasReference: boolean },
) {
  if (capability.kind === "generate_video" && !capability.durationsSec.includes(input.durationSec)) {
    return "unsupported_duration";
  }
  if (capability.aspectRatios.length && !capability.aspectRatios.includes(input.aspectRatio)) {
    return "unsupported_aspect";
  }
  if (capability.resolutions.length && !capability.resolutions.includes(input.resolution)) {
    return "unsupported_resolution";
  }
  if (capability.referenceMode !== "none" && capability.kind === "generate_video" && !input.hasReference) {
    return "reference_required";
  }
  return null;
}

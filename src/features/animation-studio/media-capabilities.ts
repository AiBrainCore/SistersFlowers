export type MediaKind = "generate_image" | "generate_video";

export type MediaPayloadShape =
  | "mock"
  | "wan3"
  | "wan22"
  | "h3"
  | "h3ref"
  | "hailuo"
  | "kling";

export type MediaCapability = {
  id: string;
  family: "mock" | "wan" | "hailuo" | "kling" | "h3";
  provider: "local" | "fal";
  payloadShape: MediaPayloadShape;
  endpoint: string;
  kind: MediaKind;
  modelVersion: string;
  /** first_frame | first_and_last_frame | reference_images */
  referenceMode: "first_frame" | "first_and_last_frame" | "reference_images" | "none";
  durationsSec: number[];
  aspectRatios: string[];
  resolutions: string[];
  pricingVerified: boolean;
  /** clip prices are charged once per video. second prices multiply by requested duration. */
  billingUnit: "clip" | "second" | "internal";
  pricingNote: string;
  pricingSource: string;
  pricingCheckedAt: string;
  durationControl: "request" | "provider_fixed";
  estimateMicros(input: { durationSec: number; resolution: string }): bigint;
};

function perSecond(durationSec: number, microsPerSecond: number): bigint {
  return BigInt(Math.max(1, durationSec)) * BigInt(microsPerSecond);
}

const WAN_SECONDS = Array.from({ length: 29 }, (_, index) => index + 2);
const CHECKED = "2026-12-15";

export const MEDIA_CAPABILITIES: MediaCapability[] = [
  {
    id: "mock-video",
    family: "mock",
    provider: "local",
    payloadShape: "mock",
    endpoint: "mock",
    kind: "generate_video",
    modelVersion: "mock-1",
    referenceMode: "first_frame",
    durationsSec: [5, 6, 10],
    aspectRatios: ["9:16"],
    resolutions: ["720p", "1080p"],
    pricingVerified: true,
    billingUnit: "internal",
    pricingNote: "Mock generation records the estimate as internal cost and bills 0.",
    pricingSource: "local",
    pricingCheckedAt: CHECKED,
    durationControl: "request",
    estimateMicros: ({ durationSec }) => perSecond(durationSec, 10000),
  },
  {
    id: "mock-image",
    family: "mock",
    provider: "local",
    payloadShape: "mock",
    endpoint: "mock",
    kind: "generate_image",
    modelVersion: "mock-1",
    referenceMode: "reference_images",
    durationsSec: [0],
    aspectRatios: ["9:16", "1:1"],
    resolutions: ["720p", "1080p"],
    pricingVerified: true,
    billingUnit: "internal",
    pricingNote: "Mock stills record the estimate as internal cost and bill 0.",
    pricingSource: "local",
    pricingCheckedAt: CHECKED,
    durationControl: "request",
    estimateMicros: () => BigInt(20000),
  },
  {
    id: "wan-2.2-turbo-image-to-video",
    family: "wan",
    provider: "fal",
    payloadShape: "wan22",
    endpoint: "fal-ai/wan/v2.2-a14b/image-to-video/turbo",
    kind: "generate_video",
    modelVersion: "wan-2.2-a14b-turbo",
    referenceMode: "first_frame",
    durationsSec: [5],
    aspectRatios: ["auto", "16:9", "9:16", "1:1"],
    resolutions: ["480p", "580p", "720p"],
    pricingVerified: true,
    billingUnit: "clip",
    pricingNote: "USD per video, not per second: 480p 0.05, 580p 0.075, 720p 0.10. The published schema has no duration field, so 5 seconds is the planned pilot length and the returned clip length must be checked after generation.",
    pricingSource: "https://fal.ai/models/fal-ai/wan/v2.2-a14b/image-to-video/turbo",
    pricingCheckedAt: CHECKED,
    durationControl: "provider_fixed",
    estimateMicros: ({ resolution }) => {
      if (resolution === "480p") return BigInt(50000);
      if (resolution === "580p") return BigInt(75000);
      return BigInt(100000);
    },
  },
  {
    id: "wan-3.0-image-to-video",
    family: "wan",
    provider: "fal",
    payloadShape: "wan3",
    endpoint: "alibaba/wan-3.0/image-to-video",
    kind: "generate_video",
    modelVersion: "wan-3.0",
    referenceMode: "first_and_last_frame",
    durationsSec: WAN_SECONDS,
    aspectRatios: ["adaptive", "16:9", "4:3", "1:1", "3:4", "9:16"],
    resolutions: ["480p", "720p", "1080p"],
    pricingVerified: true,
    billingUnit: "second",
    pricingNote: "USD per output second: 480p 0.05, 720p 0.10, 1080p 0.20. Audio is included.",
    pricingSource: "https://fal.ai/learn/tools/how-to-use-wan-3",
    pricingCheckedAt: CHECKED,
    durationControl: "request",
    estimateMicros: ({ durationSec, resolution }) => {
      const rate = resolution === "1080p" ? 200000 : resolution === "480p" ? 50000 : 100000;
      return perSecond(durationSec, rate);
    },
  },
  {
    id: "wan-3.0-reference-to-video",
    family: "wan",
    provider: "fal",
    payloadShape: "wan3",
    endpoint: "alibaba/wan-3.0/reference-to-video",
    kind: "generate_video",
    modelVersion: "wan-3.0",
    referenceMode: "reference_images",
    durationsSec: WAN_SECONDS,
    aspectRatios: ["adaptive", "16:9", "4:3", "1:1", "3:4", "9:16"],
    resolutions: ["480p", "720p", "1080p"],
    pricingVerified: true,
    billingUnit: "second",
    pricingNote: "Same per-second rates as Wan 3.0 image-to-video. Reference files are not priced separately.",
    pricingSource: "https://fal.ai/learn/tools/how-to-use-wan-3",
    pricingCheckedAt: CHECKED,
    durationControl: "request",
    estimateMicros: ({ durationSec, resolution }) => {
      const rate = resolution === "1080p" ? 200000 : resolution === "480p" ? 50000 : 100000;
      return perSecond(durationSec, rate);
    },
  },
  {
    id: "h3-max-turbo-image-to-video",
    family: "h3",
    provider: "fal",
    payloadShape: "h3",
    endpoint: "minimax/h3-max-turbo/image-to-video",
    kind: "generate_video",
    modelVersion: "h3-max-turbo",
    referenceMode: "first_frame",
    durationsSec: [5],
    aspectRatios: [],
    resolutions: ["480p", "768p", "1080p"],
    pricingVerified: true,
    billingUnit: "second",
    pricingNote: "Official page rate per second: 480p 0.025, 768p 0.04, 1080p 0.08. A 5 second 480p clip is 0.125. The earlier 0.015 per second figure does not match this page.",
    pricingSource: "https://fal.ai/models/minimax/h3-max-turbo/image-to-video",
    pricingCheckedAt: CHECKED,
    durationControl: "request",
    estimateMicros: ({ durationSec, resolution }) => {
      const rate = resolution === "1080p" ? 80000 : resolution === "480p" ? 25000 : 40000;
      return perSecond(durationSec, rate);
    },
  },
  {
    id: "h3-max-image-to-video",
    family: "h3",
    provider: "fal",
    payloadShape: "h3",
    endpoint: "minimax/h3-max/image-to-video",
    kind: "generate_video",
    modelVersion: "h3-max",
    referenceMode: "first_frame",
    durationsSec: [5],
    aspectRatios: [],
    resolutions: ["480p", "768p", "1080p"],
    pricingVerified: true,
    billingUnit: "second",
    pricingNote: "Official page rate per second: 480p 0.05, 768p 0.08, 1080p 0.16. A 5 second 480p clip is 0.25. The earlier 0.03 per second figure does not match this page.",
    pricingSource: "https://fal.ai/models/minimax/h3-max/image-to-video",
    pricingCheckedAt: CHECKED,
    durationControl: "request",
    estimateMicros: ({ durationSec, resolution }) => {
      const rate = resolution === "1080p" ? 160000 : resolution === "480p" ? 50000 : 80000;
      return perSecond(durationSec, rate);
    },
  },
  {
    id: "h3-max-reference-to-video",
    family: "h3",
    provider: "fal",
    payloadShape: "h3ref",
    endpoint: "minimax/h3-max/reference-to-video",
    kind: "generate_video",
    modelVersion: "h3-max-reference",
    referenceMode: "reference_images",
    durationsSec: [5],
    aspectRatios: ["adaptive", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
    resolutions: ["480p", "768p", "1080p"],
    pricingVerified: true,
    billingUnit: "second",
    pricingNote: "Output is billed per second: 480p 0.05, 768p 0.08, 1080p 0.16. The first 4096 reference tokens are included. Extra tokens cost 0.02 per 1000. One 9:16 reference stays inside the included allowance.",
    pricingSource: "https://fal.ai/models/minimax/h3-max/reference-to-video",
    pricingCheckedAt: CHECKED,
    durationControl: "request",
    estimateMicros: ({ durationSec, resolution }) => {
      const rate = resolution === "1080p" ? 160000 : resolution === "480p" ? 50000 : 80000;
      return perSecond(durationSec, rate);
    },
  },
  {
    id: "hailuo-2.3-standard-image-to-video",
    family: "hailuo",
    provider: "fal",
    payloadShape: "hailuo",
    endpoint: "fal-ai/minimax/hailuo-2.3/standard/image-to-video",
    kind: "generate_video",
    modelVersion: "hailuo-2.3-standard",
    referenceMode: "first_frame",
    durationsSec: [6, 10],
    aspectRatios: [],
    resolutions: ["768p"],
    pricingVerified: true,
    billingUnit: "clip",
    pricingNote: "USD 0.28 per 6 second video and 0.56 per 10 second video. No aspect-ratio field is documented.",
    pricingSource: "https://fal.ai/models/fal-ai/minimax/hailuo-2.3/standard/image-to-video",
    pricingCheckedAt: CHECKED,
    durationControl: "request",
    estimateMicros: ({ durationSec }) => (durationSec === 10 ? BigInt(560000) : BigInt(280000)),
  },
  {
    id: "hailuo-2.3-pro-image-to-video",
    family: "hailuo",
    provider: "fal",
    payloadShape: "hailuo",
    endpoint: "fal-ai/minimax/hailuo-2.3/pro/image-to-video",
    kind: "generate_video",
    modelVersion: "hailuo-2.3-pro",
    referenceMode: "first_frame",
    durationsSec: [6],
    aspectRatios: [],
    resolutions: ["1080p"],
    pricingVerified: false,
    billingUnit: "clip",
    pricingNote: "The public model page lists prompt and image_url. Duration and price were not published on that page.",
    pricingSource: "https://fal.ai/models/fal-ai/minimax/hailuo-2.3/pro/image-to-video/api",
    pricingCheckedAt: CHECKED,
    durationControl: "request",
    estimateMicros: () => BigInt(560000),
  },
  {
    id: "kling-2.5-turbo-pro-image-to-video",
    family: "kling",
    provider: "fal",
    payloadShape: "kling",
    endpoint: "fal-ai/kling-video/v2.5-turbo/pro/image-to-video",
    kind: "generate_video",
    modelVersion: "kling-2.5-turbo-pro",
    referenceMode: "first_and_last_frame",
    durationsSec: [5, 10],
    aspectRatios: [],
    resolutions: [],
    pricingVerified: false,
    billingUnit: "second",
    pricingNote: "Duration is 5 or 10 seconds. The model page checked on 2026-12-15 did not publish a unit price, so this model stays inactive for paid use.",
    pricingSource: "https://fal.ai/models/fal-ai/kling-video/v2.5-turbo/pro/image-to-video",
    pricingCheckedAt: CHECKED,
    durationControl: "request",
    estimateMicros: ({ durationSec }) => perSecond(durationSec, 140000),
  },
];

export function modelCanActivate(capability: MediaCapability): boolean {
  return capability.pricingVerified && capability.family !== "mock";
}

export function mediaCapability(modelId: string): MediaCapability | null {
  const configured = process.env[`ANIMATION_MODEL_${modelId.replace(/[^a-zA-Z0-9]/g, "_").toUpperCase()}`]?.trim();
  const found = MEDIA_CAPABILITIES.find((row) => row.id === modelId);
  if (!found) return null;
  // A different endpoint would keep the original input schema. Ignore the override.
  if (configured && configured !== found.endpoint) return found;
  return found;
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

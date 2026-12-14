import { createHash } from "crypto";
import { prisma } from "@/lib/db";
import type {
  AnimationProvider,
  LookupResult,
  ProviderKind,
  SubmitRequest,
  SubmitResult,
} from "./types";

const ESTIMATES: Record<ProviderKind, bigint> = {
  compose_episode: BigInt(250000),
  compose_timeline: BigInt(250000),
  generate_still: BigInt(80000),
  generate_audio: BigInt(40000),
};

function providerJobIdFor(key: string) {
  return `mock_${createHash("sha256").update(key).digest("hex").slice(0, 24)}`;
}

/** Default provider. Never calls a paid network API. */
export const mockProvider: AnimationProvider = {
  id: "mock",
  paid: false,
  estimateMicros(kind) {
    return ESTIMATES[kind];
  },
  async submit(request: SubmitRequest): Promise<SubmitResult> {
    const existing = await prisma.animMockSubmission.findUnique({
      where: { idempotencyKey: request.idempotencyKey },
    });
    if (existing) {
      return { outcome: "accepted", providerJobId: existing.providerJobId };
    }
    const providerJobId = providerJobIdFor(request.idempotencyKey);
    await prisma.animMockSubmission.create({
      data: {
        idempotencyKey: request.idempotencyKey,
        providerJobId,
        status: "submitted",
        resultJson: JSON.stringify({ kind: request.kind, episodeId: request.episodeId }),
      },
    });
    if (request.simulateTimeout) {
      return { outcome: "ambiguous", providerJobId };
    }
    return { outcome: "accepted", providerJobId };
  },
  async lookup(idempotencyKey: string): Promise<LookupResult> {
    const existing = await prisma.animMockSubmission.findUnique({
      where: { idempotencyKey },
    });
    if (!existing) return { found: false };
    const status =
      existing.status === "succeeded" || existing.status === "failed" || existing.status === "running"
        ? existing.status
        : "submitted";
    return { found: true, providerJobId: existing.providerJobId, status };
  },
};

export async function markMockSucceeded(idempotencyKey: string) {
  await prisma.animMockSubmission.updateMany({
    where: { idempotencyKey },
    data: { status: "succeeded" },
  });
}

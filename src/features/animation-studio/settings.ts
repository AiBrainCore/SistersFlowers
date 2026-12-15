import { prisma } from "@/lib/db";
import { AnimationStudioError } from "./errors";

/** Read-first. Avoid a write on every admin page and private asset request. */
export async function getStudioSettings() {
  const existing = await prisma.animStudioSetting.findUnique({ where: { id: "default" } });
  if (existing) return existing;
  try {
    return await prisma.animStudioSetting.create({ data: { id: "default" } });
  } catch {
    return prisma.animStudioSetting.findUniqueOrThrow({ where: { id: "default" } });
  }
}

export async function isAnimationStudioEnabled(): Promise<boolean> {
  const settings = await getStudioSettings();
  return settings.enabled;
}

export async function requireAnimationStudioEnabled() {
  const settings = await getStudioSettings();
  if (!settings.enabled) {
    throw new AnimationStudioError("module_disabled");
  }
  return settings;
}

export async function setAnimationStudioEnabled(enabled: boolean, staffId: string) {
  await getStudioSettings();
  return prisma.animStudioSetting.update({
    where: { id: "default" },
    data: {
      enabled,
      updatedByStaffId: staffId,
      // Paid generation and publishing cannot be switched on from this path.
      paidGenerationEnabled: false,
      paidMediaEnabled: false,
      paidVoiceEnabled: false,
      paidLipSyncEnabled: false,
      publishingEnabled: false,
    },
  });
}

export async function updateBudgetLimits(
  input: {
    episodeLimitMicros: bigint;
    dayLimitMicros: bigint;
    monthLimitMicros: bigint;
  },
  staffId: string,
) {
  if (
    input.episodeLimitMicros <= BigInt(0) ||
    input.dayLimitMicros <= BigInt(0) ||
    input.monthLimitMicros <= BigInt(0)
  ) {
    throw new AnimationStudioError("invalid_limits");
  }
  if (input.episodeLimitMicros > input.dayLimitMicros) {
    throw new AnimationStudioError("invalid_limits");
  }
  if (input.dayLimitMicros > input.monthLimitMicros) {
    throw new AnimationStudioError("invalid_limits");
  }
  await getStudioSettings();
  return prisma.animStudioSetting.update({
    where: { id: "default" },
    data: {
      episodeLimitMicros: input.episodeLimitMicros,
      dayLimitMicros: input.dayLimitMicros,
      monthLimitMicros: input.monthLimitMicros,
      updatedByStaffId: staffId,
    },
  });
}

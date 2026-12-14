import { prisma } from "@/lib/db";
import { AnimationStudioError } from "./errors";

export async function getStudioSettings() {
  return prisma.animStudioSetting.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default" },
  });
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

import { prisma } from "@/lib/db";
import { b2bEmailSendingEnabled, b2bMailAdapter } from "@/lib/b2b/config";

export async function ensureB2bSendControl() {
  return prisma.b2bSendControl.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      emergencyStop: true,
      emergencyStopReason: "Default stop until owner enables B2B sending",
      emergencyStoppedAt: new Date(),
    },
    update: {},
  });
}

export async function getB2bSendControl() {
  return ensureB2bSendControl();
}

export async function setB2bEmergencyStop(input: {
  stop: boolean;
  reason?: string;
  staffId?: string | null;
}) {
  await ensureB2bSendControl();
  return prisma.b2bSendControl.update({
    where: { id: "default" },
    data: {
      emergencyStop: input.stop,
      emergencyStopReason: input.reason?.trim() || (input.stop ? "Stopped by owner" : ""),
      emergencyStoppedAt: input.stop ? new Date() : null,
      emergencyStoppedByStaffId: input.staffId || null,
    },
  });
}

export type B2bTransportGate =
  | { ok: true; adapter: "mock" | "smtp" }
  | {
      ok: false;
      reason:
        | "emergency_stop"
        | "b2b_email_disabled"
        | "smtp_not_allowed";
      adapter: "mock" | "smtp";
    };

/**
 * Real SMTP requires: emergency stop OFF + B2B_EMAIL_ENABLED + adapter smtp.
 * Mock is allowed for local/tests unless emergency stop is on (admin mock TESTED
 * can still use forceMock in unit tests).
 */
export async function evaluateB2bTransportGate(opts?: {
  forceMock?: boolean;
}): Promise<B2bTransportGate> {
  const control = await getB2bSendControl();
  const adapter = opts?.forceMock ? "mock" : b2bMailAdapter();

  if (control.emergencyStop && !opts?.forceMock) {
    return { ok: false, reason: "emergency_stop", adapter };
  }

  if (adapter === "mock" || opts?.forceMock) {
    return { ok: true, adapter: "mock" };
  }

  if (!b2bEmailSendingEnabled()) {
    return { ok: false, reason: "b2b_email_disabled", adapter: "smtp" };
  }

  return { ok: true, adapter: "smtp" };
}

import { prisma } from "@/lib/db";
import { AnimationStudioError } from "./errors";
import { getStudioSettings } from "./settings";

export type PublishTarget = "facebook" | "instagram" | "tiktok" | "youtube";

/**
 * Publishing adapters stay disabled until credentials exist
 * and the owner approves both the adapter and the specific render.
 * A request is recorded, then refused. Nothing is posted.
 */
export async function requestPublish(input: {
  episodeId: string;
  target: PublishTarget;
  staffId: string;
}) {
  await getStudioSettings();
  await prisma.animApproval.create({
    data: {
      kind: "publish",
      targetType: "episode",
      targetId: input.episodeId,
      status: "rejected",
      requestedByStaffId: input.staffId,
      note: `${input.target}:publishing_disabled`,
      decidedAt: new Date(),
    },
  });
  throw new AnimationStudioError("publishing_disabled");
}

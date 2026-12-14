import type { StaffRole } from "@/lib/staff-roles";

/** Animation Studio is isolated from shop operations. Managers and owners may work in it. */
export function canUseAnimationStudio(role: StaffRole): boolean {
  return role === "owner" || role === "manager";
}

/** Budget ceilings, module flag, paid approval, asset approval, and publishing decisions. */
export function canConfigureAnimationStudio(role: StaffRole): boolean {
  return role === "owner";
}

export function canApproveAnimationStudio(role: StaffRole): boolean {
  return role === "owner";
}

export function assertAnimationRole(
  role: StaffRole,
  need: "use" | "configure" | "approve",
): void {
  const ok =
    need === "use"
      ? canUseAnimationStudio(role)
      : need === "configure"
        ? canConfigureAnimationStudio(role)
        : canApproveAnimationStudio(role);
  if (!ok) {
    const error = new Error("forbidden");
    error.name = "AnimationForbiddenError";
    throw error;
  }
}

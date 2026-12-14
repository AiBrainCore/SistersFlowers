import { InvalidTransitionError } from "./errors";

export const JOB_STATUSES = [
  "draft",
  "awaiting_approval",
  "queued",
  "reserved",
  "submitting",
  "submitted",
  "running",
  "downloading",
  "composing",
  "succeeded",
  "failed",
  "cancelled",
  "ambiguous",
  "rejected",
] as const;

export type JobStatus = (typeof JOB_STATUSES)[number];

const TRANSITIONS: Record<JobStatus, readonly JobStatus[]> = {
  draft: ["awaiting_approval", "queued", "cancelled"],
  awaiting_approval: ["queued", "rejected", "cancelled"],
  queued: ["reserved", "cancelled", "failed"],
  reserved: ["submitting", "cancelled", "failed"],
  submitting: ["submitted", "ambiguous", "failed"],
  submitted: ["running", "downloading", "ambiguous", "failed"],
  running: ["downloading", "composing", "succeeded", "failed", "ambiguous"],
  downloading: ["composing", "succeeded", "failed", "ambiguous"],
  composing: ["succeeded", "failed"],
  ambiguous: ["submitted", "running", "downloading", "failed", "cancelled"],
  succeeded: [],
  failed: [],
  cancelled: [],
  rejected: [],
};

export function isJobStatus(value: string): value is JobStatus {
  return (JOB_STATUSES as readonly string[]).includes(value);
}

export function canTransition(from: JobStatus, to: JobStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertTransition(from: JobStatus, to: JobStatus): void {
  if (!canTransition(from, to)) throw new InvalidTransitionError(from, to);
}

/** Ambiguous submissions must be reconciled. A new provider submit is never a valid recovery. */
export function assertReconciliationTransition(from: JobStatus, to: JobStatus): void {
  if (from !== "ambiguous") throw new InvalidTransitionError(from, to);
  if (to === "submitting" || to === "queued" || to === "reserved") {
    throw new InvalidTransitionError(from, to);
  }
  assertTransition(from, to);
}

export function isTerminal(status: JobStatus): boolean {
  return TRANSITIONS[status].length === 0;
}

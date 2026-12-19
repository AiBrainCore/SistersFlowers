export class AnimationStudioError extends Error {
  readonly code: string;

  constructor(code: string, message = code) {
    super(message);
    this.name = "AnimationStudioError";
    this.code = code;
  }
}

export class BudgetExceededError extends AnimationStudioError {
  constructor(scope: string) {
    super("budget_exceeded", `Budget exceeded for ${scope}`);
    this.name = "BudgetExceededError";
  }
}

export class IdempotencyConflictError extends AnimationStudioError {
  constructor() {
    super("idempotency_conflict", "Idempotency key was reused with a different request");
    this.name = "IdempotencyConflictError";
  }
}

export class LeaseLostError extends AnimationStudioError {
  constructor() {
    super("lease_lost", "Job lease is no longer held");
    this.name = "LeaseLostError";
  }
}

export class InvalidTransitionError extends AnimationStudioError {
  constructor(from: string, to: string) {
    super("invalid_transition", `Cannot move job from ${from} to ${to}`);
    this.name = "InvalidTransitionError";
  }
}

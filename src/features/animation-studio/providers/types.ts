export type ProviderKind = "compose_episode" | "compose_timeline" | "generate_still" | "generate_audio";

export type SubmitRequest = {
  idempotencyKey: string;
  kind: ProviderKind;
  episodeId: string;
  /** When true, the mock records the submission and then reports an ambiguous timeout. */
  simulateTimeout?: boolean;
};

export type SubmitResult =
  | { outcome: "accepted"; providerJobId: string }
  | { outcome: "ambiguous"; providerJobId?: string };

export type LookupResult =
  | { found: true; providerJobId: string; status: "submitted" | "running" | "succeeded" | "failed" }
  | { found: false }
  | { found: "unknown" };

export interface AnimationProvider {
  id: string;
  paid: boolean;
  estimateMicros(kind: ProviderKind): bigint;
  submit(request: SubmitRequest): Promise<SubmitResult>;
  lookup(idempotencyKey: string): Promise<LookupResult>;
}

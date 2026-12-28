import assert from "node:assert/strict";
import test from "node:test";
import { chatJsonParams, DEFAULT_OPENAI_MODEL, searchReasoningParams } from "../openai-model";
import { EXHAUSTED_PREFIX, failedAttempts, formatAttemptError, retryReady } from "./retry";

const minute = 60 * 1000;
const start = new Date("2026-12-28T00:00:00Z");

function failed(attempt: number) {
  return { aiStatus: "error", aiError: formatAttemptError(attempt, "boom"), aiProcessedAt: start };
}

test("catalog retries back off and stop after three attempts", () => {
  assert.equal(retryReady(failed(1), start.getTime() + 10 * minute), false);
  assert.equal(retryReady(failed(1), start.getTime() + 15 * minute), true);
  assert.equal(retryReady(failed(2), start.getTime() + 30 * minute), false);
  assert.equal(retryReady(failed(2), start.getTime() + 60 * minute), true);
  assert.equal(retryReady(failed(3), start.getTime() + 24 * 60 * minute), false);
  assert.ok(formatAttemptError(3, "boom").startsWith(EXHAUSTED_PREFIX));
});

test("pending and reset products are processed right away", () => {
  assert.equal(retryReady({ aiStatus: "pending", aiError: null, aiProcessedAt: start }, start.getTime()), true);
  assert.equal(retryReady({ aiStatus: "error", aiError: null, aiProcessedAt: null }), true);
  assert.equal(failedAttempts("older error text"), 0);
});

test("default model requests use supported parameters", () => {
  assert.equal(DEFAULT_OPENAI_MODEL, "gpt-6-luna");
  const params = chatJsonParams(DEFAULT_OPENAI_MODEL, 800);
  assert.equal(params.reasoning_effort, "none");
  assert.equal(params.max_completion_tokens, 800);
  assert.equal("max_tokens" in params, false);
  assert.deepEqual(searchReasoningParams(DEFAULT_OPENAI_MODEL), { reasoning: { effort: "low" } });
});

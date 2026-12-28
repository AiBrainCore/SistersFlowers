import { chatJsonParams } from "@/lib/openai-model";
import { CatalogAiHalt, classifyApiError, pauseQueue, reserveRequest, settleRequest } from "./budget";
import { CatalogAiValidationError } from "./schema";

export class CatalogAiApiError extends Error {}

export function openaiKey() {
  return process.env.OPENAI_API_KEY?.trim() || "";
}

function redact(message: string) {
  return message.replace(/sk-[A-Za-z0-9_*-]+/g, "sk-***");
}

let dryRun = false;

/** Lets the one-off live check call the model without touching the database. */
export function enableDryRun() {
  dryRun = true;
}

export async function requestJson(opts: {
  model: string;
  name: string;
  schema: Record<string, unknown>;
  messages: unknown[];
  maxTokens: number;
}): Promise<unknown> {
  const reservation = dryRun ? null : await reserveRequest(opts.maxTokens);
  let response: Response;
  try {
    response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${openaiKey()}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: opts.model,
        ...chatJsonParams(opts.model, opts.maxTokens),
        response_format: {
          type: "json_schema",
          json_schema: { name: opts.name, strict: true, schema: opts.schema },
        },
        messages: opts.messages,
      }),
      signal: AbortSignal.timeout(90_000),
    });
  } catch (error) {
    // The provider may still bill a timed-out call, so the reservation stays.
    throw new CatalogAiApiError(error instanceof Error ? error.message : "OpenAI request failed");
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    if (reservation) await settleRequest(reservation, null);
    const code = String(body?.error?.code || body?.error?.type || "");
    const message = redact(String(body?.error?.message || `OpenAI HTTP ${response.status}`));
    const halt = classifyApiError(response.status, code, message);
    if (halt) {
      if (reservation) await pauseQueue(halt, message);
      throw new CatalogAiHalt(halt, message);
    }
    throw new CatalogAiApiError(message);
  }
  const usage = body?.usage;
  if (usage && reservation) {
    await settleRequest(reservation, {
      inputTokens: Number(usage.prompt_tokens) || 0,
      outputTokens: Number(usage.completion_tokens) || 0,
    });
  }
  const choice = body?.choices?.[0];
  if (choice?.message?.refusal) throw new CatalogAiValidationError("AI refused the request");
  if (choice?.finish_reason === "length") throw new CatalogAiValidationError("AI response was cut off");
  const content = choice?.message?.content;
  if (!content) throw new CatalogAiValidationError("AI returned an empty response");
  try {
    return JSON.parse(content);
  } catch {
    throw new CatalogAiValidationError("AI returned invalid JSON");
  }
}

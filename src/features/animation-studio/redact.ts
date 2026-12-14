const SECRET_KEY = /(secret|token|password|authorization|api[_-]?key|signature|credential)/i;

/** Strip secret-looking values before logs or stored error text. */
export function redactForLog(value: unknown): unknown {
  if (typeof value === "string") {
    return value
      .replace(/(bearer\s+)[a-z0-9._\-]+/gi, "$1[redacted]")
      .replace(/(api[_-]?key|secret|token|password)=([^&\s]+)/gi, "$1=[redacted]");
  }
  if (Array.isArray(value)) return value.map((item) => redactForLog(item));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      out[key] = SECRET_KEY.test(key) ? "[redacted]" : redactForLog(item);
    }
    return out;
  }
  return value;
}

export function safeErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : "unknown_error";
  return String(redactForLog(raw)).slice(0, 240);
}

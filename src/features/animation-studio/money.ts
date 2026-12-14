/** Format integer USD micro-units without floating-point arithmetic. */
export function formatUsdMicros(micros: bigint): string {
  const negative = micros < BigInt(0);
  const abs = negative ? -micros : micros;
  const million = BigInt(1000000);
  const dollars = abs / million;
  const frac = abs % million;
  const cents = frac / BigInt(10000);
  const text = `${dollars.toString()}.${cents.toString().padStart(2, "0")}`;
  return negative ? `-${text}` : text;
}

export function parseUsdToMicros(input: string): bigint {
  const trimmed = input.trim();
  if (!/^\d+(\.\d{1,6})?$/.test(trimmed)) {
    throw new Error("invalid_usd");
  }
  const [whole, fraction = ""] = trimmed.split(".");
  const frac = (fraction + "000000").slice(0, 6);
  return BigInt(whole) * BigInt(1000000) + BigInt(frac);
}

export function budgetKeys(now = new Date()): { dayKey: string; monthKey: string } {
  const dayKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return { dayKey, monthKey: dayKey.slice(0, 7) };
}

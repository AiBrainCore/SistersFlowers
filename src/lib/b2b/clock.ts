/** Injectable clock for B2B scheduling / queue tests. Production uses real time. */

let nowFn: () => Date = () => new Date();

export function b2bNow() {
  return nowFn();
}

export function setB2bNow(fn: () => Date) {
  nowFn = fn;
}

export function resetB2bNow() {
  nowFn = () => new Date();
}

/** Advance a mutable Date instance (test helper). */
export function advanceB2bNow(ms: number, base?: Date) {
  const current = base ? new Date(base.getTime()) : b2bNow();
  const next = new Date(current.getTime() + ms);
  setB2bNow(() => new Date(next.getTime()));
  return next;
}

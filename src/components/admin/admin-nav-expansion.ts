/** Per-tab UI preference only. Never store links, labels, or authorization data. */
export const NAV_EXPANSION_KEY = "sf-admin-nav-expansion-v1";

type NavStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function navExpansionScope(staffId: string, role: string, cityScope: string) {
  return JSON.stringify([staffId, role, cityScope]);
}

export function readNavExpansion(
  storage: NavStorage,
  scope: string,
  allowedGroups: readonly string[],
): Record<string, boolean> {
  try {
    const raw = storage.getItem(NAV_EXPANSION_KEY);
    if (!raw) return {};
    if (raw.length > 2048) {
      storage.removeItem(NAV_EXPANSION_KEY);
      return {};
    }
    const saved: unknown = JSON.parse(raw);
    if (!saved || typeof saved !== "object" || !("scope" in saved) || saved.scope !== scope
      || !("values" in saved) || !saved.values || typeof saved.values !== "object") {
      storage.removeItem(NAV_EXPANSION_KEY);
      return {};
    }
    const values = saved.values as Record<string, unknown>;
    const valid: Record<string, boolean> = {};
    for (const key of allowedGroups) {
      if (typeof values[key] === "boolean") valid[key] = values[key];
    }
    if (Object.keys(values).length !== Object.keys(valid).length) {
      writeNavExpansion(storage, scope, allowedGroups, valid);
    }
    return valid;
  } catch {
    // Private mode / disabled storage / malformed data must not break navigation.
    try { storage.removeItem(NAV_EXPANSION_KEY); } catch { /* storage unavailable */ }
    return {};
  }
}

export function writeNavExpansion(
  storage: NavStorage,
  scope: string,
  allowedGroups: readonly string[],
  values: Record<string, boolean>,
) {
  const safe: Record<string, boolean> = {};
  for (const key of allowedGroups) {
    if (typeof values[key] === "boolean") safe[key] = values[key];
  }
  try {
    storage.setItem(NAV_EXPANSION_KEY, JSON.stringify({ scope, values: safe }));
  } catch {
    // Expansion still works in memory when sessionStorage is unavailable.
  }
}

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { visibleNavGroups } from "./admin-nav-groups";
import {
  NAV_EXPANSION_KEY,
  navExpansionScope,
  readNavExpansion,
  writeNavExpansion,
} from "./admin-nav-expansion";

function tab() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
  };
}

function expandable(role: "owner" | "florist" | "accountant") {
  return visibleNavGroups(role).filter((group) => group.items.length > 0).map((group) => group.key);
}

describe("admin nav per-tab expansion", () => {
  it("restores manual choices after a remount regardless of route or viewport", () => {
    const storage = tab();
    const scope = navExpansionScope("owner-1", "owner", "both");
    const allowed = expandable("owner");
    writeNavExpansion(storage, scope, allowed, { products: true, marketing: true, orders: false });
    // Each AdminShell route creates a new AdminNav, but the same tab still has the preference.
    assert.deepEqual(readNavExpansion(storage, scope, allowed), {
      orders: false, products: true, marketing: true,
    });
    assert.deepEqual(readNavExpansion(storage, scope, allowed), {
      orders: false, products: true, marketing: true,
    });
    assert.notEqual(storage.getItem(NAV_EXPANSION_KEY), null);
    assert.equal(tab().getItem(NAV_EXPANSION_KEY), null, "another tab starts fresh");
  });

  it("discards old scope on staff, role, or city changes; never restores inaccessible groups", () => {
    for (const changed of [
      navExpansionScope("owner-2", "owner", "both"),
      navExpansionScope("owner-1", "florist", "both"),
      navExpansionScope("owner-1", "owner", "dalat"),
    ]) {
      const storage = tab();
      writeNavExpansion(storage, navExpansionScope("owner-1", "owner", "both"), expandable("owner"), {
        marketing: true,
      });
      assert.deepEqual(readNavExpansion(storage, changed, expandable("florist")), {});
      assert.equal(storage.getItem(NAV_EXPANSION_KEY), null);
    }
    const storage = tab();
    const scope = navExpansionScope("florist-1", "florist", "dalat");
    writeNavExpansion(storage, scope, expandable("florist"), { marketing: true, orders: true });
    assert.deepEqual(readNavExpansion(storage, scope, expandable("florist")), {});
    assert.ok(!storage.getItem(NAV_EXPANSION_KEY)?.includes("marketing"));
  });

  it("rejects malformed, oversized, and non-boolean stored preferences", () => {
    const storage = tab();
    const scope = navExpansionScope("owner-1", "owner", "both");
    storage.setItem(NAV_EXPANSION_KEY, "{not json");
    assert.deepEqual(readNavExpansion(storage, scope, ["products"]), {});
    storage.setItem(NAV_EXPANSION_KEY, "x".repeat(2049));
    assert.deepEqual(readNavExpansion(storage, scope, ["products"]), {});
    storage.setItem(NAV_EXPANSION_KEY, JSON.stringify({
      scope, values: { products: "true", marketing: true, staff: true },
    }));
    assert.deepEqual(readNavExpansion(storage, scope, ["products", "marketing"]), { marketing: true });
    assert.deepEqual(JSON.parse(storage.getItem(NAV_EXPANSION_KEY)!).values, { marketing: true });
  });

  it("keeps navigation usable when storage is disabled", () => {
    const unavailable = {
      getItem: () => { throw Error("blocked"); },
      setItem: () => { throw Error("blocked"); },
      removeItem: () => { throw Error("blocked"); },
    };
    assert.deepEqual(readNavExpansion(unavailable, "scope", ["products"]), {});
    assert.doesNotThrow(() => writeNavExpansion(unavailable, "scope", ["products"], { products: true }));
  });
});

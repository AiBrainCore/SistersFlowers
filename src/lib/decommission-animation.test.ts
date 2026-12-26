import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

const root = process.cwd();

function read(rel: string) {
  return readFileSync(join(root, rel), "utf8");
}

describe("Animation Studio decommission", () => {
  it("removes studio runtime while keeping Ivory assistant and archive schema", () => {
    assert.equal(existsSync(join(root, "src/features/animation-studio")), false);
    assert.equal(existsSync(join(root, "src/app/admin/animation")), false);
    assert.equal(existsSync(join(root, "src/app/[locale]/series")), false);
    assert.equal(existsSync(join(root, "src/app/video-sitemap.xml/route.ts")), false);

    assert.equal(existsSync(join(root, "src/features/ivory/converse.ts")), true);
    assert.equal(existsSync(join(root, "src/app/admin/ivory/page.tsx")), true);
    assert.equal(existsSync(join(root, "src/components/ivory")), true);

    const schema = read("prisma/schema.prisma");
    assert.match(schema, /model AnimSeries /);
    assert.match(schema, /model IvoryConversation /);

    const nav = read("src/components/admin/admin-nav.tsx");
    assert.match(nav, /\/admin\/ivory/);
    assert.doesNotMatch(nav, /\/admin\/animation/);

    const sitemap = read("src/app/sitemap.ts");
    assert.doesNotMatch(sitemap, /\/series/);
    assert.match(sitemap, /\/journal/);

    const robots = read("src/app/robots.txt/route.ts");
    assert.match(robots, /sitemap\.xml/);
    assert.doesNotMatch(robots, /video-sitemap/);
  });
});

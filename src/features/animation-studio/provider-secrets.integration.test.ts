import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

const testUrl = process.env.ANIMATION_STUDIO_TEST_DATABASE_URL;
if (testUrl) {
  process.env.DATABASE_URL = testUrl;
  process.env.DIRECT_URL = testUrl;
}

describe("provider secret storage", { skip: !testUrl }, () => {
  const previous = process.env.ANIMATION_SECRETS_KEY;

  before(async () => {
    process.env.DATABASE_URL = testUrl;
    process.env.DIRECT_URL = testUrl;
    const { prisma } = await import("@/lib/db");
    await prisma.animProviderSecret.deleteMany({});
    await prisma.animStudioSetting.upsert({
      where: { id: "default" },
      update: { enabled: true, paidGenerationEnabled: false, paidMediaEnabled: false },
      create: { id: "default", enabled: true },
    });
  });

  after(async () => {
    const secrets = await import("./provider-secrets");
    await secrets.removeFalProviderKey();
    if (previous === undefined) delete process.env.ANIMATION_SECRETS_KEY;
    else process.env.ANIMATION_SECRETS_KEY = previous;
    const { prisma } = await import("@/lib/db");
    await prisma.$disconnect();
  });

  it("refuses to store a key when the server encryption key is missing", async () => {
    delete process.env.ANIMATION_SECRETS_KEY;
    const secrets = await import("./provider-secrets");
    await assert.rejects(
      () => secrets.saveFalProviderKey("fal-test-key-value-123456", "owner"),
      (error: unknown) => error instanceof Error && "code" in error && (error as { code?: string }).code === "secrets_key_missing",
    );
    const { prisma } = await import("@/lib/db");
    assert.equal(await prisma.animProviderSecret.count(), 0);
  });

  it("stores ciphertext, replaces it, and removes it without enabling paid generation", async () => {
    process.env.ANIMATION_SECRETS_KEY = "local-test-secrets-key-32chars!!";
    const secrets = await import("./provider-secrets");
    const { prisma } = await import("@/lib/db");
    const plain = "fal-test-key-value-123456";
    await secrets.saveFalProviderKey(plain, "owner");
    const stored = await prisma.animProviderSecret.findUniqueOrThrow({ where: { provider: "fal" } });
    assert.equal(stored.ciphertext.includes(plain), false);
    assert.equal(JSON.stringify(stored).includes(plain), false);
    assert.equal(await secrets.readFalCredential(), plain);
    const status = await secrets.falSecretStatus();
    assert.equal(status.stored, true);
    assert.equal(JSON.stringify(status).includes(plain), false);

    const replacement = "fal-test-key-value-654321";
    const replaced = await secrets.saveFalProviderKey(replacement, "owner");
    assert.equal(replaced.replaced, true);
    assert.equal(await secrets.readFalCredential(), replacement);
    const afterReplace = await prisma.animProviderSecret.findUniqueOrThrow({ where: { provider: "fal" } });
    assert.notEqual(afterReplace.ciphertext, stored.ciphertext);
    assert.equal(afterReplace.ciphertext.includes(replacement), false);

    const settings = await prisma.animStudioSetting.findUniqueOrThrow({ where: { id: "default" } });
    assert.equal(settings.paidGenerationEnabled, false);
    assert.equal(settings.paidMediaEnabled, false);
    assert.equal(settings.publishingEnabled, false);

    const previousFal = process.env.FAL_KEY;
    process.env.FAL_KEY = "fal-env-fallback-key-0001";
    await secrets.removeFalProviderKey("owner");
    const removed = await prisma.animProviderSecret.findUniqueOrThrow({ where: { provider: "fal" } });
    assert.equal(removed.revoked, true);
    assert.equal(removed.ciphertext, "");
    assert.equal(await secrets.readFalCredential(), "");
    const removedStatus = await secrets.falSecretStatus();
    assert.equal(removedStatus.stored, false);
    assert.equal(removedStatus.source, "missing");
    const afterRemove = await prisma.animStudioSetting.findUniqueOrThrow({ where: { id: "default" } });
    assert.equal(afterRemove.paidGenerationEnabled, false);
    assert.equal(afterRemove.publishingEnabled, false);
    if (previousFal === undefined) delete process.env.FAL_KEY;
    else process.env.FAL_KEY = previousFal;
  });
});

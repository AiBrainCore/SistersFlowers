import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decryptProviderSecret, encryptProviderSecret, secretsEncryptionReady } from "./provider-secrets";

describe("provider secret encryption", () => {
  it("encrypts a key and does not keep the plaintext in the stored fields", () => {
    const previous = process.env.ANIMATION_SECRETS_KEY;
    process.env.ANIMATION_SECRETS_KEY = "local-test-secrets-key-32chars!!";
    try {
      assert.equal(secretsEncryptionReady(), true);
      const plain = "fal-test-key-value-123456";
      const encrypted = encryptProviderSecret(plain);
      assert.equal(encrypted.ciphertext.includes(plain), false);
      assert.equal(JSON.stringify(encrypted).includes(plain), false);
      assert.equal(decryptProviderSecret(encrypted), plain);
      const again = encryptProviderSecret(plain);
      assert.notEqual(again.ciphertext, encrypted.ciphertext);
    } finally {
      if (previous === undefined) delete process.env.ANIMATION_SECRETS_KEY;
      else process.env.ANIMATION_SECRETS_KEY = previous;
    }
  });

  it("refuses encryption when the server key is missing", () => {
    const previous = process.env.ANIMATION_SECRETS_KEY;
    delete process.env.ANIMATION_SECRETS_KEY;
    try {
      assert.equal(secretsEncryptionReady(), false);
      assert.throws(() => encryptProviderSecret("fal-test-key-value-123456"));
    } finally {
      if (previous === undefined) delete process.env.ANIMATION_SECRETS_KEY;
      else process.env.ANIMATION_SECRETS_KEY = previous;
    }
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { putPrivateBytesToFalCdn } from "./fal-storage";

describe("putPrivateBytesToFalCdn", () => {
  it("initiates upload then PUTs bytes and returns https file_url", async () => {
    const calls: Array<{ url: string; method?: string }> = [];
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, method: init?.method });
      if (url.includes("/storage/upload/initiate")) {
        return new Response(
          JSON.stringify({
            upload_url: "https://v3-uploads.fal.media/files/test/upload",
            file_url: "https://v3.fal.media/files/test/reference.png",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.startsWith("https://v3-uploads.fal.media/")) {
        assert.equal(init?.method, "PUT");
        return new Response(null, { status: 200 });
      }
      return new Response("no", { status: 404 });
    }) as typeof fetch;

    const result = await putPrivateBytesToFalCdn({
      bytes: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
      mimeType: "image/png",
      fileName: "ivory.png",
      apiKey: "test-key",
      fetchImpl,
    });
    assert.equal(result.url, "https://v3.fal.media/files/test/reference.png");
    assert.equal(calls[0]?.method, "POST");
    assert.equal(calls[1]?.method, "PUT");
  });
});

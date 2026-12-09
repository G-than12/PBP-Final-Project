import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  PayloadTooLargeError,
  SsrfBlockedError,
  assertSafePublicUrl,
  readResponseBytesWithLimit,
  safeServerFetch,
} from "../../server/ssrfGuard";
import { GET as thumbnailGet } from "../../../app/api/thumbnail+api";

describe("ssrfGuard & thumbnail API security", () => {
  it("blocks DNS resolutions pointing to loopback, link-local metadata, or private IPv6", async () => {
    await assert.rejects(
      () =>
        assertSafePublicUrl("https://rebind.example.com/pic.png", {
          lookupFn: async () => [{ address: "127.0.0.1", family: 4 }],
        }),
      SsrfBlockedError
    );

    await assert.rejects(
      () =>
        assertSafePublicUrl("https://meta.example.com/key", {
          lookupFn: async () => [{ address: "169.254.169.254", family: 4 }],
        }),
      SsrfBlockedError
    );

    await assert.rejects(
      () =>
        assertSafePublicUrl("https://v6.example.com/key", {
          lookupFn: async () => [{ address: "fd12:3456:789a::1", family: 6 }],
        }),
      SsrfBlockedError
    );

    const okUrl = await assertSafePublicUrl("https://cdn.example.com/pic.png", {
      lookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    });
    assert.equal(okUrl, "https://cdn.example.com/pic.png");
  });

  it("rejects credentials and non-standard ports in URLs", async () => {
    await assert.rejects(
      () =>
        assertSafePublicUrl("https://user:pass@cdn.example.com/pic.png", {
          lookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
        }),
      SsrfBlockedError
    );

    await assert.rejects(
      () =>
        assertSafePublicUrl("https://cdn.example.com:8443/pic.png", {
          lookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
        }),
      SsrfBlockedError
    );
  });

  it("blocks redirect hops to internal hosts BEFORE executing the second request", async () => {
    const calledUrls: string[] = [];

    await assert.rejects(
      () =>
        safeServerFetch("https://public.example.com/start", {
          lookupFn: async (host) =>
            host === "public.example.com"
              ? [{ address: "93.184.216.34", family: 4 }]
              : [{ address: "127.0.0.1", family: 4 }],
          fetchFn: async (input) => {
            calledUrls.push(input);
            return new Response(null, {
              status: 302,
              headers: { location: "http://127.0.0.1/admin" },
            });
          },
        }),
      SsrfBlockedError
    );

    assert.deepEqual(calledUrls, ["https://public.example.com/start"]);
  });

  it("aborts chunked streams exceeding maxBytes even without Content-Length", async () => {
    const chunk = new Uint8Array(600);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(chunk);
        controller.enqueue(chunk);
        controller.close();
      },
    });
    const res = new Response(stream, { status: 200 });

    await assert.rejects(
      () => readResponseBytesWithLimit(res, 1000),
      PayloadTooLargeError
    );
  });

  it("blocks SVG XSS and private hosts in /api/thumbnail GET handler", async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response("<svg onload=alert(1)></svg>", {
        status: 200,
        headers: { "content-type": "image/svg+xml" },
      })) as typeof fetch;

    try {
      const blockedRes = await thumbnailGet(
        new Request("http://localhost/api/thumbnail?url=http://127.0.0.1/secret.png")
      );
      assert.equal(blockedRes.status, 403);

      const svgRes = await thumbnailGet(
        new Request("http://localhost/api/thumbnail?url=https://93.184.216.34/xss.svg")
      );
      assert.equal(svgRes.status, 415);

      globalThis.fetch = (async () =>
        new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), {
          status: 200,
          headers: { "content-type": "image/png" },
        })) as typeof fetch;

      const okRes = await thumbnailGet(
        new Request("http://localhost/api/thumbnail?url=https://93.184.216.34/pic.png")
      );
      assert.equal(okRes.status, 200);
      assert.equal(okRes.headers.get("content-type"), "image/png");
      assert.equal(okRes.headers.get("x-content-type-options"), "nosniff");
      assert.match(okRes.headers.get("content-security-policy") || "", /sandbox/);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});

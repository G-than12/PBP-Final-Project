import {
  extractDirectMetadata,
  isFetchableUrl,
  normalizeUrl,
} from "../../src/utils/metadataParser";
import {
  InvalidUrlError,
  SsrfBlockedError,
  assertSafePublicUrl,
  safeServerFetch,
} from "../../src/server/ssrfGuard";

export async function GET(request: Request): Promise<Response> {
  try {
    const reqUrl = new URL(request.url);
    const targetRaw = reqUrl.searchParams.get("url") || "";

    if (!targetRaw || !isFetchableUrl(targetRaw)) {
      return Response.json(
        { error: "URL tidak valid" },
        { status: 400 }
      );
    }

    const normalized = normalizeUrl(targetRaw);
    await assertSafePublicUrl(normalized);

    const result = await extractDirectMetadata(normalized, {
      serverFetch: (url, opts) =>
        safeServerFetch(url, {
          headers: opts?.headers,
          signal: opts?.signal,
        }),
    });
    return Response.json(result, {
      status: 200,
      headers: {
        "Cache-Control": "public, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    if (err instanceof SsrfBlockedError) {
      return Response.json({ error: "Host tidak diizinkan" }, { status: 403 });
    }
    if (err instanceof InvalidUrlError) {
      return Response.json({ error: "URL tidak valid" }, { status: 400 });
    }
    return Response.json(
      { error: "Gagal mengambil metadata tautan" },
      { status: 500 }
    );
  }
}

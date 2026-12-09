import { isFetchableUrl, normalizeUrl } from "../../src/utils/metadataParser";
import {
  InvalidUrlError,
  PayloadTooLargeError,
  SsrfBlockedError,
  readResponseBytesWithLimit,
  safeServerFetch,
} from "../../src/server/ssrfGuard";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_RASTER_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

function looksLikeMarkupOrSvg(bytes: Uint8Array): boolean {
  const sampleLen = Math.min(bytes.byteLength, 256);
  let head = "";
  for (let i = 0; i < sampleLen; i += 1) {
    head += String.fromCharCode(bytes[i]);
  }
  const normalized = head.trimStart().toLowerCase();
  return (
    normalized.startsWith("<svg") ||
    normalized.startsWith("<?xml") ||
    normalized.startsWith("<!doctype html") ||
    normalized.startsWith("<html") ||
    normalized.startsWith("<script")
  );
}

export async function GET(request: Request): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);

  try {
    const reqUrl = new URL(request.url);
    const targetRaw = reqUrl.searchParams.get("url") || "";
    if (!targetRaw || !isFetchableUrl(targetRaw)) {
      return Response.json({ error: "URL gambar tidak valid" }, { status: 400 });
    }

    const normalized = normalizeUrl(targetRaw);
    const { response: upstream } = await safeServerFetch(normalized, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
        Accept: "image/avif,image/webp,image/apng,image/jpeg,image/png,image/gif,*/*;q=0.8",
      },
    });

    if (!upstream.ok) {
      return Response.json({ error: "Gagal mengambil gambar" }, { status: 502 });
    }

    const contentType =
      upstream.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() || "";
    if (!ALLOWED_RASTER_IMAGE_MIMES.has(contentType)) {
      try {
        await upstream.body?.cancel?.();
      } catch {
        // ignore cancel error
      }
      return Response.json({ error: "Tipe gambar tidak didukung" }, { status: 415 });
    }

    const bytes = await readResponseBytesWithLimit(upstream, MAX_IMAGE_BYTES);
    if (bytes.byteLength === 0 || looksLikeMarkupOrSvg(bytes)) {
      return Response.json(
        { error: bytes.byteLength === 0 ? "Ukuran gambar tidak valid" : "Konten gambar tidak valid" },
        { status: bytes.byteLength === 0 ? 413 : 415 }
      );
    }

    const bodyBytes = new Uint8Array(bytes.byteLength);
    bodyBytes.set(bytes);

    return new Response(bodyBytes, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Cross-Origin-Resource-Policy": "same-origin",
      },
    });
  } catch (err) {
    if (err instanceof SsrfBlockedError) {
      return Response.json({ error: "Host tidak diizinkan" }, { status: 403 });
    }
    if (err instanceof InvalidUrlError) {
      return Response.json({ error: "URL gambar tidak valid" }, { status: 400 });
    }
    if (err instanceof PayloadTooLargeError) {
      return Response.json({ error: "Ukuran gambar terlalu besar" }, { status: 413 });
    }
    return Response.json({ error: "Gagal memproses thumbnail" }, { status: 500 });
  } finally {
    clearTimeout(timeout);
  }
}

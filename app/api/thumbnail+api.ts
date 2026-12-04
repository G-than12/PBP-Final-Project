import { isFetchableUrl, isPrivateOrBlockedHost, normalizeUrl } from "../../src/utils/metadataParser";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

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
    const parsed = new URL(normalized);
    if (isPrivateOrBlockedHost(parsed.hostname)) {
      return Response.json({ error: "Host tidak diizinkan" }, { status: 403 });
    }

    const upstream = await fetch(normalized, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
        Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
      },
    });

    if (!upstream.ok) {
      return Response.json({ error: "Gagal mengambil gambar" }, { status: 502 });
    }

    if (upstream.url) {
      try {
        const finalHost = new URL(upstream.url).hostname;
        if (isPrivateOrBlockedHost(finalHost)) {
          return Response.json({ error: "Host tidak diizinkan" }, { status: 403 });
        }
      } catch {
        return Response.json({ error: "URL akhir tidak valid" }, { status: 400 });
      }
    }

    const contentType = upstream.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() || "";
    if (!contentType.startsWith("image/")) {
      return Response.json({ error: "Konten bukan gambar" }, { status: 415 });
    }

    const contentLength = Number(upstream.headers.get("content-length") || "0");
    if (contentLength > MAX_IMAGE_BYTES) {
      return Response.json({ error: "Ukuran gambar terlalu besar" }, { status: 413 });
    }

    const buffer = await upstream.arrayBuffer();
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_IMAGE_BYTES) {
      return Response.json({ error: "Ukuran gambar tidak valid" }, { status: 413 });
    }

    return new Response(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch {
    return Response.json({ error: "Gagal memproses thumbnail" }, { status: 500 });
  } finally {
    clearTimeout(timeout);
  }
}

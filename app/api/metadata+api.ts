import {
  extractDirectMetadata,
  isFetchableUrl,
  isPrivateOrBlockedHost,
  normalizeUrl,
} from "../../src/utils/metadataParser";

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
    const parsedTarget = new URL(normalized);

    if (isPrivateOrBlockedHost(parsedTarget.hostname)) {
      return Response.json(
        { error: "Host tidak diizinkan" },
        { status: 403 }
      );
    }

    const result = await extractDirectMetadata(normalized);
    return Response.json(result, {
      status: 200,
      headers: {
        "Cache-Control": "public, max-age=300",
      },
    });
  } catch {
    return Response.json(
      { error: "Gagal mengambil metadata tautan" },
      { status: 500 }
    );
  }
}


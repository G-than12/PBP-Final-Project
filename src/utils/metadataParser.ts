import {
  cleanInstagramUrlForFetch,
  extractXStatusParts,
  extractYouTubeVideoId,
  isImageUrl,
  isPrivateOrBlockedHost,
  isSafeRemoteHttpUrl,
  normalizeUrl,
  parseUrlMetadata,
  type ParsedMetadata,
  type SupportedPlatform,
} from "./urlUtils";
import {
  cleanPlatformMetadata,
  extractHtmlMetadata,
  extractSmartTitleAndDescription,
  isGenericBlockedTitle,
  preserveFormattingDescription,
} from "./textCleaners";

export * from "./urlUtils";
export * from "./textCleaners";

export interface FetchedLinkMetadata extends ParsedMetadata {
  normalizedUrl: string;
  title: string;
  description: string;
  author?: string;
  image?: string;
  fetchedFromRemote: boolean;
  notice?: string;
}

const MAX_METADATA_RESPONSE_BYTES = 1_500_000;
const MAX_REDIRECT_HOPS = 4;

export type MetadataServerFetch = (
  url: string,
  options?: { headers?: Record<string, string>; signal?: AbortSignal }
) => Promise<{ response: Response; finalUrl: string }>;

function isRedirectStatus(status: number): boolean {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}

async function fetchManualSafe(
  url: string,
  headers: Record<string, string> | undefined,
  signal: AbortSignal,
  serverFetch?: MetadataServerFetch
): Promise<{ response: Response; finalUrl: string } | null> {
  if (url.startsWith("/") && !url.startsWith("//")) {
    const response = await fetch(url, {
      headers,
      redirect: "error",
      signal,
    });
    return { response, finalUrl: url };
  }

  if (serverFetch) {
    return await serverFetch(url, { headers, signal });
  }

  let currentUrl = url;
  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop += 1) {
    if (!isSafeRemoteHttpUrl(currentUrl)) {
      return null;
    }

    const response = await fetch(currentUrl, {
      headers,
      redirect: "manual",
      signal,
    });

    if (!isRedirectStatus(response.status)) {
      return { response, finalUrl: currentUrl };
    }

    const location = response.headers?.get?.("location");
    try {
      await response.body?.cancel?.();
    } catch {
      // ignore cancel errors
    }
    if (!location || hop >= MAX_REDIRECT_HOPS) {
      return null;
    }

    try {
      currentUrl = new URL(location, currentUrl).toString();
    } catch {
      return null;
    }
  }

  return null;
}

async function readTextWithByteLimit(
  response: Response,
  maxBytes: number
): Promise<string | null> {
  const contentLengthHeader = response.headers?.get?.("content-length");
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      try {
        await response.body?.cancel?.();
      } catch {
        // ignore cancel errors
      }
      return null;
    }
  }

  const reader = response.body?.getReader?.();
  if (!reader) {
    const text = await response.text();
    return text.slice(0, maxBytes);
  }

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      const remaining = maxBytes - totalBytes;
      if (remaining <= 0) {
        await reader.cancel().catch(() => {});
        break;
      }

      if (value.byteLength > remaining) {
        chunks.push(value.subarray(0, remaining));
        totalBytes += remaining;
        await reader.cancel().catch(() => {});
        break;
      }

      chunks.push(value);
      totalBytes += value.byteLength;
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // ignore release errors
    }
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  if (typeof TextDecoder !== "undefined") {
    return new TextDecoder("utf-8", { fatal: false }).decode(merged);
  }

  let ascii = "";
  for (let i = 0; i < merged.length; i += 1) {
    ascii += String.fromCharCode(merged[i]);
  }
  return ascii;
}

function isAllowedTextContentType(contentTypeHeader: string | null): boolean {
  if (!contentTypeHeader) return true;
  const mime = contentTypeHeader.split(";")[0].trim().toLowerCase();
  if (!mime) return true;
  return (
    mime === "text/html" ||
    mime === "application/xhtml+xml" ||
    mime === "text/plain" ||
    mime === "application/xml" ||
    mime === "text/xml"
  );
}

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = 7000,
  serverFetch?: MetadataServerFetch
): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const fetched = await fetchManualSafe(
      url,
      undefined,
      controller.signal,
      serverFetch
    );
    if (!fetched || !fetched.response.ok) return null;
    const contentType =
      fetched.response.headers?.get?.("content-type")?.toLowerCase() || "";
    if (contentType.includes("text/html")) return null;
    const rawText = await readTextWithByteLimit(
      fetched.response,
      MAX_METADATA_RESPONSE_BYTES
    );
    if (!rawText) return null;
    return JSON.parse(rawText) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextWithTimeout(
  url: string,
  headers: Record<string, string>,
  timeoutMs = 8000,
  serverFetch?: MetadataServerFetch
): Promise<{ text: string; finalUrl: string } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const fetched = await fetchManualSafe(
      url,
      headers,
      controller.signal,
      serverFetch
    );
    if (!fetched) return null;
    const { response: res, finalUrl } = fetched;
    if (!isSafeRemoteHttpUrl(finalUrl)) {
      return null;
    }
    if (!res.ok) return null;
    if (!isAllowedTextContentType(res.headers?.get?.("content-type") ?? null)) {
      return null;
    }
    const text = await readTextWithByteLimit(res, MAX_METADATA_RESPONSE_BYTES);
    if (text === null) return null;
    return { text, finalUrl };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchPlatformSpecificMetadata(
  targetUrl: string,
  platform: SupportedPlatform,
  serverFetch?: MetadataServerFetch
): Promise<{
  title?: string;
  description?: string;
  image?: string;
  author?: string;
  tags?: string[];
  finalUrl?: string;
}> {
  if (platform === "YouTube") {
    const videoId = extractYouTubeVideoId(targetUrl);
    const oembed = await fetchJsonWithTimeout<{
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    }>(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(targetUrl)}&format=json`,
      7000,
      serverFetch
    );

    return {
      title: oembed?.title?.trim() || undefined,
      description: oembed?.author_name
        ? `Video YouTube oleh ${oembed.author_name}`
        : undefined,
      author: oembed?.author_name,
      image:
        oembed?.thumbnail_url ||
        (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : undefined),
    };
  }

  if (platform === "X") {
    const parts = extractXStatusParts(targetUrl);
    if (parts) {
      const fx = await fetchJsonWithTimeout<{
        tweet?: {
          text?: string;
          author?: { name?: string; screen_name?: string; avatar_url?: string };
          media?: {
            photos?: { url?: string }[];
            videos?: { thumbnail_url?: string }[];
          };
        };
      }>(
        `https://api.fxtwitter.com/${parts.user}/status/${parts.id}`,
        7000,
        serverFetch
      );

      if (fx?.tweet) {
        const text = fx.tweet.text?.trim() || "";
        const authorName = fx.tweet.author?.name
          ? `${fx.tweet.author.name} (@${fx.tweet.author.screen_name || parts.user})`
          : `@${parts.user}`;
        const smart = extractSmartTitleAndDescription(text, authorName, "X");
        const image =
          fx.tweet.media?.photos?.[0]?.url ||
          fx.tweet.media?.videos?.[0]?.thumbnail_url ||
          fx.tweet.author?.avatar_url;

        return {
          title: smart.title,
          description: smart.description,
          author: authorName,
          image,
          tags: smart.tags,
        };
      }
    }
  }

  if (platform === "TikTok") {
    const oembed = await fetchJsonWithTimeout<{
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    }>(
      `https://www.tiktok.com/oembed?url=${encodeURIComponent(targetUrl)}`,
      7000,
      serverFetch
    );

    if (oembed && (oembed.title || oembed.thumbnail_url || oembed.author_name)) {
      const smart = extractSmartTitleAndDescription(
        oembed.title || "",
        oembed.author_name,
        "TikTok"
      );
      return {
        title: smart.title,
        description: smart.description,
        author: oembed.author_name,
        image: oembed.thumbnail_url,
        tags: smart.tags,
      };
    }
  }

  return {};
}

async function fetchMicrolinkMetadata(
  targetUrl: string,
  serverFetch?: MetadataServerFetch
): Promise<{ title?: string; description?: string; image?: string; author?: string }> {
  const json = await fetchJsonWithTimeout<{
    status?: string;
    data?: {
      title?: string;
      description?: string;
      author?: string;
      image?: { url?: string } | null;
      logo?: { url?: string } | null;
    };
  }>(`https://api.microlink.io?url=${encodeURIComponent(targetUrl)}`, 8000, serverFetch);

  if (json?.status !== "success" || !json.data) return {};
  const title = json.data.title?.trim();
  return {
    title: title && !isGenericBlockedTitle(title) ? title : undefined,
    description: json.data.description
      ? preserveFormattingDescription(json.data.description)
      : undefined,
    author: json.data.author?.trim(),
    image: json.data.image?.url || json.data.logo?.url || undefined,
  };
}

/**
 * Direct server/native HTML & platform extraction (no CORS restrictions).
 * Used by both `app/api/metadata+api.ts` on web and native React Native clients.
 */
export async function extractDirectMetadata(
  rawUrl: string,
  options?: { serverFetch?: MetadataServerFetch }
): Promise<{
  normalizedUrl: string;
  platform: SupportedPlatform;
  title?: string;
  description?: string;
  author?: string;
  image?: string;
  tags?: string[];
}> {
  const serverFetch = options?.serverFetch;
  const deadlineMs = Date.now() + 20_000;
  const normalizedUrl = cleanInstagramUrlForFetch(normalizeUrl(rawUrl));
  try {
    const parsedInitial = new URL(normalizedUrl);
    if (
      !isSafeRemoteHttpUrl(normalizedUrl) ||
      isPrivateOrBlockedHost(parsedInitial.hostname)
    ) {
      return {
        normalizedUrl,
        platform: "Web",
      };
    }
  } catch {
    return {
      normalizedUrl,
      platform: "Web",
    };
  }
  const base = parseUrlMetadata(normalizedUrl);

  const platformResult = await fetchPlatformSpecificMetadata(
    normalizedUrl,
    base.platform,
    serverFetch
  );

  // If platform oEmbed/API already provided title, description, and image, return immediately
  if (platformResult.title && platformResult.description && platformResult.image) {
    return {
      normalizedUrl,
      platform: base.platform,
      ...cleanPlatformMetadata(base.platform, platformResult),
    };
  }

  const uaList =
    base.platform === "Instagram"
      ? [
          "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
          "WhatsApp/2.23.20.0",
        ]
      : [
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
          "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
        ];

  let htmlMeta: { title?: string; description?: string; image?: string; author?: string } = {};
  let resolvedUrl = normalizedUrl;

  for (const ua of uaList) {
    const remainingMs = deadlineMs - Date.now();
    if (remainingMs <= 500) break;

    const res = await fetchTextWithTimeout(
      normalizedUrl,
      {
        "User-Agent": ua,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
      },
      Math.min(8000, remainingMs),
      serverFetch
    );
    if (!res) continue;
    resolvedUrl = res.finalUrl || resolvedUrl;
    const parsed = extractHtmlMetadata(res.text, resolvedUrl);
    htmlMeta = {
      title: htmlMeta.title || parsed.title,
      description: htmlMeta.description || parsed.description,
      image: htmlMeta.image || parsed.image,
      author: htmlMeta.author || parsed.author,
    };

    // For short links (e.g. vt.tiktok.com, pin.it), retry platform oEmbed with resolved URL
    if (
      resolvedUrl !== normalizedUrl &&
      base.platform === "TikTok" &&
      (!platformResult.title || !platformResult.image)
    ) {
      const resolvedTikTok = await fetchPlatformSpecificMetadata(
        resolvedUrl,
        "TikTok",
        serverFetch
      );
      if (resolvedTikTok.title) platformResult.title = resolvedTikTok.title;
      if (resolvedTikTok.description) platformResult.description = resolvedTikTok.description;
      if (resolvedTikTok.image) platformResult.image = resolvedTikTok.image;
      if (resolvedTikTok.author) platformResult.author = resolvedTikTok.author;
      if (resolvedTikTok.tags) platformResult.tags = resolvedTikTok.tags;
    }

    if (htmlMeta.title && htmlMeta.image) break;
  }

  const merged = cleanPlatformMetadata(base.platform, {
    title: platformResult.title || htmlMeta.title,
    description: platformResult.description || htmlMeta.description,
    image: platformResult.image || htmlMeta.image,
    author: platformResult.author || htmlMeta.author,
    tags: platformResult.tags,
  });

  if (!merged.title && !merged.image && !merged.description && Date.now() < deadlineMs) {
    const microlink = await fetchMicrolinkMetadata(resolvedUrl, serverFetch);
    const cleanedMicrolink = cleanPlatformMetadata(base.platform, microlink);
    return {
      normalizedUrl: resolvedUrl,
      platform: base.platform,
      ...cleanedMicrolink,
    };
  }

  return {
    normalizedUrl: resolvedUrl,
    platform: base.platform,
    ...merged,
  };
}

/**
 * Client-side automatic metadata & thumbnail fetcher.
 * Works across Expo Web (via local `/api/metadata` + CORS-enabled oEmbed/Microlink)
 * and Expo Native (direct fetch + oEmbed + Microlink).
 */
export async function fetchUrlMetadata(rawUrl: string): Promise<FetchedLinkMetadata> {
  const normalizedUrl = normalizeUrl(rawUrl);
  const fallback = parseUrlMetadata(normalizedUrl);
  const isBrowser = typeof document !== "undefined";

  let remote: {
    title?: string;
    description?: string;
    author?: string;
    image?: string;
    tags?: string[];
    normalizedUrl?: string;
  } = {};

  if (isBrowser) {
    // 1. Try CORS-safe direct platform APIs first (fast & works even without server)
    const directPlatform = await fetchPlatformSpecificMetadata(
      normalizedUrl,
      fallback.platform
    );
    remote = { ...directPlatform };

    // 2. If missing image/title/description, query Expo Router API route `/api/metadata`
    if (!remote.title || !remote.description || !remote.image) {
      const apiRes = await fetchJsonWithTimeout<{
        title?: string;
        description?: string;
        author?: string;
        image?: string;
        tags?: string[];
        normalizedUrl?: string;
      }>(`/api/metadata?url=${encodeURIComponent(normalizedUrl)}`, 9000);

      if (apiRes) {
        remote = {
          normalizedUrl: apiRes.normalizedUrl || remote.normalizedUrl,
          title: remote.title || apiRes.title,
          description: remote.description || apiRes.description,
          author: remote.author || apiRes.author,
          image: remote.image || apiRes.image,
          tags: remote.tags || apiRes.tags,
        };
      }
    }

    // 3. Final web fallback: Microlink (CORS-enabled)
    if (!remote.title || !remote.image) {
      const microlink = await fetchMicrolinkMetadata(normalizedUrl);
      remote = {
        ...remote,
        title: remote.title || microlink.title,
        description: remote.description || microlink.description,
        author: remote.author || microlink.author,
        image: remote.image || microlink.image,
      };
    }
  } else {
    // Native (Android/iOS): no CORS restrictions, run direct extraction
    remote = await extractDirectMetadata(normalizedUrl);
  }

  const cleaned = cleanPlatformMetadata(fallback.platform, remote);
  const fetchedFromRemote = Boolean(
    cleaned.title || cleaned.description || cleaned.image
  );

  let notice: string | undefined;
  if (!fetchedFromRemote && fallback.platform === "Instagram") {
    notice =
      "Instagram membatasi pratinjau otomatis tanpa login untuk link ini. Kamu tetap bisa edit judul, deskripsi, atau URL thumbnail di bawah.";
  } else if (!fetchedFromRemote) {
    notice =
      "Pratinjau otomatis tidak tersedia dari situs tujuan. Judul dan deskripsi bawaan digunakan.";
  }

  const mergedTags = Array.from(
    new Set([...(cleaned.tags || []), ...fallback.suggestedTags])
  );

  return {
    ...fallback,
    normalizedUrl: remote.normalizedUrl || normalizedUrl,
    title: cleaned.title || fallback.inferredTitle,
    description: cleaned.description || fallback.inferredDescription,
    author: cleaned.author,
    image: isImageUrl(cleaned.image) ? cleaned.image : undefined,
    suggestedTags: mergedTags,
    fetchedFromRemote,
    notice,
  };
}

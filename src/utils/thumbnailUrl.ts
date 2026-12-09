import { isHostnameMatch, isSafeRemoteHttpUrl } from "./urlUtils";

export const THUMBNAIL_BUCKET = "thumbnails";
export const MAX_THUMBNAIL_BYTES = 5 * 1024 * 1024;

export type SupportedImageExtension = "jpg" | "png" | "webp" | "gif";

export function hashThumbnailKey(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `t_${(h1 >>> 0).toString(16).padStart(8, "0")}_${(h2 >>> 0)
    .toString(16)
    .padStart(8, "0")}`;
}

export function getThumbnailExtensionFromContentType(
  contentType?: string | null,
  fallbackUrl?: string
): SupportedImageExtension {
  const mime = (contentType || "").split(";")[0].trim().toLowerCase();
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  if (mime === "image/gif") return "gif";
  if (mime === "image/jpeg" || mime === "image/jpg") return "jpg";

  if (fallbackUrl) {
    try {
      const pathname = new URL(fallbackUrl).pathname.toLowerCase();
      if (pathname.endsWith(".png")) return "png";
      if (pathname.endsWith(".webp")) return "webp";
      if (pathname.endsWith(".gif")) return "gif";
    } catch {
      // ignore invalid URL
    }
  }
  return "jpg";
}

export function getMimeTypeForExtension(ext: SupportedImageExtension): string {
  switch (ext) {
    case "png":
      return "image/png";
    case "webp":
      return "image/webp";
    case "gif":
      return "image/gif";
    default:
      return "image/jpeg";
  }
}

export function isSupabaseThumbnailUrl(
  url?: string | null,
  supabaseBaseUrl?: string | null
): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.includes(`/storage/v1/object/public/${THUMBNAIL_BUCKET}/`)) {
    return true;
  }
  if (
    supabaseBaseUrl &&
    trimmed.startsWith(supabaseBaseUrl.trim()) &&
    trimmed.includes(`/${THUMBNAIL_BUCKET}/`)
  ) {
    return true;
  }
  return false;
}

export function isVolatileCdnImageUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const host = new URL(url.trim()).hostname.toLowerCase();
    return (
      isHostnameMatch(host, "cdninstagram.com") ||
      isHostnameMatch(host, "fbcdn.net") ||
      isHostnameMatch(host, "ibytedtos.com") ||
      isHostnameMatch(host, "byteoversea.com") ||
      /(?:^|\.)tiktokcdn(?:-[a-z0-9]+)?\.[a-z]{2,}$/i.test(host)
    );
  } catch {
    return false;
  }
}

export function shouldMirrorThumbnailUrl(
  imageUrl?: string | null,
  supabaseBaseUrl?: string | null
): boolean {
  if (!imageUrl) return false;
  const trimmed = imageUrl.trim();
  if (!isSafeRemoteHttpUrl(trimmed)) return false;
  if (isSupabaseThumbnailUrl(trimmed, supabaseBaseUrl)) return false;
  return true;
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/[^A-Za-z0-9+/=]/g, "");
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const len = clean.length;
  if (len === 0) return new Uint8Array(0);

  let padding = 0;
  if (clean.endsWith("==")) padding = 2;
  else if (clean.endsWith("=")) padding = 1;

  const byteLength = Math.floor((len * 3) / 4) - padding;
  const bytes = new Uint8Array(Math.max(0, byteLength));

  let byteIndex = 0;
  for (let i = 0; i < len; i += 4) {
    const c1 = chars.indexOf(clean[i]);
    const c2 = chars.indexOf(clean[i + 1]);
    const c3 = clean[i + 2] === "=" ? 0 : chars.indexOf(clean[i + 2]);
    const c4 = clean[i + 3] === "=" ? 0 : chars.indexOf(clean[i + 3]);

    if (c1 < 0 || c2 < 0 || c3 < 0 || c4 < 0) continue;

    const triple = (c1 << 18) | (c2 << 12) | (c3 << 6) | c4;
    if (byteIndex < bytes.length) bytes[byteIndex++] = (triple >> 16) & 0xff;
    if (byteIndex < bytes.length) bytes[byteIndex++] = (triple >> 8) & 0xff;
    if (byteIndex < bytes.length) bytes[byteIndex++] = triple & 0xff;
  }

  return bytes;
}

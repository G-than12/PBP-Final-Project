import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import { isImageUrl } from "./metadataParser";
import { hashThumbnailKey } from "./thumbnailUrl";

const memoryUriCache = new Map<string, string>();
const inflightDownloads = new Map<string, Promise<string | null>>();

function getThumbnailDir(): string | null {
  if (Platform.OS === "web") return null;
  const baseDir = FileSystem.documentDirectory;
  if (!baseDir) return null;
  return `${baseDir}simpanin_thumbnails/`;
}

export function getThumbnailCachePath(remoteUrl: string): string | null {
  const dir = getThumbnailDir();
  if (!dir) return null;
  return `${dir}${hashThumbnailKey(remoteUrl.trim())}.jpg`;
}

async function ensureThumbnailDirExists(): Promise<string | null> {
  const dir = getThumbnailDir();
  if (!dir) return null;
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }
  return dir;
}

/**
 * Checks memory and permanent document storage for a cached local thumbnail file.
 */
export async function getCachedThumbnailUri(
  remoteUrl?: string | null
): Promise<string | null> {
  if (Platform.OS === "web" || !isImageUrl(remoteUrl)) return null;
  const clean = remoteUrl.trim();
  if (clean.startsWith("data:image/")) return null;

  const memHit = memoryUriCache.get(clean);
  if (memHit) return memHit;

  const targetPath = getThumbnailCachePath(clean);
  if (!targetPath) return null;

  try {
    const info = await FileSystem.getInfoAsync(targetPath);
    if (info.exists && (info.size === undefined || info.size > 0)) {
      memoryUriCache.set(clean, targetPath);
      return targetPath;
    }
  } catch {
    // ignore fs probe error
  }
  return null;
}

/**
 * Downloads and stores a remote thumbnail permanently inside `documentDirectory`
 * so expiring Instagram/TikTok CDN URLs remain visible offline and long-term.
 */
export async function cacheThumbnailLocally(
  remoteUrl?: string | null
): Promise<string | null> {
  if (Platform.OS === "web" || !isImageUrl(remoteUrl)) return null;
  const clean = remoteUrl.trim();
  if (clean.startsWith("data:image/")) return null;

  const existing = await getCachedThumbnailUri(clean);
  if (existing) return existing;

  const existingPromise = inflightDownloads.get(clean);
  if (existingPromise) return existingPromise;

  const downloadPromise = (async (): Promise<string | null> => {
    try {
      const dir = await ensureThumbnailDirExists();
      if (!dir) return null;

      const targetPath = `${dir}${hashThumbnailKey(clean)}.jpg`;
      const tempPath = `${targetPath}.tmp`;

      const res = await FileSystem.downloadAsync(clean, tempPath, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
          Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        },
      });

      if (res.status < 200 || res.status >= 300) {
        await FileSystem.deleteAsync(tempPath, { idempotent: true }).catch(() => {});
        return null;
      }

      const contentType =
        (res.headers?.["content-type"] || res.headers?.["Content-Type"] || "")
          .toLowerCase();
      if (contentType && !contentType.startsWith("image/")) {
        await FileSystem.deleteAsync(tempPath, { idempotent: true }).catch(() => {});
        return null;
      }

      const info = await FileSystem.getInfoAsync(tempPath);
      if (!info.exists || (typeof info.size === "number" && info.size === 0)) {
        await FileSystem.deleteAsync(tempPath, { idempotent: true }).catch(() => {});
        return null;
      }

      await FileSystem.moveAsync({ from: tempPath, to: targetPath });
      memoryUriCache.set(clean, targetPath);
      return targetPath;
    } catch {
      return null;
    } finally {
      inflightDownloads.delete(clean);
    }
  })();

  inflightDownloads.set(clean, downloadPromise);
  return downloadPromise;
}

export async function linkCachedThumbnailAlias(
  sourceUrl: string,
  targetUrl: string
): Promise<void> {
  if (Platform.OS === "web") return;
  const srcPath = await getCachedThumbnailUri(sourceUrl);
  const dstPath = getThumbnailCachePath(targetUrl);
  if (!srcPath || !dstPath || srcPath === dstPath) return;

  try {
    const dir = await ensureThumbnailDirExists();
    if (!dir) return;
    await FileSystem.copyAsync({ from: srcPath, to: dstPath });
    memoryUriCache.set(targetUrl.trim(), dstPath);
  } catch {
    // ignore alias copy failure
  }
}

export async function deleteCachedThumbnail(
  remoteUrl?: string | null
): Promise<void> {
  if (Platform.OS === "web" || !remoteUrl) return;
  const clean = remoteUrl.trim();
  memoryUriCache.delete(clean);
  const targetPath = getThumbnailCachePath(clean);
  if (!targetPath) return;

  try {
    await FileSystem.deleteAsync(targetPath, { idempotent: true });
  } catch {
    // ignore cleanup error
  }
}

export async function clearAllCachedThumbnails(): Promise<void> {
  memoryUriCache.clear();
  const dir = getThumbnailDir();
  if (!dir) return;
  try {
    await FileSystem.deleteAsync(dir, { idempotent: true });
  } catch {
    // ignore cleanup error
  }
}

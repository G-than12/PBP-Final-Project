import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import { getSupabaseClient, isSupabaseConfigured } from "../lib/supabase";
import { getActiveSyncUserId } from "./supabaseSync";
import {
  MAX_THUMBNAIL_BYTES,
  SupportedImageExtension,
  THUMBNAIL_BUCKET,
  base64ToUint8Array,
  getMimeTypeForExtension,
  getThumbnailExtensionFromContentType,
  shouldMirrorThumbnailUrl,
} from "../utils/thumbnailUrl";
import {
  cacheThumbnailLocally,
  linkCachedThumbnailAlias,
} from "../utils/thumbnailCache";

const inflightMirrors = new Map<string, Promise<string | null>>();

async function loadImageBytes(
  remoteUrl: string
): Promise<{ bytes: Uint8Array; ext: SupportedImageExtension } | null> {
  if (Platform.OS !== "web") {
    const localUri = await cacheThumbnailLocally(remoteUrl);
    if (!localUri) return null;
    const base64 = await FileSystem.readAsStringAsync(localUri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    const bytes = base64ToUint8Array(base64);
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_THUMBNAIL_BYTES) {
      return null;
    }
    const ext = getThumbnailExtensionFromContentType(null, remoteUrl);
    return { bytes, ext };
  }

  // Web: try direct CORS fetch first, fall back to same-origin `/api/thumbnail` proxy
  const tryFetch = async (fetchUrl: string) => {
    const res = await fetch(fetchUrl);
    if (!res.ok) return null;
    const contentType = res.headers.get("content-type");
    if (contentType && !contentType.toLowerCase().startsWith("image/")) {
      return null;
    }
    const buf = await res.arrayBuffer();
    if (buf.byteLength === 0 || buf.byteLength > MAX_THUMBNAIL_BYTES) {
      return null;
    }
    return {
      bytes: new Uint8Array(buf),
      ext: getThumbnailExtensionFromContentType(contentType, remoteUrl),
    };
  };

  try {
    const direct = await tryFetch(remoteUrl);
    if (direct) return direct;
  } catch {
    // likely CORS blocked by Instagram/TikTok CDN
  }

  try {
    return await tryFetch(
      `/api/thumbnail?url=${encodeURIComponent(remoteUrl)}`
    );
  } catch {
    return null;
  }
}

/**
 * Downloads an external thumbnail (Instagram, TikTok, Web) and uploads it into
 * the user's Supabase Storage folder (`thumbnails/${userId}/${itemId}.${ext}`)
 * returning a permanent public URL that does not expire.
 */
export async function mirrorThumbnailToSupabaseStorage(
  itemId: string,
  remoteUrl: string
): Promise<string | null> {
  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() || "";
  if (!isSupabaseConfigured || !shouldMirrorThumbnailUrl(remoteUrl, supabaseUrl)) {
    return null;
  }

  const dedupeKey = `${itemId}::${remoteUrl}`;
  const existing = inflightMirrors.get(dedupeKey);
  if (existing) return existing;

  const task = (async (): Promise<string | null> => {
    try {
      const client = getSupabaseClient();
      const userId = await getActiveSyncUserId();
      if (!client || !userId) return null;

      const loaded = await loadImageBytes(remoteUrl);
      if (!loaded) return null;

      const objectPath = `${userId}/${itemId}.${loaded.ext}`;
      const contentType = getMimeTypeForExtension(loaded.ext);

      const { error } = await client.storage
        .from(THUMBNAIL_BUCKET)
        .upload(objectPath, loaded.bytes, {
          contentType,
          cacheControl: "31536000",
          upsert: true,
        });

      if (error) return null;

      const { data } = client.storage
        .from(THUMBNAIL_BUCKET)
        .getPublicUrl(objectPath);
      const publicUrl = data?.publicUrl;
      if (!publicUrl) return null;

      // Also alias local file under the new Supabase Storage URL on native so there is zero re-download
      await linkCachedThumbnailAlias(remoteUrl, publicUrl);
      return publicUrl;
    } catch {
      return null;
    } finally {
      inflightMirrors.delete(dedupeKey);
    }
  })();

  inflightMirrors.set(dedupeKey, task);
  return task;
}

export async function deleteThumbnailFromSupabaseStorage(
  itemId: string
): Promise<void> {
  if (!isSupabaseConfigured) return;
  try {
    const client = getSupabaseClient();
    const userId = await getActiveSyncUserId();
    if (!client || !userId) return;

    const extensions: SupportedImageExtension[] = ["jpg", "png", "webp", "gif"];
    await client.storage
      .from(THUMBNAIL_BUCKET)
      .remove(extensions.map((ext) => `${userId}/${itemId}.${ext}`));
  } catch {
    // ignore storage cleanup errors
  }
}

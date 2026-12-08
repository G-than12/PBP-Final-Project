import { Linking, Platform, Share } from "react-native";
import * as Clipboard from "expo-clipboard";
import { showNeoToast } from "../store/useToastStore";
import { notifyLinkCopiedToast } from "./feedbackActions";
import { normalizeUrl } from "./metadataParser";

/**
 * Opens an external HTTP/HTTPS link cleanly and shows a cross-platform toast if invalid or blocked.
 */
export async function openExternalLink(rawUrl: string): Promise<boolean> {
  const target = normalizeUrl(rawUrl);
  if (!target || (!target.startsWith("http://") && !target.startsWith("https://"))) {
    showNeoToast({
      message: "Tautan tidak valid atau tidak dapat dibuka",
      tone: "danger",
      durationMs: 2800,
    });
    return false;
  }

  try {
    await Linking.openURL(target);
    return true;
  } catch {
    showNeoToast({
      message: "Tidak dapat membuka tautan di peramban",
      tone: "danger",
      durationMs: 2800,
    });
    return false;
  }
}

/**
 * Shares a saved link using the OS Share Sheet on mobile (instead of file-only expo-sharing),
 * falling back to Web Share API / clipboard copy with toast confirmation.
 */
export async function shareLinkItem(item: {
  title?: string;
  url: string;
}): Promise<void> {
  const target = normalizeUrl(item.url) || item.url.trim();
  const title = item.title?.trim() || "Tautan SimpanIn";

  if (Platform.OS !== "web") {
    try {
      const message = title && title !== target ? `${title}\n${target}` : target;
      await Share.share(
        Platform.OS === "ios"
          ? { title, message, url: target }
          : { title, message }
      );
      return;
    } catch {
      // Fall back to copying URL when native share sheet fails
    }
  } else if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title, url: target });
      return;
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") {
        return;
      }
    }
  }

  await Clipboard.setStringAsync(target);
  notifyLinkCopiedToast();
}

/**
 * Shares a formatted collection export list via OS Share Sheet or copies it to clipboard.
 */
export async function shareCollectionText({
  collectionName,
  itemCount,
  exportText,
}: {
  collectionName: string;
  itemCount: number;
  exportText: string;
}): Promise<void> {
  const dialogTitle = `Koleksi ${collectionName}`;

  if (Platform.OS !== "web") {
    try {
      await Share.share({
        title: dialogTitle,
        message: exportText,
      });
      return;
    } catch {
      // Fall back to copying formatted export text
    }
  } else if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title: dialogTitle, text: exportText });
      return;
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") {
        return;
      }
    }
  }

  await Clipboard.setStringAsync(exportText);
  showNeoToast({
    message: `${itemCount} simpanan disalin ke papan klip`,
    tone: "info",
    durationMs: 2600,
  });
}

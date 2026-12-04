import { useState, useEffect, useRef, useCallback } from "react";
import { AppState, AppStateStatus, Platform, BackHandler } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useShareIntent } from "expo-share-intent";
import {
  extractFirstUrl,
  findDuplicateItemByUrl,
  isFetchableUrl,
  normalizeUrl,
  parseUrlMetadata,
} from "../utils/metadataParser";
import { useSimpanInStore } from "../store/useSimpanInStore";

export interface IncomingShareResult {
  url: string;
  source: "share_intent" | "clipboard";
  platformName: string;
}

export function useIncomingShare(onAutoTriggerShare?: (share: IncomingShareResult) => void) {
  const items = useSimpanInStore((state) => state.items);
  const [incomingShare, setIncomingShare] = useState<IncomingShareResult | null>(null);
  const [detectedClipboard, setDetectedClipboard] = useState<IncomingShareResult | null>(null);
  const dismissedUrlsRef = useRef<Set<string>>(new Set());
  const detectedClipboardRef = useRef<IncomingShareResult | null>(null);
  const itemsRef = useRef(items);

  detectedClipboardRef.current = detectedClipboard;
  itemsRef.current = items;

  const isUrlAlreadySaved = useCallback((candidateUrl: string) => {
    if (findDuplicateItemByUrl(itemsRef.current, candidateUrl)) {
      return true;
    }
    const normalizedCandidate = normalizeUrl(candidateUrl);
    return itemsRef.current.some(
      (item) =>
        item.url === candidateUrl || normalizeUrl(item.url) === normalizedCandidate
    );
  }, []);

  // 1. Native Share Intent handling (Android SEND Intent / iOS Share Extension)
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntent({
    debug: false,
    resetOnBackground: true,
  });

  useEffect(() => {
    if (hasShareIntent) {
      const candidate =
        (shareIntent as any)?.value ||
        shareIntent?.text ||
        shareIntent?.webUrl ||
        "";
      if (candidate) {
        const extracted = extractFirstUrl(candidate);
        if (extracted && isFetchableUrl(extracted)) {
          const meta = parseUrlMetadata(extracted);
          const result: IncomingShareResult = {
            url: extracted,
            source: "share_intent",
            platformName: meta.platform,
          };
          setIncomingShare(result);
          onAutoTriggerShare?.(result);
          resetShareIntent();
        }
      }
    }
  }, [hasShareIntent, shareIntent]);

  // 2. Clipboard Auto-Detection on App Open / Foreground / Window Focus
  const checkClipboardForUrl = useCallback(async () => {
    try {
      const hasString = await Clipboard.hasStringAsync();
      if (!hasString) {
        if (detectedClipboardRef.current) setDetectedClipboard(null);
        return;
      }

      const text = await Clipboard.getStringAsync();
      const extracted = text ? extractFirstUrl(text) : null;

      if (!extracted || !isFetchableUrl(extracted)) {
        if (detectedClipboardRef.current) setDetectedClipboard(null);
        return;
      }

      const normalized = normalizeUrl(extracted);
      const isDismissed =
        dismissedUrlsRef.current.has(extracted) ||
        dismissedUrlsRef.current.has(normalized);

      if (isDismissed || isUrlAlreadySaved(extracted)) {
        if (detectedClipboardRef.current) setDetectedClipboard(null);
        return;
      }

      // Update immediately if clipboard changed to a different URL (or wasn't shown yet)
      if (
        !detectedClipboardRef.current ||
        normalizeUrl(detectedClipboardRef.current.url) !== normalized
      ) {
        const meta = parseUrlMetadata(extracted);
        const result: IncomingShareResult = {
          url: extracted,
          source: "clipboard",
          platformName: meta.platform,
        };

        setDetectedClipboard(result);
        onAutoTriggerShare?.(result);
      }
    } catch {
      // Clipboard read error/permission denied - safely ignore
    }
  }, [isUrlAlreadySaved, onAutoTriggerShare]);

  // If the currently detected clipboard URL gets saved into the store, hide the banner automatically
  useEffect(() => {
    if (detectedClipboard && isUrlAlreadySaved(detectedClipboard.url)) {
      dismissedUrlsRef.current.add(detectedClipboard.url);
      dismissedUrlsRef.current.add(normalizeUrl(detectedClipboard.url));
      setDetectedClipboard(null);
    }
  }, [items, detectedClipboard, isUrlAlreadySaved]);

  useEffect(() => {
    // Check on initial load
    checkClipboardForUrl();

    // Check whenever app returns to active (e.g. user just switched from Instagram/TikTok/Threads)
    const subscription = AppState.addEventListener("change", (nextState: AppStateStatus) => {
      if (nextState === "active") {
        checkClipboardForUrl();
      }
    });

    // On Web, also re-check on window focus & tab visibilitychange so copying a new link in another window updates immediately
    if (Platform.OS === "web" && typeof window !== "undefined") {
      const onFocus = () => {
        checkClipboardForUrl();
      };
      const onVisibilityChange = () => {
        if (typeof document !== "undefined" && document.visibilityState === "visible") {
          checkClipboardForUrl();
        }
      };
      window.addEventListener("focus", onFocus);
      if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", onVisibilityChange);
      }
      return () => {
        subscription.remove();
        window.removeEventListener("focus", onFocus);
        if (typeof document !== "undefined") {
          document.removeEventListener("visibilitychange", onVisibilityChange);
        }
      };
    }

    return () => {
      subscription.remove();
    };
  }, [checkClipboardForUrl]);

  const dismissDetectedClipboard = () => {
    if (detectedClipboard) {
      dismissedUrlsRef.current.add(detectedClipboard.url);
      dismissedUrlsRef.current.add(normalizeUrl(detectedClipboard.url));
      setDetectedClipboard(null);
    }
  };

  const markUrlProcessed = (url: string) => {
    dismissedUrlsRef.current.add(url);
    dismissedUrlsRef.current.add(normalizeUrl(url));
    if (detectedClipboardRef.current) {
      dismissedUrlsRef.current.add(detectedClipboardRef.current.url);
      dismissedUrlsRef.current.add(normalizeUrl(detectedClipboardRef.current.url));
    }
    setDetectedClipboard(null);
    setIncomingShare(null);
  };

  const returnToPreviousApp = () => {
    if (Platform.OS === "android") {
      // Minimizes SimpanIn so the previous app (Instagram/Threads/TikTok) is brought back immediately
      BackHandler.exitApp();
    }
  };

  return {
    incomingShare,
    detectedClipboard,
    dismissDetectedClipboard,
    markUrlProcessed,
    returnToPreviousApp,
    checkClipboardForUrl,
  };
}

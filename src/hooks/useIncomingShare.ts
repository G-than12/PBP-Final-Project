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
import { getErrorMessage } from "../utils/errors";

export interface IncomingShareResult {
  url: string;
  source: "share_intent" | "clipboard";
  platformName: string;
}

export type ClipboardDetectionStatus =
  | "idle"
  | "needs_permission"
  | "denied"
  | "insecure_context";

type WebPermissionState = "granted" | "prompt" | "denied" | "unknown";
type ClipboardReadOutcome = "found" | "empty" | "blocked";

async function queryWebClipboardPermission(): Promise<WebPermissionState> {
  if (
    Platform.OS !== "web" ||
    typeof navigator === "undefined" ||
    !navigator.permissions?.query
  ) {
    return "unknown";
  }
  try {
    const status = await navigator.permissions.query({
      name: "clipboard-read" as PermissionName,
    });
    return status.state;
  } catch {
    return "unknown";
  }
}

async function readWebClipboardText(): Promise<string> {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    throw new Error("INSECURE_CONTEXT");
  }
  if (
    typeof navigator !== "undefined" &&
    navigator.clipboard &&
    typeof navigator.clipboard.readText === "function"
  ) {
    // Call readText() directly instead of hasStringAsync() / navigator.clipboard.read(),
    // which Chrome blocks more strictly during focus/visibility returns.
    return await navigator.clipboard.readText();
  }
  return await Clipboard.getStringAsync();
}

export function useIncomingShare(
  onAutoTriggerShare?: (share: IncomingShareResult) => void
) {
  const items = useSimpanInStore((state) => state.items);
  const [incomingShare, setIncomingShare] = useState<IncomingShareResult | null>(
    null
  );
  const [detectedClipboard, setDetectedClipboard] =
    useState<IncomingShareResult | null>(null);
  const [clipboardStatus, setClipboardStatus] =
    useState<ClipboardDetectionStatus>("idle");

  const dismissedUrlsRef = useRef<Set<string>>(new Set());
  const promptDismissedRef = useRef(false);
  const pendingGestureCheckRef = useRef(false);
  const webPermStateRef = useRef<WebPermissionState>("unknown");
  const detectedClipboardRef = useRef<IncomingShareResult | null>(null);
  const itemsRef = useRef(items);
  const onAutoTriggerShareRef = useRef(onAutoTriggerShare);

  detectedClipboardRef.current = detectedClipboard;
  itemsRef.current = items;
  onAutoTriggerShareRef.current = onAutoTriggerShare;

  const isUrlAlreadySaved = useCallback((candidateUrl: string) => {
    if (findDuplicateItemByUrl(itemsRef.current, candidateUrl)) {
      return true;
    }
    const normalizedCandidate = normalizeUrl(candidateUrl);
    return itemsRef.current.some(
      (item) =>
        item.url === candidateUrl ||
        normalizeUrl(item.url) === normalizedCandidate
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
        (shareIntent as { value?: string } | null)?.value ||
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
          onAutoTriggerShareRef.current?.(result);
          resetShareIntent();
        }
      }
    }
  }, [hasShareIntent, shareIntent, resetShareIntent]);

  // 2. Clipboard Auto-Detection on App Open / Foreground / Window Focus / Gesture
  const checkClipboardForUrl = useCallback(
    async (options?: { userInitiated?: boolean }): Promise<ClipboardReadOutcome> => {
      const userInitiated = Boolean(options?.userInitiated);

      try {
        let text = "";

        if (Platform.OS === "web") {
          if (typeof window !== "undefined" && !window.isSecureContext) {
            if (!promptDismissedRef.current) {
              setClipboardStatus("insecure_context");
            }
            return "blocked";
          }

          if (!userInitiated) {
            const perm = await queryWebClipboardPermission();
            webPermStateRef.current = perm;
            if (perm === "denied") {
              if (!promptDismissedRef.current) {
                setClipboardStatus("denied");
              }
              return "blocked";
            }

            if (perm === "prompt") {
              if (!promptDismissedRef.current) {
                setClipboardStatus("needs_permission");
              }
              return "blocked";
            }
          }

          text = await readWebClipboardText();
          webPermStateRef.current = "granted";
          pendingGestureCheckRef.current = false;
          setClipboardStatus("idle");
        } else {
          // On native (especially iOS 16+), check hasStringAsync() before getStringAsync()
          // so empty/image clipboards never trigger unnecessary OS paste prompts.
          const hasString = await Clipboard.hasStringAsync();
          if (!hasString) {
            if (detectedClipboardRef.current) setDetectedClipboard(null);
            return "empty";
          }

          text = await Clipboard.getStringAsync();
          if (!text || !text.trim()) {
            return "empty";
          }
        }

        const extracted = text ? extractFirstUrl(text) : null;
        if (!extracted || !isFetchableUrl(extracted)) {
          if (detectedClipboardRef.current) setDetectedClipboard(null);
          return text && text.trim() ? "found" : "empty";
        }

        const normalized = normalizeUrl(extracted);
        const isDismissed =
          dismissedUrlsRef.current.has(extracted) ||
          dismissedUrlsRef.current.has(normalized);

        if (isDismissed || isUrlAlreadySaved(extracted)) {
          if (detectedClipboardRef.current) setDetectedClipboard(null);
          return "found";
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
          onAutoTriggerShareRef.current?.(result);
        }

        return "found";
      } catch (err: unknown) {
        if (Platform.OS === "web") {
          if (getErrorMessage(err, "") === "INSECURE_CONTEXT") {
            if (!promptDismissedRef.current) {
              setClipboardStatus("insecure_context");
            }
            return "blocked";
          }

          const perm = await queryWebClipboardPermission();
          webPermStateRef.current = perm;
          if (perm === "denied") {
            pendingGestureCheckRef.current = false;
            if (!promptDismissedRef.current) {
              setClipboardStatus("denied");
            }
          } else {
            // Chrome can block automatic focus reads even when permission is granted;
            // arm silent retry on next user activation if already granted, and show 1-tap button if prompt.
            pendingGestureCheckRef.current = perm === "granted";
            if (!promptDismissedRef.current) {
              setClipboardStatus("needs_permission");
            }
          }
          return "blocked";
        }
        return "blocked";
      }
    },
    [isUrlAlreadySaved]
  );

  const requestClipboardCheck = useCallback(() => {
    promptDismissedRef.current = false;
    return checkClipboardForUrl({ userInitiated: true });
  }, [checkClipboardForUrl]);

  // If the currently detected clipboard URL gets saved into the store, hide the banner automatically
  useEffect(() => {
    if (detectedClipboard && isUrlAlreadySaved(detectedClipboard.url)) {
      dismissedUrlsRef.current.add(detectedClipboard.url);
      dismissedUrlsRef.current.add(normalizeUrl(detectedClipboard.url));
      setDetectedClipboard(null);
    }
  }, [items, detectedClipboard, isUrlAlreadySaved]);

  useEffect(() => {
    let disposed = false;
    const retryTimers: ReturnType<typeof setTimeout>[] = [];

    const clearRetries = () => {
      while (retryTimers.length > 0) {
        const timer = retryTimers.pop();
        if (timer) clearTimeout(timer);
      }
    };

    const runWithAndroidFocusRetries = () => {
      clearRetries();
      if (Platform.OS === "android") {
        // Android 10+ grants clipboard window focus asynchronously slightly after AppState "active".
        void checkClipboardForUrl().then((firstOutcome) => {
          if (disposed || firstOutcome === "found") return;
          const t1 = setTimeout(() => {
            if (disposed) return;
            void checkClipboardForUrl().then((secondOutcome) => {
              if (disposed || secondOutcome === "found") return;
              const t2 = setTimeout(() => {
                if (!disposed) {
                  void checkClipboardForUrl();
                }
              }, 430);
              retryTimers.push(t2);
            });
          }, 220);
          retryTimers.push(t1);
        });
      } else if (Platform.OS === "ios") {
        const t = setTimeout(() => {
          if (!disposed) {
            void checkClipboardForUrl();
          }
        }, 120);
        retryTimers.push(t);
      } else {
        void checkClipboardForUrl().then((outcome) => {
          if (disposed || outcome === "found") return;
          const t = setTimeout(() => {
            if (!disposed) {
              void checkClipboardForUrl();
            }
          }, 150);
          retryTimers.push(t);
        });
      }
    };

    // Initial check on mount
    void checkClipboardForUrl();

    // Check whenever app returns to active (e.g. user switched back from Instagram/TikTok/Chrome)
    const subscription = AppState.addEventListener(
      "change",
      (nextState: AppStateStatus) => {
        if (nextState === "active") {
          runWithAndroidFocusRetries();
        } else {
          clearRetries();
        }
      }
    );

    // Native foreground clipboard change listener (split-screen / floating window / PiP)
    let clipboardSub: { remove: () => void } | null = null;
    if (Platform.OS !== "web" && typeof Clipboard.addClipboardListener === "function") {
      clipboardSub = Clipboard.addClipboardListener(() => {
        if (!disposed) {
          void checkClipboardForUrl();
        }
      });
    }

    // On Web (Chrome/Edge), check on focus/visibilitychange and unlock via first user gesture if blocked
    let removeWebListeners: (() => void) | null = null;
    if (Platform.OS === "web" && typeof window !== "undefined") {
      const onFocus = () => {
        runWithAndroidFocusRetries();
      };
      const onVisibilityChange = () => {
        if (
          typeof document !== "undefined" &&
          document.visibilityState === "visible"
        ) {
          runWithAndroidFocusRetries();
        }
      };
      const onUserGesture = () => {
        if (!pendingGestureCheckRef.current) return;
        if (webPermStateRef.current !== "granted") return;
        pendingGestureCheckRef.current = false;
        void checkClipboardForUrl({ userInitiated: true });
      };

      window.addEventListener("focus", onFocus);
      window.addEventListener("pointerdown", onUserGesture, { passive: true });
      window.addEventListener("keydown", onUserGesture, { passive: true });
      if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", onVisibilityChange);
      }

      let permStatusObj: PermissionStatus | null = null;
      const onPermChange = () => {
        if (!permStatusObj) return;
        webPermStateRef.current = permStatusObj.state;
        if (permStatusObj.state === "granted") {
          void checkClipboardForUrl();
        }
      };
      if (typeof navigator !== "undefined" && navigator.permissions?.query) {
        navigator.permissions
          .query({ name: "clipboard-read" as PermissionName })
          .then((status) => {
            if (disposed) return;
            permStatusObj = status;
            webPermStateRef.current = status.state;
            status.addEventListener("change", onPermChange);
          })
          .catch(() => {});
      }

      removeWebListeners = () => {
        window.removeEventListener("focus", onFocus);
        window.removeEventListener("pointerdown", onUserGesture);
        window.removeEventListener("keydown", onUserGesture);
        if (typeof document !== "undefined") {
          document.removeEventListener("visibilitychange", onVisibilityChange);
        }
        permStatusObj?.removeEventListener("change", onPermChange);
      };
    }

    return () => {
      disposed = true;
      clearRetries();
      subscription.remove();
      clipboardSub?.remove();
      removeWebListeners?.();
    };
  }, [checkClipboardForUrl]);

  const dismissDetectedClipboard = () => {
    if (detectedClipboard) {
      dismissedUrlsRef.current.add(detectedClipboard.url);
      dismissedUrlsRef.current.add(normalizeUrl(detectedClipboard.url));
      setDetectedClipboard(null);
    }
  };

  const dismissClipboardPrompt = () => {
    promptDismissedRef.current = true;
    setClipboardStatus("idle");
  };

  const markUrlProcessed = (url: string) => {
    dismissedUrlsRef.current.add(url);
    dismissedUrlsRef.current.add(normalizeUrl(url));
    if (detectedClipboardRef.current) {
      dismissedUrlsRef.current.add(detectedClipboardRef.current.url);
      dismissedUrlsRef.current.add(
        normalizeUrl(detectedClipboardRef.current.url)
      );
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
    clipboardStatus,
    dismissDetectedClipboard,
    dismissClipboardPrompt,
    markUrlProcessed,
    returnToPreviousApp,
    checkClipboardForUrl,
    requestClipboardCheck,
  };
}

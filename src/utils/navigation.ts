import type { Href } from "expo-router";

/**
 * Safely navigates back if there is a screen in history,
 * otherwise falls back to a default route (e.g. /home or /settings)
 * to prevent "The action 'GO_BACK' was not handled by any navigator" warnings.
 */
export function safeBack(
  router: {
    canGoBack: () => boolean;
    back: () => void;
    replace: (href: Href) => void;
  },
  fallback: Href = "/home"
) {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace(fallback);
  }
}

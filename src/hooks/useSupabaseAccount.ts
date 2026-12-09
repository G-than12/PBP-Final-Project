import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import * as Haptics from "expo-haptics";
import {
  SupabaseUserInfo,
  getCurrentSupabaseUser,
} from "../services/supabaseSync";
import { signOutAndClearLocalWorkspace } from "../services/cloudSyncCoordinator";
import { showNeoToast } from "../store/useToastStore";

/**
 * Shared Supabase account session loader and sign-out action for settings screens.
 */
export function useSupabaseAccount() {
  const [accountUser, setAccountUser] = useState<SupabaseUserInfo | null>(null);
  const [isCheckingAccount, setIsCheckingAccount] = useState(true);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getCurrentSupabaseUser()
        .then((u) => {
          if (active) setAccountUser(u);
        })
        .catch(() => {
          if (active) setAccountUser(null);
        })
        .finally(() => {
          if (active) setIsCheckingAccount(false);
        });

      return () => {
        active = false;
      };
    }, [])
  );

  const signOutAccount = useCallback(async () => {
    Haptics.selectionAsync();
    await signOutAndClearLocalWorkspace();
    setAccountUser(null);
    showNeoToast({
      message: "Berhasil keluar dari akun",
      tone: "info",
      durationMs: 2600,
    });
  }, []);

  return {
    accountUser,
    isCheckingAccount,
    signOutAccount,
  };
}

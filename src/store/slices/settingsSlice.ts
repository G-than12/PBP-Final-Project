import { syncNotificationEnabledState } from "../../utils/notificationManager";
import {
  DEFAULT_APP_SETTINGS,
  SettingsSlice,
  SimpanInSliceCreator,
  buildEmptyWorkspaceSlice,
} from "./types";

export const createSettingsSlice: SimpanInSliceCreator<SettingsSlice> = (
  set
) => ({
  isOnboarded: false,
  settings: { ...DEFAULT_APP_SETTINGS },
  sortOption: "title",

  setOnboarded: (val) => {
    set((state) => {
      if (val && !state.isOnboarded) {
        return {
          isOnboarded: true,
          cloudOwnerUserId: null,
          cloudProjectUrl: null,
          ...buildEmptyWorkspaceSlice(),
        };
      }
      return { isOnboarded: val };
    });
  },

  setDarkMode: (enabled) =>
    set((state) => ({
      settings: {
        ...state.settings,
        darkMode: enabled,
        settingsUpdatedAt: Date.now(),
      },
    })),

  setHomeTitle: (title) =>
    set((state) => ({
      settings: {
        ...state.settings,
        homeTitle: title,
        settingsUpdatedAt: Date.now(),
      },
    })),

  setCloudSync: (enabled) =>
    set((state) => ({
      settings: { ...state.settings, cloudSyncEnabled: enabled },
    })),

  setNotificationsEnabled: (enabled) => {
    syncNotificationEnabledState(enabled);
    set((state) => ({
      settings: {
        ...state.settings,
        notificationsEnabled: enabled,
        settingsUpdatedAt: Date.now(),
      },
    }));
  },

  setLastBackupDate: (isoDate) =>
    set((state) => ({
      settings: { ...state.settings, lastBackupDate: isoDate },
    })),

  setSortOption: (option) => set({ sortOption: option }),
});

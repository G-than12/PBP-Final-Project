import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import * as DocumentPicker from "expo-document-picker";
import { SYSTEM_COLLECTION, useSimpanInStore } from "../store/useSimpanInStore";
import { getErrorMessage } from "./errors";
import {
  BackupImportMode,
  ParsedBackupData,
  parseBackupJson,
} from "./backupMerge";

export type { BackupImportMode, ParsedBackupData };

export interface BackupResult {
  success: boolean;
  count: number;
  addedCount?: number;
  updatedCount?: number;
  skippedOlderCount?: number;
  mode?: BackupImportMode;
  error?: string;
}

export interface PickedBackupResult {
  canceled: boolean;
  data?: ParsedBackupData;
  error?: string;
}

export async function exportBackup(): Promise<boolean> {
  try {
    const store = useSimpanInStore.getState();
    const { collections, items, settings } = store;
    const exportedAt = new Date().toISOString();

    const backupData = {
      app: "SimpanIn",
      version: "2.0.0",
      architecture: "local-first",
      exportedAt,
      settings: {
        darkMode: settings.darkMode,
        homeTitle: settings.homeTitle,
        cloudSyncEnabled: settings.cloudSyncEnabled,
        autoExtractMetadata: settings.autoExtractMetadata,
        notificationsEnabled: settings.notificationsEnabled,
        lastBackupDate: exportedAt,
      },
      collections,
      items,
    };

    const dateStr = exportedAt.slice(0, 10);
    const fileName = `SimpanIn_Backup_${dateStr}.json`;
    const jsonString = JSON.stringify(backupData, null, 2);

    // Browser Web Environment Download
    if (Platform.OS === "web" && typeof window !== "undefined") {
      const blob = new Blob([jsonString], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore revoke failure
        }
      }, 1000);
      store.setLastBackupDate(exportedAt);
      return true;
    }

    // Native Mobile (iOS / Android)
    const targetDir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
    if (!targetDir) {
      throw new Error("Direktori penyimpanan lokal tidak tersedia.");
    }
    const filePath = `${targetDir}${fileName}`;

    await FileSystem.writeAsStringAsync(filePath, jsonString, {
      encoding: FileSystem.EncodingType.UTF8,
    });

    const isAvailable = await Sharing.isAvailableAsync();
    if (isAvailable) {
      await Sharing.shareAsync(filePath, {
        mimeType: "application/json",
        dialogTitle: "Ekspor Cadangan SimpanIn",
        UTI: "public.json",
      });
      store.setLastBackupDate(exportedAt);
      return true;
    } else {
      return false;
    }
  } catch (error) {
    console.error("Failed to export backup:", error);
    throw error;
  }
}

export async function pickBackupFile(): Promise<PickedBackupResult> {
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: "application/json",
      copyToCacheDirectory: true,
    });

    if (result.canceled || !result.assets || result.assets.length === 0) {
      return { canceled: true };
    }

    const MAX_BACKUP_FILE_BYTES = 10 * 1024 * 1024;
    const asset = result.assets[0];
    if (typeof asset.size === "number" && asset.size > MAX_BACKUP_FILE_BYTES) {
      return {
        canceled: false,
        error: "Ukuran berkas cadangan melebihi batas 10 MB.",
      };
    }

    let content = "";

    if (Platform.OS === "web" && asset.file) {
      content = await asset.file.text();
    } else if (Platform.OS === "web" && asset.uri) {
      const response = await fetch(asset.uri);
      content = await response.text();
    } else {
      content = await FileSystem.readAsStringAsync(asset.uri, {
        encoding: FileSystem.EncodingType.UTF8,
      });
    }

    if (content.length > MAX_BACKUP_FILE_BYTES) {
      return {
        canceled: false,
        error: "Ukuran berkas cadangan melebihi batas 10 MB.",
      };
    }

    const parsed = parseBackupJson(content, SYSTEM_COLLECTION);
    return { canceled: false, data: parsed };
  } catch (err: unknown) {
    console.error("Failed to pick or parse backup:", err);
    return {
      canceled: false,
      error: getErrorMessage(err, "Gagal membaca berkas cadangan"),
    };
  }
}

export function applyBackupImport(
  data: ParsedBackupData,
  mode: BackupImportMode = "merge"
): BackupResult {
  const summary = useSimpanInStore.getState().importDatabase({
    collections: data.collections,
    items: data.items,
    settings: data.settings,
    mode,
  });

  return {
    success: true,
    count: data.items.length,
    addedCount: summary.addedItemCount,
    updatedCount: summary.updatedItemCount,
    skippedOlderCount: summary.skippedOlderItemCount,
    mode: summary.mode,
  };
}

export async function importBackup(options?: {
  mode?: BackupImportMode;
}): Promise<BackupResult> {
  try {
    const picked = await pickBackupFile();
    if (picked.canceled) {
      return { success: false, count: 0 };
    }
    if (!picked.data) {
      return {
        success: false,
        count: 0,
        error: picked.error || "Gagal membaca berkas cadangan",
      };
    }

    return applyBackupImport(picked.data, options?.mode ?? "merge");
  } catch (err: unknown) {
    console.error("Failed to import backup:", err);
    return {
      success: false,
      count: 0,
      error: getErrorMessage(err, "Gagal membaca berkas cadangan"),
    };
  }
}

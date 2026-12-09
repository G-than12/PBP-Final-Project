import React, { useRef, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Modal,
  TouchableWithoutFeedback,
  Animated,
} from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import {
  Download,
  Upload,
  FolderTree,
  Bookmark,
  ShieldCheck,
  Clock,
  GitMerge,
  RefreshCw,
} from "lucide-react-native";
import { useSimpanInStore } from "../../src/store/useSimpanInStore";
import { THEME_LIGHT, THEME_DARK, NEO_SHADOW_LG } from "../../src/constants/theme";
import { NeoCard } from "../../src/components/ui/NeoCard";
import { NeoButton } from "../../src/components/ui/NeoButton";
import { NeoHeader } from "../../src/components/ui/NeoHeader";
import { ScreenEntrance } from "../../src/components/ui/ScreenEntrance";
import { useModalTransition } from "../../src/components/ui/useModalTransition";
import {
  SettingsSection,
  formatSettingsTimestamp,
  settingsSharedStyles,
} from "../../src/components/settings/SettingsShared";
import {
  BackupImportMode,
  BackupResult,
  ParsedBackupData,
  applyBackupImport,
  exportBackup,
  pickBackupFile,
} from "../../src/utils/backupManager";
import { safeBack } from "../../src/utils/navigation";
import { getErrorMessage } from "../../src/utils/errors";
import { showNeoToast } from "../../src/store/useToastStore";

export default function BackupScreen() {
  const router = useRouter();

  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  const collections = useSimpanInStore((state) => state.collections);
  const items = useSimpanInStore((state) => state.items);
  const lastBackupDate = useSimpanInStore(
    (state) => state.settings.lastBackupDate
  );

  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [pendingBackup, setPendingBackup] = useState<ParsedBackupData | null>(null);
  const cachedPendingRef = useRef<ParsedBackupData | null>(null);
  if (pendingBackup) {
    cachedPendingRef.current = pendingBackup;
  }

  const restoreModal = useModalTransition(Boolean(pendingBackup), {
    enterType: "spring",
    tension: 88,
    friction: 8,
    exitDurationMs: 180,
  });

  const handleExport = async () => {
    Haptics.selectionAsync();
    setIsExporting(true);
    try {
      const res = await exportBackup();
      if (res) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        showNeoToast({
          message: `Cadangan diekspor (${collections.length} koleksi, ${items.length} tautan)`,
          tone: "success",
          durationMs: 3600,
        });
      }
    } catch (err: unknown) {
      showNeoToast({
        message: getErrorMessage(err, "Gagal membuat berkas cadangan"),
        tone: "danger",
        durationMs: 3600,
      });
    } finally {
      setIsExporting(false);
    }
  };

  const announceImportSuccess = (res: BackupResult) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (res.mode === "replace") {
      showNeoToast({
        message: `Dipulihkan: ${res.count} tautan menggantikan data lokal`,
        tone: "success",
        durationMs: 3600,
      });
      return;
    }

    const added = res.addedCount ?? 0;
    const updated = res.updatedCount ?? 0;
    const kept = res.skippedOlderCount ?? 0;
    const parts = [`+${added} baru`, `${updated} diperbarui`];
    if (kept > 0) {
      parts.push(`${kept} lokal dipertahankan`);
    }
    showNeoToast({
      message: `Cadangan digabung: ${parts.join(", ")}`,
      tone: "success",
      durationMs: 3800,
    });
  };

  const handleImport = async () => {
    Haptics.selectionAsync();
    setIsImporting(true);
    try {
      const picked = await pickBackupFile();
      if (picked.canceled) {
        return;
      }
      if (!picked.data) {
        showNeoToast({
          message: picked.error || "Gagal membaca berkas cadangan",
          tone: "danger",
          durationMs: 3600,
        });
        return;
      }

      const hasExistingWorkspaceData =
        items.length > 0 || collections.some((c) => !c.isSystem);
      if (!hasExistingWorkspaceData) {
        const res = applyBackupImport(picked.data, "merge");
        announceImportSuccess(res);
        return;
      }

      setPendingBackup(picked.data);
    } catch (err: unknown) {
      showNeoToast({
        message: getErrorMessage(err, "Gagal memproses berkas cadangan"),
        tone: "danger",
        durationMs: 3600,
      });
    } finally {
      setIsImporting(false);
    }
  };

  const handleApplyMode = (mode: BackupImportMode) => {
    const target = pendingBackup || cachedPendingRef.current;
    setPendingBackup(null);
    if (!target) return;

    const res = applyBackupImport(target, mode);
    announceImportSuccess(res);
  };

  return (
    <SafeAreaView
      edges={["top"]}
      style={[settingsSharedStyles.container, { backgroundColor: theme.background }]}
    >
      <ScreenEntrance>
        <NeoHeader
          title="Cadangan & Pemulihan"
          onBack={() => safeBack(router, "/settings")}
        />

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={settingsSharedStyles.scrollContent}
        >
          <SettingsSection title="EKSPOR CADANGAN" theme={theme}>
            <NeoCard color={theme.card} style={settingsSharedStyles.cardBox}>
              <View style={styles.cardHeaderRow}>
                <View style={[styles.actionIconBox, { backgroundColor: "#F7CB54" }]}>
                  <Download size={22} color="#000000" />
                </View>
                <View style={styles.cardHeaderText}>
                  <Text style={[styles.cardTitle, { color: theme.text }]}>
                    Simpan Cadangan
                  </Text>
                  <Text style={[styles.cardSubtitle, { color: theme.textMuted }]}>
                    Simpan semua koleksi, link, dan catatan ke dalam satu file.
                  </Text>
                </View>
              </View>

              <View style={styles.badgeRow}>
                <View style={[styles.badgeItem, { backgroundColor: theme.cardSecondary }]}>
                  <FolderTree size={14} color={isDark ? "#F7CB54" : "#000000"} />
                  <Text style={[styles.badgeText, { color: theme.text }]}>
                    {collections.length} Koleksi
                  </Text>
                </View>
                <View style={[styles.badgeItem, { backgroundColor: theme.cardSecondary }]}>
                  <Bookmark size={14} color={isDark ? "#F7CB54" : "#000000"} />
                  <Text style={[styles.badgeText, { color: theme.text }]}>
                    {items.length} Tautan
                  </Text>
                </View>
              </View>

              <View
                style={[
                  styles.lastBackupRow,
                  { backgroundColor: theme.cardSecondary, borderColor: theme.border },
                ]}
              >
                <Clock size={14} color={theme.textMuted} />
                <Text style={[styles.lastBackupLabel, { color: theme.textMuted }]}>
                  Terakhir dicadangkan:
                </Text>
                <Text style={[styles.lastBackupValue, { color: theme.text }]}>
                  {formatSettingsTimestamp(lastBackupDate, { includeYear: true })}
                </Text>
              </View>

              <View style={styles.btnWrapper}>
                <NeoButton
                  variant="yellow"
                  onPress={handleExport}
                  disabled={isExporting}
                  icon={
                    isExporting ? (
                      <ActivityIndicator size="small" color="#000000" />
                    ) : (
                      <Download size={18} color="#000000" />
                    )
                  }
                >
                  {isExporting ? "Menyiapkan File..." : "Ekspor ke File JSON"}
                </NeoButton>
              </View>
            </NeoCard>
          </SettingsSection>

          <SettingsSection title="PULIHKAN DATA" theme={theme}>
            <NeoCard color={theme.card} style={settingsSharedStyles.cardBox}>
              <View style={styles.cardHeaderRow}>
                <View style={[styles.actionIconBox, { backgroundColor: "#8FC9FF" }]}>
                  <Upload size={22} color="#000000" />
                </View>
                <View style={styles.cardHeaderText}>
                  <Text style={[styles.cardTitle, { color: theme.text }]}>
                    Pulihkan dari File
                  </Text>
                  <Text style={[styles.cardSubtitle, { color: theme.textMuted }]}>
                    Pilih file .json cadangan SimpanIn dari HP kamu.
                  </Text>
                </View>
              </View>

              <View style={[styles.infoBanner, { backgroundColor: "#E9F5FE" }]}>
                <ShieldCheck size={18} color="#0284C7" />
                <Text style={styles.infoBannerText}>
                  Data baru akan otomatis digabungkan tanpa menghapus link yang sudah ada.
                </Text>
              </View>

              <View style={styles.btnWrapper}>
                <NeoButton
                  variant="secondary"
                  onPress={handleImport}
                  disabled={isImporting}
                  icon={
                    isImporting ? (
                      <ActivityIndicator size="small" color="#000000" />
                    ) : (
                      <Upload size={18} color="#000000" />
                    )
                  }
                >
                  {isImporting ? "Membaca File..." : "Pilih File Cadangan"}
                </NeoButton>
              </View>
            </NeoCard>
          </SettingsSection>

          <SettingsSection title="STRUKTUR DATA CADANGAN" theme={theme}>
            <NeoCard color={theme.cardSecondary} style={styles.codeCard}>
              <Text style={[styles.codeText, { color: theme.text }]}>
                {`{\n  "app": "SimpanIn",\n  "version": "2.0.0",\n  "collections": [ ... ],\n  "items": [ ... ],\n  "exportedAt": "2026-11-10T..."\n}`}
              </Text>
            </NeoCard>
          </SettingsSection>

          <Text style={[settingsSharedStyles.footerNote, { color: theme.textMuted }]}>
            File cadangan berbentuk .json terbuka sehingga kamu bisa membukanya kapan saja tanpa terkunci layanan tertentu.
          </Text>
        </ScrollView>
      </ScreenEntrance>

      {restoreModal.isRendered && cachedPendingRef.current ? (
        <Modal
          visible={restoreModal.isRendered}
          transparent
          animationType="none"
          onRequestClose={() => setPendingBackup(null)}
        >
          <Animated.View
            pointerEvents={pendingBackup ? "auto" : "none"}
            style={[styles.modalOverlay, { opacity: restoreModal.progress }]}
          >
            <TouchableWithoutFeedback onPress={() => setPendingBackup(null)}>
              <View style={StyleSheet.absoluteFill} />
            </TouchableWithoutFeedback>

            <Animated.View
              style={[
                styles.modalBox,
                NEO_SHADOW_LG,
                {
                  backgroundColor: theme.surface,
                  borderColor: isDark ? "#4A4640" : "#000000",
                  transform: [
                    {
                      scale: restoreModal.progress.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0.9, 1],
                      }),
                    },
                  ],
                },
              ]}
            >
              <Text style={[styles.modalTitle, { color: theme.text }]}>
                Pilih Cara Pemulihan
              </Text>
              <Text style={[styles.modalSubtitle, { color: theme.textMuted }]}>
                Ditemukan {cachedPendingRef.current.collections.length} koleksi dan{" "}
                {cachedPendingRef.current.items.length} tautan
                {cachedPendingRef.current.exportedAt
                  ? ` (ekspor ${formatSettingsTimestamp(
                      cachedPendingRef.current.exportedAt,
                      { includeYear: true }
                    )})`
                  : ""}
                .
              </Text>

              <TouchableOpacity
                activeOpacity={0.88}
                onPress={() => handleApplyMode("merge")}
                style={[
                  styles.modeOptionBtn,
                  {
                    backgroundColor: "#F7CB54",
                    borderColor: "#000000",
                  },
                ]}
              >
                <GitMerge size={18} color="#000000" />
                <View style={styles.modeOptionTextCol}>
                  <Text style={styles.modeOptionTitleDark}>
                    Gabung Data (Disarankan)
                  </Text>
                  <Text style={styles.modeOptionDescDark}>
                    Gabung berdasarkan perubahan terbaru tanpa menghapus data saat ini.
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.88}
                onPress={() => handleApplyMode("replace")}
                style={[
                  styles.modeOptionBtn,
                  {
                    backgroundColor: isDark ? "#2C2222" : "#FFF1F0",
                    borderColor: "#EF4444",
                  },
                ]}
              >
                <RefreshCw size={18} color="#EF4444" />
                <View style={styles.modeOptionTextCol}>
                  <Text style={[styles.modeOptionTitle, { color: "#EF4444" }]}>
                    Timpa Semua Data
                  </Text>
                  <Text style={[styles.modeOptionDesc, { color: theme.textMuted }]}>
                    Ganti seluruh koleksi & tautan saat ini dengan isi cadangan.
                  </Text>
                </View>
              </TouchableOpacity>

              <NeoButton
                variant="secondary"
                onPress={() => setPendingBackup(null)}
                style={styles.modalCancelBtn}
              >
                Batal
              </NeoButton>
            </Animated.View>
          </Animated.View>
        </Modal>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  actionIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
  },
  cardHeaderText: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "800",
  },
  cardSubtitle: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },
  badgeRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
    marginBottom: 6,
  },
  badgeItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: "#000000",
  },
  badgeText: {
    fontSize: 12,
    fontWeight: "700",
  },
  btnWrapper: {
    marginTop: 14,
  },
  infoBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: "#0284C7",
    marginTop: 14,
  },
  infoBannerText: {
    flex: 1,
    fontSize: 12,
    color: "#0369A1",
    lineHeight: 16,
    fontWeight: "600",
  },
  codeCard: {
    padding: 14,
  },
  codeText: {
    fontFamily: "monospace",
    fontSize: 12,
    lineHeight: 18,
  },
  lastBackupRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  lastBackupLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
  lastBackupValue: {
    fontSize: 12,
    fontWeight: "800",
    marginLeft: "auto",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalBox: {
    width: "100%",
    maxWidth: 410,
    borderRadius: 20,
    borderWidth: 2.5,
    padding: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "900",
    marginBottom: 6,
  },
  modalSubtitle: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 16,
    fontWeight: "600",
  },
  modeOptionBtn: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 2,
    marginBottom: 10,
  },
  modeOptionTextCol: {
    flex: 1,
  },
  modeOptionTitleDark: {
    fontSize: 14,
    fontWeight: "900",
    color: "#000000",
  },
  modeOptionDescDark: {
    fontSize: 12,
    lineHeight: 16,
    color: "#282522",
    marginTop: 2,
    fontWeight: "600",
  },
  modeOptionTitle: {
    fontSize: 14,
    fontWeight: "900",
  },
  modeOptionDesc: {
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
    fontWeight: "500",
  },
  modalCancelBtn: {
    marginTop: 6,
  },
});

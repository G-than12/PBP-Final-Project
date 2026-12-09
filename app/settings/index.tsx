import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Switch,
} from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import {
  Sparkles,
  Cloud,
  HardDriveDownload,
  BookOpen,
  RotateCcw,
  Sun,
  Moon,
  FolderTree,
  Bookmark,
  CheckCircle,
  Pin,
  Compass,
  Bell,
  UserCheck,
  LogIn,
  LogOut,
} from "lucide-react-native";
import { useSimpanInStore } from "../../src/store/useSimpanInStore";
import { THEME_LIGHT, THEME_DARK } from "../../src/constants/theme";
import { NeoCard } from "../../src/components/ui/NeoCard";
import { NeoHeader } from "../../src/components/ui/NeoHeader";
import { SimpanInMascot } from "../../src/components/ui/SimpanInMascot";
import { NeoConfirmModal } from "../../src/components/ui/NeoConfirmModal";
import { ScreenEntrance } from "../../src/components/ui/ScreenEntrance";
import { safeBack } from "../../src/utils/navigation";
import { showNeoToast } from "../../src/store/useToastStore";
import { useCollectionStats } from "../../src/hooks/useCollectionStats";
import { useSupabaseAccount } from "../../src/hooks/useSupabaseAccount";
import {
  SettingsRowCard,
  SettingsSection,
  SignOutConfirmModal,
  formatSettingsTimestamp,
  settingsSharedStyles,
} from "../../src/components/settings/SettingsShared";
import {
  requestNotificationPermission,
  cancelAllReminders,
  scheduleUnreviewedReminder,
} from "../../src/utils/notificationManager";
import { rescheduleUpcomingDeadlineNotifications } from "../../src/services/cloudSyncCoordinator";

export default function SettingsMainScreen() {
  const router = useRouter();

  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const setDarkMode = useSimpanInStore((state) => state.setDarkMode);
  const cloudSyncEnabled = useSimpanInStore(
    (state) => state.settings.cloudSyncEnabled
  );
  const notificationsEnabled = useSimpanInStore(
    (state) => state.settings.notificationsEnabled
  );
  const lastBackupDate = useSimpanInStore(
    (state) => state.settings.lastBackupDate
  );
  const setNotificationsEnabled = useSimpanInStore(
    (state) => state.setNotificationsEnabled
  );
  const clearAllLocalReminderIds = useSimpanInStore(
    (state) => state.clearAllLocalReminderIds
  );
  const pendingSyncQueue = useSimpanInStore((state) => state.pendingSyncQueue);
  const resetToCleanDatabase = useSimpanInStore(
    (state) => state.resetToCleanDatabase
  );
  const loadSampleDemoData = useSimpanInStore(
    (state) => state.loadSampleDemoData
  );

  const stats = useCollectionStats();
  const { accountUser, isCheckingAccount, signOutAccount } =
    useSupabaseAccount();

  const isDevEnvironment = typeof __DEV__ !== "undefined" && __DEV__;
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showDemoConfirm, setShowDemoConfirm] = useState(false);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [devToolsUnlocked, setDevToolsUnlocked] = useState(isDevEnvironment);
  const [versionTapCount, setVersionTapCount] = useState(0);

  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  const handleConfirmSignOutAccount = useCallback(async () => {
    setShowSignOutConfirm(false);
    await signOutAccount();
  }, [signOutAccount]);

  const handleToggleDarkMode = useCallback(
    (val: boolean) => {
      Haptics.selectionAsync();
      setDarkMode(val);
    },
    [setDarkMode]
  );

  const handleToggleNotifications = useCallback(
    async (val: boolean) => {
      Haptics.selectionAsync();
      if (val) {
        const granted = await requestNotificationPermission();
        if (granted) {
          setNotificationsEnabled(true);
          rescheduleUpcomingDeadlineNotifications({
            promptPermission: false,
          }).catch(() => {});
          if (stats.unreviewedCount > 0) {
            scheduleUnreviewedReminder(stats.unreviewedCount, {
              enabled: true,
              promptPermission: false,
            }).catch(() => {});
          }
          showNeoToast({
            message: "Notifikasi pengingat diaktifkan",
            tone: "success",
            durationMs: 2800,
          });
        } else {
          showNeoToast({
            message: "Aktifkan izin notifikasi di pengaturan perangkat",
            tone: "warning",
            durationMs: 3600,
          });
        }
      } else {
        setNotificationsEnabled(false);
        await cancelAllReminders();
        clearAllLocalReminderIds();
      }
    },
    [
      setNotificationsEnabled,
      clearAllLocalReminderIds,
      stats.unreviewedCount,
    ]
  );

  const handleConfirmReset = useCallback(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    resetToCleanDatabase();
    setShowResetConfirm(false);
    showNeoToast({
      message: "Semua data dibersihkan, tersisa koleksi 'Utama'",
      tone: "info",
      durationMs: 3200,
    });
  }, [resetToCleanDatabase]);

  const handleConfirmLoadDemo = useCallback(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    loadSampleDemoData();
    setShowDemoConfirm(false);
    showNeoToast({
      message: "Data demo (Resep, Ide Rumah, Liburan) dimuat",
      tone: "success",
      durationMs: 3200,
    });
  }, [loadSampleDemoData]);

  const handleVersionTap = useCallback(() => {
    if (devToolsUnlocked) return;
    const nextCount = versionTapCount + 1;
    if (nextCount >= 5) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setDevToolsUnlocked(true);
      setVersionTapCount(0);
      showNeoToast({
        message: "Mode Pengembang & Data Contoh diaktifkan",
        tone: "info",
        durationMs: 2600,
      });
    } else {
      Haptics.selectionAsync();
      setVersionTapCount(nextCount);
    }
  }, [devToolsUnlocked, versionTapCount]);

  const backupSubtitle = lastBackupDate
    ? (() => {
        const formatted = formatSettingsTimestamp(lastBackupDate, {
          fallback: "",
        });
        return formatted
          ? `Terakhir: ${formatted}`
          : "Ekspor dan impor data format JSON";
      })()
    : "Ekspor dan impor data format JSON";

  const statSummaryItems = [
    { icon: Bookmark, value: stats.totalItems, label: "Tautan" },
    { icon: FolderTree, value: stats.totalCollections, label: "Koleksi" },
    { icon: Pin, value: stats.pinnedCount, label: "Semat" },
    { icon: CheckCircle, value: stats.reviewedCount, label: "Ditinjau" },
  ];

  return (
    <SafeAreaView
      edges={["top"]}
      style={[
        settingsSharedStyles.container,
        { backgroundColor: theme.background },
      ]}
    >
      <ScreenEntrance>
        <NeoHeader
          title="Pengaturan"
          onBack={() => safeBack(router, "/home")}
        />

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={settingsSharedStyles.scrollContent}
        >
          {/* App Identity Banner */}
          <NeoCard color="#F7CB54" style={styles.bannerCard}>
            <View style={styles.bannerContent}>
              <View style={styles.bannerIconBadge}>
                <SimpanInMascot small size={32} />
              </View>
              <View style={styles.bannerTextContainer}>
                <Text style={styles.bannerTitle}>SimpanIn</Text>
                <Text style={styles.bannerSubtitle}>
                  Ruang simpan personal yang rapi, privat, dan bebas distraksi.
                </Text>
              </View>
            </View>
          </NeoCard>

          <SettingsSection title="AKUN SIMPANIN" theme={theme}>
            {accountUser ? (
              <SettingsRowCard
                icon={<UserCheck size={20} color="#000000" />}
                iconBg="#A6E3D1"
                title={accountUser.email}
                subtitle="Akun cloud terhubung"
                theme={theme}
                emailTitle
                rightSlot={
                  <TouchableOpacity
                    onPress={() => {
                      Haptics.selectionAsync();
                      setShowSignOutConfirm(true);
                    }}
                    style={[
                      styles.accountLogoutBtn,
                      { borderColor: isDark ? "#4A4640" : "#000000" },
                    ]}
                  >
                    <LogOut size={14} color="#EF4444" />
                    <Text style={styles.accountLogoutText}>Keluar</Text>
                  </TouchableOpacity>
                }
              />
            ) : isCheckingAccount ? (
              <SettingsRowCard
                icon={<UserCheck size={20} color="#000000" />}
                iconBg="#E5E7EB"
                title="Memeriksa akun..."
                subtitle="Memuat status sesi cloud"
                theme={theme}
              />
            ) : (
              <SettingsRowCard
                icon={<LogIn size={20} color="#000000" />}
                iconBg="#8FC9FF"
                title="Masuk / Daftar Akun"
                subtitle="Simpan & sinkronkan koleksimu ke cloud"
                theme={theme}
                showChevron
                onPress={() => router.push("/auth")}
              />
            )}
          </SettingsSection>

          <SettingsSection title="RINGKASAN RUANG KERJA" theme={theme}>
            <NeoCard color={theme.card} style={styles.statsCard}>
              <View style={styles.statsRow}>
                {statSummaryItems.map((entry, idx) => {
                  const StatIcon = entry.icon;
                  return (
                    <React.Fragment key={entry.label}>
                      {idx > 0 && (
                        <View
                          style={[
                            styles.statDivider,
                            { backgroundColor: theme.border },
                          ]}
                        />
                      )}
                      <View style={styles.statCol}>
                        <StatIcon
                          size={18}
                          color={isDark ? "#F7CB54" : "#000000"}
                        />
                        <Text style={[styles.statValue, { color: theme.text }]}>
                          {entry.value}
                        </Text>
                        <Text
                          style={[
                            styles.statLabel,
                            { color: theme.textMuted },
                          ]}
                        >
                          {entry.label}
                        </Text>
                      </View>
                    </React.Fragment>
                  );
                })}
              </View>
            </NeoCard>
          </SettingsSection>

          <SettingsSection title="TAMPILAN & PREFERENSI" theme={theme}>
            <SettingsRowCard
              icon={
                isDark ? (
                  <Moon size={20} color="#F7CB54" />
                ) : (
                  <Sun size={20} color="#000000" />
                )
              }
              iconBg={isDark ? "#4B443B" : "#FFE7A3"}
              title="Mode Gelap"
              subtitle={
                isDark ? "Tema gelap kontras" : "Tema terang neobrutalisme"
              }
              theme={theme}
              rightSlot={
                <Switch
                  value={isDark}
                  onValueChange={handleToggleDarkMode}
                  trackColor={{ false: "#E5E1D8", true: "#F7CB54" }}
                  thumbColor={isDark ? "#000000" : "#FFFFFF"}
                />
              }
            />

            <SettingsRowCard
              icon={
                <Bell
                  size={20}
                  color={
                    notificationsEnabled
                      ? "#000000"
                      : isDark
                      ? "#F7CB54"
                      : "#000000"
                  }
                />
              }
              iconBg={
                notificationsEnabled
                  ? "#F7CB54"
                  : isDark
                  ? "#4B443B"
                  : "#F5F0E8"
              }
              title="Pengingat Simpanan"
              subtitle={
                notificationsEnabled
                  ? "Ingatkan saat simpanan menumpuk"
                  : "Mati"
              }
              theme={theme}
              rightSlot={
                <Switch
                  value={notificationsEnabled}
                  onValueChange={handleToggleNotifications}
                  trackColor={{ false: "#E5E1D8", true: "#F7CB54" }}
                  thumbColor={notificationsEnabled ? "#000000" : "#FFFFFF"}
                />
              }
            />
          </SettingsSection>

          <SettingsSection title="SISTEM & PENYIMPANAN" theme={theme}>
            <SettingsRowCard
              icon={<Cloud size={20} color="#000000" />}
              iconBg={cloudSyncEnabled ? "#A6E3D1" : "#8FC9FF"}
              title="Sinkronisasi Cloud"
              subtitle={
                cloudSyncEnabled ? "Aktif" : "Offline · Data tersimpan di HP"
              }
              theme={theme}
              showChevron
              onPress={() => router.push("/settings/cloud-sync")}
            />

            <SettingsRowCard
              icon={<HardDriveDownload size={20} color="#000000" />}
              iconBg="#D0B7FF"
              title="Cadangan & Pemulihan"
              subtitle={backupSubtitle}
              theme={theme}
              showChevron
              onPress={() => router.push("/settings/backup")}
            />

            <SettingsRowCard
              icon={<BookOpen size={20} color="#000000" />}
              iconBg="#FFB8D2"
              title="Cara Simpan Link"
              subtitle="Panduan simpan dari Instagram, TikTok, dan web"
              theme={theme}
              showChevron
              onPress={() => router.push("/settings/guide")}
            />

            <SettingsRowCard
              icon={<Compass size={20} color="#000000" />}
              iconBg="#F7CB54"
              title="Tur Aplikasi"
              subtitle="Lihat kembali simulasi fitur SimpanIn"
              theme={theme}
              showChevron
              onPress={() => router.push("/onboarding")}
            />
          </SettingsSection>

          <SettingsSection title="MANAJEMEN DATA" theme={theme}>
            <SettingsRowCard
              icon={<RotateCcw size={20} color="#FFFFFF" />}
              iconBg="#EF4444"
              title="Hapus Semua Data"
              subtitle="Kosongkan semua link dan koleksi"
              theme={theme}
              cardColor={isDark ? "#3A1B1B" : "#FEE2E2"}
              titleColor={theme.danger}
              chevronColor={theme.danger}
              showChevron
              onPress={() => setShowResetConfirm(true)}
            />
          </SettingsSection>

          {devToolsUnlocked && (
            <SettingsSection title="PENGEMBANG & DEMO" theme={theme}>
              <SettingsRowCard
                icon={<Sparkles size={20} color="#000000" />}
                iconBg="#FFE7A3"
                title="Muat Data Contoh"
                subtitle="Isi koleksi & link contoh untuk pengujian"
                theme={theme}
                showChevron
                onPress={() => setShowDemoConfirm(true)}
              />
            </SettingsSection>
          )}

          {/* Footer Brand */}
          <View style={styles.footerContainer}>
            <SimpanInMascot size={64} />
            <Text style={[styles.appName, { color: theme.text }]}>
              SimpanIn
            </Text>
            <Text style={[styles.appTagline, { color: theme.textMuted }]}>
              Simpan sekali. Temukan kapan saja.
            </Text>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={handleVersionTap}
              accessibilityRole="button"
              accessibilityLabel="Versi aplikasi SimpanIn 2.0.0"
            >
              <Text
                style={[styles.versionLabel, { color: theme.textSecondary }]}
              >
                Versi 2.0.0 (Local-First Architecture)
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </ScreenEntrance>

      <NeoConfirmModal
        visible={showResetConfirm}
        title="Hapus semua data?"
        message="Semua link dan koleksi kustom akan dihapus permanen. Folder 'Utama' akan dikosongkan."
        confirmText="Hapus Semua"
        cancelText="Batal"
        isDestructive
        onConfirm={handleConfirmReset}
        onCancel={() => setShowResetConfirm(false)}
      />

      <NeoConfirmModal
        visible={showDemoConfirm}
        title="Muat data contoh?"
        message="Aplikasi akan menambahkan koleksi contoh (Resep, Rumah, Liburan) beserta link sampel untuk dicoba."
        confirmText="Muat Data"
        cancelText="Batal"
        onConfirm={handleConfirmLoadDemo}
        onCancel={() => setShowDemoConfirm(false)}
      />

      <SignOutConfirmModal
        visible={showSignOutConfirm}
        pendingCount={pendingSyncQueue.length}
        onConfirm={handleConfirmSignOutAccount}
        onCancel={() => setShowSignOutConfirm(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  bannerCard: {
    marginBottom: 20,
    padding: 14,
  },
  bannerContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  bannerIconBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#FFFFFF",
    borderWidth: 2,
    borderColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
  },
  bannerTextContainer: {
    flex: 1,
  },
  bannerTitle: {
    fontSize: 15,
    fontWeight: "900",
    color: "#000000",
  },
  bannerSubtitle: {
    fontSize: 12,
    fontWeight: "600",
    color: "#333333",
    marginTop: 2,
    lineHeight: 16,
  },
  statsCard: {
    paddingVertical: 14,
    paddingHorizontal: 12,
  },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
  },
  statCol: {
    alignItems: "center",
    flex: 1,
  },
  statValue: {
    fontSize: 18,
    fontWeight: "900",
    marginTop: 4,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: "700",
    marginTop: 2,
  },
  statDivider: {
    width: 1.5,
    height: 32,
  },
  accountLogoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1.8,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  accountLogoutText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#EF4444",
  },
  footerContainer: {
    alignItems: "center",
    marginTop: 20,
    marginBottom: 20,
  },
  appName: {
    fontSize: 18,
    fontWeight: "900",
    marginTop: 8,
    letterSpacing: -0.3,
  },
  appTagline: {
    fontSize: 13,
    fontWeight: "600",
    marginTop: 2,
  },
  versionLabel: {
    fontSize: 11,
    fontWeight: "500",
    marginTop: 6,
  },
});

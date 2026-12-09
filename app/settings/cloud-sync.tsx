import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Switch,
  ActivityIndicator,
} from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import {
  Cloud,
  CloudOff,
  RefreshCw,
  LogOut,
  UserCheck,
} from "lucide-react-native";
import { useSimpanInStore } from "../../src/store/useSimpanInStore";
import { THEME_LIGHT, THEME_DARK } from "../../src/constants/theme";
import { NeoCard } from "../../src/components/ui/NeoCard";
import { NeoButton } from "../../src/components/ui/NeoButton";
import { NeoHeader } from "../../src/components/ui/NeoHeader";
import { ScreenEntrance } from "../../src/components/ui/ScreenEntrance";
import { safeBack } from "../../src/utils/navigation";
import { getErrorMessage } from "../../src/utils/errors";
import { showNeoToast } from "../../src/store/useToastStore";
import { getConfiguredSupabaseUrl, isSupabaseConfigured } from "../../src/lib/supabase";
import { runFullCloudSync } from "../../src/services/cloudSyncCoordinator";
import { useSupabaseAccount } from "../../src/hooks/useSupabaseAccount";
import {
  SettingsSection,
  SignOutConfirmModal,
  formatSettingsTimestamp,
  settingsSharedStyles,
} from "../../src/components/settings/SettingsShared";

export default function CloudSyncScreen() {
  const router = useRouter();

  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  const settings = useSimpanInStore((state) => state.settings);
  const cloudSyncEnabled = settings.cloudSyncEnabled;
  const setCloudSync = useSimpanInStore((state) => state.setCloudSync);
  const pendingSyncQueue = useSimpanInStore((state) => state.pendingSyncQueue);
  const prepareWorkspaceForAuthenticatedUser = useSimpanInStore(
    (state) => state.prepareWorkspaceForAuthenticatedUser
  );

  const { accountUser: user, signOutAccount } = useSupabaseAccount();
  const [isSyncing, setIsSyncing] = useState(false);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);

  const lastSyncTime = formatSettingsTimestamp(settings.lastCloudSyncAt);
  const latestQueueError =
    pendingSyncQueue.find((m) => Boolean(m.lastError))?.lastError || null;

  const runFullSync = useCallback(async () => {
    setIsSyncing(true);
    try {
      const merged = await runFullCloudSync({ enableCloudSync: true });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showNeoToast({
        message: `Tersinkron ke cloud (${merged.collectionsCount} koleksi, ${merged.itemsCount} tautan)`,
        tone: "success",
        durationMs: 3400,
      });
    } catch (err: unknown) {
      showNeoToast({
        message: getErrorMessage(err, "Gagal sinkronisasi, periksa koneksi internet"),
        tone: "danger",
        durationMs: 3600,
      });
    } finally {
      setIsSyncing(false);
    }
  }, []);

  const handleConfirmSignOut = useCallback(async () => {
    setShowSignOutConfirm(false);
    await signOutAccount();
  }, [signOutAccount]);

  const handleToggleSync = (val: boolean) => {
    Haptics.selectionAsync();
    if (val && !user) {
      showNeoToast({
        message: "Masuk ke akun SimpanIn dulu untuk menyalakan sync",
        tone: "warning",
        durationMs: 3200,
      });
      return;
    }
    if (val && user) {
      prepareWorkspaceForAuthenticatedUser(user.id, getConfiguredSupabaseUrl());
    }
    setCloudSync(val);
    if (val && user) {
      runFullSync();
    }
  };

  const handleManualSync = () => {
    if (!isSupabaseConfigured) {
      showNeoToast({
        message: "Konfigurasi cloud (.env) belum diisi",
        tone: "warning",
        durationMs: 3200,
      });
      return;
    }
    if (!user) {
      showNeoToast({
        message: "Masuk ke akun SimpanIn terlebih dahulu",
        tone: "warning",
        durationMs: 3200,
      });
      return;
    }
    if (!cloudSyncEnabled) {
      setCloudSync(true);
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    runFullSync();
  };

  return (
    <SafeAreaView
      edges={["top"]}
      style={[settingsSharedStyles.container, { backgroundColor: theme.background }]}
    >
      <ScreenEntrance>
        <NeoHeader
          title="Sinkronisasi Cloud"
          onBack={() => safeBack(router, "/settings")}
        />

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={settingsSharedStyles.scrollContent}
        >
          {/* Hero Concept Card */}
          <NeoCard
            color={cloudSyncEnabled ? "#A6E3D1" : "#FFE7A3"}
            style={styles.heroCard}
          >
            <View style={styles.heroRow}>
              <View style={styles.heroIconCircle}>
                {cloudSyncEnabled ? (
                  <Cloud size={28} color="#000000" strokeWidth={2.2} />
                ) : (
                  <CloudOff size={28} color="#000000" strokeWidth={2.2} />
                )}
              </View>
              <View style={styles.heroTextCol}>
                <Text style={styles.heroTitle}>
                  {cloudSyncEnabled
                    ? "Sinkronisasi Aktif"
                    : "Offline & Aman di HP"}
                </Text>
                <Text style={styles.heroSubtitle}>
                  {cloudSyncEnabled
                    ? "Data disinkronkan secara aman."
                    : "Semua koleksi dan link tersimpan di memorimu tanpa perlu internet."}
                </Text>
              </View>
            </View>
          </NeoCard>

          <SettingsSection title="AKUN SIMPANIN" theme={theme}>
            {!isSupabaseConfigured ? (
              <NeoCard color={theme.card} style={settingsSharedStyles.cardBox}>
                <Text style={[styles.toggleTitle, { color: theme.text }]}>
                  Konfigurasi Cloud Diperlukan
                </Text>
                <Text
                  style={[
                    styles.toggleSubtitle,
                    { color: theme.textMuted, marginTop: 4 },
                  ]}
                >
                  Tambahkan konfigurasi cloud di file .env untuk mengaktifkan login & sinkronisasi antar perangkat.
                </Text>
              </NeoCard>
            ) : user ? (
              <NeoCard color={theme.card} style={settingsSharedStyles.cardBox}>
                <View style={styles.accountRow}>
                  <View style={styles.accountBadge}>
                    <UserCheck size={18} color="#000000" />
                  </View>
                  <View style={styles.toggleLeft}>
                    <Text style={[styles.toggleTitle, { color: theme.text }]}>
                      Terhubung ke Cloud
                    </Text>
                    <Text
                      style={[styles.toggleSubtitle, { color: theme.textMuted }]}
                      numberOfLines={1}
                    >
                      {user.email}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => {
                      Haptics.selectionAsync();
                      setShowSignOutConfirm(true);
                    }}
                    style={[
                      styles.logoutBtn,
                      { borderColor: isDark ? "#4A4640" : "#000000" },
                    ]}
                  >
                    <LogOut size={15} color="#EF4444" />
                    <Text style={styles.logoutBtnText}>Keluar</Text>
                  </TouchableOpacity>
                </View>
              </NeoCard>
            ) : (
              <NeoCard color={theme.card} style={settingsSharedStyles.cardBox}>
                <Text style={[styles.toggleTitle, { color: theme.text }]}>
                  Belum Masuk ke Akun
                </Text>
                <Text
                  style={[
                    styles.toggleSubtitle,
                    { color: theme.textMuted, marginTop: 4, marginBottom: 14 },
                  ]}
                >
                  Masuk atau daftar akun SimpanIn untuk menyinkronkan koleksi dan link kamu ke cloud.
                </Text>
                <NeoButton
                  variant="primary"
                  onPress={() => {
                    Haptics.selectionAsync();
                    router.push("/auth");
                  }}
                >
                  Masuk / Daftar Akun →
                </NeoButton>
              </NeoCard>
            )}
          </SettingsSection>

          <SettingsSection title="PENGATURAN KONEKSI" theme={theme}>
            <NeoCard color={theme.card} style={settingsSharedStyles.cardBox}>
              <View style={styles.toggleRow}>
                <View style={styles.toggleLeft}>
                  <Text style={[styles.toggleTitle, { color: theme.text }]}>
                    Aktifkan Sinkronisasi Cloud
                  </Text>
                  <Text style={[styles.toggleSubtitle, { color: theme.textMuted }]}>
                    Cadangkan data secara otomatis saat terhubung ke internet
                  </Text>
                </View>
                <Switch
                  value={cloudSyncEnabled}
                  onValueChange={handleToggleSync}
                  trackColor={{ false: "#E5E1D8", true: "#A6E3D1" }}
                  thumbColor={cloudSyncEnabled ? "#000000" : "#FFFFFF"}
                />
              </View>

              <View style={[styles.divider, { backgroundColor: theme.border }]} />

              <View style={styles.statusRow}>
                <Text style={[styles.statusLabel, { color: theme.textMuted }]}>
                  Terakhir disinkronkan
                </Text>
                <Text style={[styles.statusValue, { color: theme.text }]}>
                  {lastSyncTime}
                </Text>
              </View>

              <View style={styles.statusRow}>
                <Text style={[styles.statusLabel, { color: theme.textMuted }]}>
                  Antrean offline
                </Text>
                <Text
                  style={[
                    styles.statusValue,
                    {
                      color:
                        pendingSyncQueue.length > 0
                          ? isDark
                            ? "#F4C430"
                            : "#9A6700"
                          : theme.text,
                    },
                  ]}
                >
                  {pendingSyncQueue.length > 0
                    ? `${pendingSyncQueue.length} menunggu retry`
                    : "Bersih"}
                </Text>
              </View>

              {latestQueueError && pendingSyncQueue.length > 0 && (
                <Text
                  style={[styles.queueErrorNote, { color: "#EF4444" }]}
                  numberOfLines={2}
                >
                  Catatan terakhir: {latestQueueError}
                </Text>
              )}

              <View style={styles.syncBtnContainer}>
                <NeoButton
                  variant="yellow"
                  onPress={handleManualSync}
                  disabled={isSyncing}
                  icon={
                    isSyncing ? (
                      <ActivityIndicator size="small" color="#000000" />
                    ) : (
                      <RefreshCw size={18} color="#000000" />
                    )
                  }
                >
                  {isSyncing ? "Menyelaraskan..." : "Sinkronkan Sekarang"}
                </NeoButton>
              </View>
            </NeoCard>
          </SettingsSection>

          <Text style={[settingsSharedStyles.footerNote, { color: theme.textMuted }]}>
            Data selalu disimpan lebih dulu di perangkat agar tetap cepat dibuka saat offline, lalu disinkronkan saat internet tersedia.
          </Text>
        </ScrollView>
      </ScreenEntrance>

      <SignOutConfirmModal
        visible={showSignOutConfirm}
        pendingCount={pendingSyncQueue.length}
        onConfirm={handleConfirmSignOut}
        onCancel={() => setShowSignOutConfirm(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    padding: 16,
    marginBottom: 20,
  },
  heroRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  heroIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#FFFFFF",
    borderWidth: 2,
    borderColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
  },
  heroTextCol: {
    flex: 1,
  },
  heroTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: "#000000",
  },
  heroSubtitle: {
    fontSize: 12,
    fontWeight: "600",
    color: "#2B2927",
    marginTop: 4,
    lineHeight: 16,
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  toggleLeft: {
    flex: 1,
    paddingRight: 12,
  },
  toggleTitle: {
    fontSize: 15,
    fontWeight: "800",
  },
  toggleSubtitle: {
    fontSize: 12,
    marginTop: 3,
  },
  divider: {
    height: 1.5,
    marginVertical: 14,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  statusLabel: {
    fontSize: 13,
    fontWeight: "600",
  },
  statusValue: {
    fontSize: 13,
    fontWeight: "800",
  },
  syncBtnContainer: {
    marginTop: 4,
  },
  queueErrorNote: {
    fontSize: 11.5,
    fontWeight: "600",
    marginBottom: 10,
    lineHeight: 16,
  },
  accountRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  accountBadge: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: "#A6E3D1",
    borderWidth: 2,
    borderColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
  },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1.8,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  logoutBtnText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#EF4444",
  },
});

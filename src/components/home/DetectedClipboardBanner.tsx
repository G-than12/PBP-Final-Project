import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import * as Haptics from "expo-haptics";
import { Sparkles, X, ClipboardCheck } from "lucide-react-native";
import {
  ClipboardDetectionStatus,
  IncomingShareResult,
} from "../../hooks/useIncomingShare";
import { THEME_LIGHT, THEME_DARK } from "../../constants/theme";

interface DetectedClipboardBannerProps {
  detected: IncomingShareResult;
  isDark: boolean;
  onDismiss: () => void;
  onSave: (url: string) => void;
}

export function DetectedClipboardBanner({
  detected,
  isDark,
  onDismiss,
  onSave,
}: DetectedClipboardBannerProps) {
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  return (
    <View
      style={[
        styles.detectedBanner,
        {
          backgroundColor: theme.surface,
          borderColor: isDark ? "#4A4640" : "#000000",
        },
      ]}
    >
      <View style={styles.detectedBannerTop}>
        <View style={styles.detectedBadge}>
          <Sparkles size={12} color="#000000" />
          <Text style={styles.detectedBadgeText}>
            LINK {detected.platformName.toUpperCase()} TERDETEKSI
          </Text>
        </View>
        <TouchableOpacity
          onPress={onDismiss}
          style={styles.detectedDismissBtn}
          accessibilityLabel="Tutup pemberitahuan"
        >
          <X size={16} color={theme.textMuted} />
        </TouchableOpacity>
      </View>

      <Text
        style={[styles.detectedUrlText, { color: theme.text }]}
        numberOfLines={1}
      >
        {detected.url}
      </Text>

      <View style={styles.detectedBtnRow}>
        <TouchableOpacity
          style={styles.detectedDismissTextBtn}
          onPress={onDismiss}
        >
          <Text style={[styles.detectedDismissText, { color: theme.textMuted }]}>
            Tutup
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.detectedSaveBtn}
          activeOpacity={0.85}
          onPress={() => {
            Haptics.selectionAsync();
            onSave(detected.url);
          }}
        >
          <Text style={styles.detectedSaveBtnText}>Simpan Link →</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

interface ClipboardPermissionBannerProps {
  status: Exclude<ClipboardDetectionStatus, "idle">;
  isDark: boolean;
  onDismiss: () => void;
  onEnable: () => void;
}

export function ClipboardPermissionBanner({
  status,
  isDark,
  onDismiss,
  onEnable,
}: ClipboardPermissionBannerProps) {
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  const message =
    status === "denied"
      ? "Izin clipboard diblokir browser. Aktifkan izin Clipboard di ikon bilah alamat, lalu coba lagi."
      : status === "insecure_context"
      ? "Deteksi otomatis browser membutuhkan localhost atau HTTPS. Gunakan ikon tempel di kolom bawah."
      : "Klik sekali agar Chrome mengizinkan SimpanIn membaca tautan yang baru kamu salin.";

  return (
    <View
      style={[
        styles.detectedBanner,
        {
          backgroundColor: theme.surface,
          borderColor: isDark ? "#4A4640" : "#000000",
        },
      ]}
    >
      <View style={styles.detectedBannerTop}>
        <View style={styles.detectedBadge}>
          <ClipboardCheck size={12} color="#000000" />
          <Text style={styles.detectedBadgeText}>
            {status === "denied"
              ? "IZIN PAPAN KLIP DIBLOKIR"
              : "AKTIFKAN DETEKSI LINK"}
          </Text>
        </View>
        <TouchableOpacity
          onPress={onDismiss}
          style={styles.detectedDismissBtn}
          accessibilityLabel="Tutup pemberitahuan"
        >
          <X size={16} color={theme.textMuted} />
        </TouchableOpacity>
      </View>

      <Text style={[styles.detectedUrlText, { color: theme.textMuted }]}>
        {message}
      </Text>

      <View style={styles.detectedBtnRow}>
        <TouchableOpacity
          style={styles.detectedDismissTextBtn}
          onPress={onDismiss}
        >
          <Text style={[styles.detectedDismissText, { color: theme.textMuted }]}>
            Tutup
          </Text>
        </TouchableOpacity>

        {status !== "insecure_context" ? (
          <TouchableOpacity
            style={styles.detectedSaveBtn}
            activeOpacity={0.85}
            onPress={() => {
              Haptics.selectionAsync();
              onEnable();
            }}
          >
            <Text style={styles.detectedSaveBtnText}>
              {status === "denied" ? "Coba Cek Lagi" : "Cek & Izinkan →"}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  detectedBanner: {
    borderWidth: 2,
    borderRadius: 14,
    padding: 14,
    shadowColor: "#000000",
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
    marginBottom: 16,
    gap: 8,
  },
  detectedBannerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  detectedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#F7CB54",
    borderWidth: 1.5,
    borderColor: "#000000",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  detectedBadgeText: {
    fontSize: 9.5,
    fontWeight: "900",
    color: "#000000",
    letterSpacing: 0.5,
  },
  detectedDismissBtn: {
    padding: 4,
  },
  detectedUrlText: {
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 16,
  },
  detectedBtnRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 12,
    marginTop: 4,
  },
  detectedDismissTextBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  detectedDismissText: {
    fontSize: 12,
    fontWeight: "700",
  },
  detectedSaveBtn: {
    backgroundColor: "#F7CB54",
    borderWidth: 1.5,
    borderColor: "#000000",
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 8,
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  detectedSaveBtnText: {
    fontSize: 12,
    fontWeight: "900",
    color: "#000000",
  },
});

import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import {
  ExternalLink,
  Share2,
  Folder,
  RotateCcw,
  Trash2,
} from "lucide-react-native";
import { THEME_LIGHT, THEME_DARK } from "../../constants/theme";

interface LinkActionsGridProps {
  displayUrl: string;
  isDark: boolean;
  isReloading: boolean;
  reloadStatus: string | null;
  onOpenLink: () => void;
  onShare: () => void;
  onMove: () => void;
  onReload: () => void;
  onDelete: () => void;
}

export function LinkActionsGrid({
  displayUrl,
  isDark,
  isReloading,
  reloadStatus,
  onOpenLink,
  onShare,
  onMove,
  onReload,
  onDelete,
}: LinkActionsGridProps) {
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  return (
    <>
      <TouchableOpacity
        style={[
          styles.yellowLinkCard,
          { borderColor: isDark ? "#4A4640" : "#000000" },
        ]}
        onPress={onOpenLink}
        activeOpacity={0.85}
      >
        <View style={styles.yellowLinkTextCol}>
          <Text style={styles.yellowLinkTitle}>Buka link</Text>
          <Text style={styles.yellowLinkSub} numberOfLines={1}>
            {displayUrl}
          </Text>
        </View>

        <View
          style={[
            styles.yellowLinkCircle,
            { backgroundColor: isDark ? "#1C1A17" : "#000000" },
          ]}
        >
          <ExternalLink size={20} color="#FFFFFF" strokeWidth={2.8} />
        </View>
      </TouchableOpacity>

      <View style={styles.actionsGrid}>
        <TouchableOpacity
          style={[
            styles.actionBtn,
            {
              backgroundColor: isDark ? theme.cardSecondary : "#FFFFFF",
              borderColor: isDark ? "#4A4640" : "#000000",
            },
          ]}
          onPress={onShare}
          accessibilityLabel="Bagikan"
        >
          <Share2 size={18} color={theme.text} strokeWidth={2} />
          <Text style={[styles.actionBtnText, { color: theme.text }]}>
            Bagikan
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.actionBtn,
            {
              backgroundColor: isDark ? theme.cardSecondary : "#FFFFFF",
              borderColor: isDark ? "#4A4640" : "#000000",
            },
          ]}
          onPress={onMove}
          accessibilityLabel="Pindahkan"
        >
          <Folder size={18} color={theme.text} strokeWidth={2} />
          <Text style={[styles.actionBtnText, { color: theme.text }]}>
            Pindahkan
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.actionBtn,
            {
              backgroundColor: isDark ? theme.cardSecondary : "#FFFFFF",
              borderColor: isDark ? "#4A4640" : "#000000",
            },
          ]}
          onPress={onReload}
          disabled={isReloading}
          accessibilityLabel="Muat Ulang"
        >
          {isReloading ? (
            <ActivityIndicator size="small" color={theme.text} />
          ) : (
            <RotateCcw size={18} color={theme.text} strokeWidth={2} />
          )}
          <Text style={[styles.actionBtnText, { color: theme.text }]}>
            {isReloading ? "Memuat..." : "Muat Ulang"}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.actionBtn,
            styles.actionBtnDanger,
            isDark && { backgroundColor: "#331618", borderColor: "#EF4444" },
          ]}
          onPress={onDelete}
          accessibilityLabel="Hapus"
        >
          <Trash2 size={18} color="#EF4444" strokeWidth={2} />
          <Text style={[styles.actionBtnText, { color: "#EF4444" }]}>
            Hapus
          </Text>
        </TouchableOpacity>
      </View>

      {reloadStatus && (
        <View
          style={[
            styles.statusBanner,
            {
              backgroundColor: isDark ? "#2E2818" : "#FFF8DF",
              borderColor: isDark ? "#4A4640" : "#000000",
            },
          ]}
        >
          <Text
            style={[
              styles.statusBannerText,
              { color: isDark ? "#F7CB54" : "#000000" },
            ]}
          >
            {reloadStatus}
          </Text>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  yellowLinkCard: {
    backgroundColor: "#F7CB54",
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
    shadowColor: "#000000",
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  yellowLinkTextCol: {
    flex: 1,
    marginRight: 12,
  },
  yellowLinkTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: "#000000",
    marginBottom: 2,
  },
  yellowLinkSub: {
    fontSize: 12,
    fontWeight: "700",
    color: "#2C2A24",
  },
  yellowLinkCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
  },
  actionsGrid: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 24,
  },
  actionBtn: {
    flex: 1,
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    gap: 4,
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  actionBtnDanger: {
    backgroundColor: "#FFF5F5",
    borderColor: "#EF4444",
  },
  actionBtnText: {
    fontSize: 10,
    fontWeight: "900",
    color: "#000000",
  },
  statusBanner: {
    borderWidth: 2,
    borderColor: "#000000",
    backgroundColor: "#FFF8DF",
    borderRadius: 8,
    padding: 10,
    marginBottom: 16,
  },
  statusBannerText: {
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 17,
    color: "#000000",
  },
});

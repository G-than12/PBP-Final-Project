import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StyleProp,
  ViewStyle,
} from "react-native";
import * as Haptics from "expo-haptics";
import { ChevronRight } from "lucide-react-native";
import type { ThemePalette } from "../../constants/theme";
import { NeoCard } from "../ui/NeoCard";
import { NeoConfirmModal } from "../ui/NeoConfirmModal";

export function formatSettingsTimestamp(
  value?: string | number | null,
  options?: { includeYear?: boolean; fallback?: string }
): string {
  const fallback = options?.fallback ?? "Belum pernah";
  if (value === null || value === undefined || value === "") {
    return fallback;
  }
  const ms = typeof value === "number" ? value : Date.parse(value);
  if (!Number.isFinite(ms)) return fallback;

  return new Date(ms).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    ...(options?.includeYear ? { year: "numeric" } : {}),
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface SettingsSectionProps {
  title: string;
  theme: ThemePalette;
  children: React.ReactNode;
}

export const SettingsSection = React.memo(function SettingsSection({
  title,
  theme,
  children,
}: SettingsSectionProps) {
  return (
    <View style={settingsSharedStyles.section}>
      <Text
        style={[
          settingsSharedStyles.sectionHeading,
          { color: theme.textMuted },
        ]}
      >
        {title}
      </Text>
      {children}
    </View>
  );
});

interface SettingsRowCardProps {
  icon: React.ReactNode;
  iconBg: string;
  title: string;
  subtitle: string;
  theme: ThemePalette;
  cardColor?: string;
  titleColor?: string;
  rightSlot?: React.ReactNode;
  showChevron?: boolean;
  chevronColor?: string;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  emailTitle?: boolean;
}

export const SettingsRowCard = React.memo(function SettingsRowCard({
  icon,
  iconBg,
  title,
  subtitle,
  theme,
  cardColor,
  titleColor,
  rightSlot,
  showChevron = false,
  chevronColor,
  onPress,
  style,
  emailTitle = false,
}: SettingsRowCardProps) {
  const card = (
    <NeoCard
      color={cardColor ?? theme.card}
      style={[
        settingsSharedStyles.rowCard,
        onPress ? settingsSharedStyles.rowCardInsideTouchable : null,
        style,
      ]}
    >
      <View style={settingsSharedStyles.rowLeft}>
        <View
          style={[settingsSharedStyles.iconBox, { backgroundColor: iconBg }]}
        >
          {icon}
        </View>
        <View style={settingsSharedStyles.rowTextCol}>
          <Text
            style={[
              settingsSharedStyles.rowTitle,
              emailTitle ? settingsSharedStyles.emailTitle : null,
              { color: titleColor ?? theme.text },
            ]}
            numberOfLines={1}
          >
            {title}
          </Text>
          <Text
            style={[
              settingsSharedStyles.rowSubtitle,
              { color: theme.textMuted },
            ]}
          >
            {subtitle}
          </Text>
        </View>
      </View>

      {rightSlot !== undefined
        ? rightSlot
        : showChevron && (
            <ChevronRight size={18} color={chevronColor ?? theme.textMuted} />
          )}
    </NeoCard>
  );

  if (onPress) {
    return (
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => {
          Haptics.selectionAsync();
          onPress();
        }}
        style={settingsSharedStyles.touchableCard}
      >
        {card}
      </TouchableOpacity>
    );
  }

  return card;
});

interface SignOutConfirmModalProps {
  visible: boolean;
  pendingCount: number;
  onConfirm: () => void;
  onCancel: () => void;
}

export const SignOutConfirmModal = React.memo(function SignOutConfirmModal({
  visible,
  pendingCount,
  onConfirm,
  onCancel,
}: SignOutConfirmModalProps) {
  return (
    <NeoConfirmModal
      visible={visible}
      title="Keluar dari akun?"
      message={
        pendingCount > 0
          ? `Masih ada ${pendingCount} perubahan yang belum tersinkron ke cloud. Jika keluar sekarang, data lokal di perangkat ini akan dikosongkan.`
          : "Data koleksimu tetap aman tersimpan di cloud. Data lokal di perangkat ini akan dikosongkan hingga kamu masuk kembali."
      }
      confirmText="Ya, Keluar"
      cancelText="Batal"
      isDestructive
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
});

export const settingsSharedStyles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  section: {
    marginBottom: 22,
  },
  sectionHeading: {
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.6,
    marginBottom: 8,
    marginLeft: 4,
  },
  touchableCard: {
    marginBottom: 10,
  },
  rowCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 14,
    marginBottom: 10,
  },
  rowCardInsideTouchable: {
    marginBottom: 0,
  },
  cardBox: {
    padding: 16,
  },
  rowLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: 12,
    paddingRight: 8,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
  },
  rowTextCol: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    fontSize: 14.5,
    fontWeight: "800",
  },
  emailTitle: {
    fontSize: 13.5,
  },
  rowSubtitle: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },
  footerNote: {
    fontSize: 12,
    lineHeight: 18,
    fontWeight: "500",
    textAlign: "center",
    paddingHorizontal: 12,
    marginTop: 4,
  },
});

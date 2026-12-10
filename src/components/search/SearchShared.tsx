import React from "react";
import { View, Text, TouchableOpacity, Animated, StyleSheet } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import type { ThemePalette } from "../../constants/theme";

export type SearchTabType =
  | "Ringkasan"
  | "Koleksi"
  | "Simpanan"
  | "Disematkan"
  | "Tag";
export type SearchCategoryTab = "Koleksi" | "Simpanan" | "Disematkan" | "Tag";

export const SEARCH_CATEGORY_TABS: SearchCategoryTab[] = [
  "Koleksi",
  "Simpanan",
  "Disematkan",
  "Tag",
];

export interface SearchStatTabDescriptor {
  id: SearchCategoryTab;
  icon: LucideIcon;
  count: number;
  label: string;
  activeFill: string;
}

interface SearchLibraryStatsCardProps {
  statTabs: SearchStatTabDescriptor[];
  activeTab: SearchTabType;
  statsGridWidth: number;
  indicatorOpacity: Animated.Value;
  indicatorX: Animated.Value;
  onLayoutGrid: (width: number) => void;
  onPressTab: (tab: SearchCategoryTab) => void;
}

export const SearchLibraryStatsCard = React.memo(
  function SearchLibraryStatsCard({
    statTabs,
    activeTab,
    statsGridWidth,
    indicatorOpacity,
    indicatorX,
    onLayoutGrid,
    onPressTab,
  }: SearchLibraryStatsCardProps) {
    return (
      <View style={styles.libraryHeaderWrap}>
        <View style={styles.libraryCard}>
          <View style={styles.libraryCardTop}>
            <Text style={styles.libraryLabel}>PUSTAKAMU</Text>
          </View>

          <View
            style={styles.statsGridRow}
            onLayout={(e) => onLayoutGrid(e.nativeEvent.layout.width)}
          >
            {statsGridWidth > 0 ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.activeTabSlider,
                  {
                    width: Math.max(0, statsGridWidth / 4 - 6),
                    opacity: indicatorOpacity,
                    transform: [{ translateX: indicatorX }],
                  },
                ]}
              />
            ) : null}

            {statTabs.map((tab, index) => {
              const TabIcon = tab.icon;
              const isActive = activeTab === tab.id;
              const isAdjacentToActive =
                activeTab === tab.id || activeTab === statTabs[index + 1]?.id;

              return (
                <View key={tab.id} style={styles.statColWrapper}>
                  <TouchableOpacity
                    style={[
                      styles.statCol,
                      statsGridWidth === 0 && isActive && styles.statColActive,
                    ]}
                    onPress={() => onPressTab(tab.id)}
                    activeOpacity={0.75}
                    accessibilityRole="tab"
                    accessibilityLabel={`${tab.label}: ${tab.count}`}
                    accessibilityState={{ selected: isActive }}
                  >
                    <TabIcon
                      size={20}
                      color="#000000"
                      fill={isActive ? tab.activeFill : "none"}
                      strokeWidth={2.2}
                    />
                    <Text style={styles.statNumber} maxFontSizeMultiplier={1.2}>
                      {tab.count}
                    </Text>
                    <Text
                      style={styles.statLabel}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.8}
                      maxFontSizeMultiplier={1.15}
                    >
                      {tab.label}
                    </Text>
                  </TouchableOpacity>

                  {index < statTabs.length - 1 && (
                    <View
                      pointerEvents="none"
                      style={[
                        styles.statDivider,
                        isAdjacentToActive && styles.statDividerHidden,
                      ]}
                    />
                  )}
                </View>
              );
            })}
          </View>
        </View>
      </View>
    );
  }
);

interface SearchSectionHeaderProps {
  icon: React.ReactNode;
  label: string;
  textColor: string;
}

export const SearchSectionHeader = React.memo(function SearchSectionHeader({
  icon,
  label,
  textColor,
}: SearchSectionHeaderProps) {
  return (
    <View style={styles.sectionHeaderRowWithIcon}>
      {icon}
      <Text style={[styles.sectionEyebrowWithIcon, { color: textColor }]}>
        {label}
      </Text>
    </View>
  );
});

interface SearchEmptyCardProps {
  icon?: React.ReactNode;
  iconBg?: string;
  title: string;
  subtitle: string;
  isDark: boolean;
  theme: ThemePalette;
}

export const SearchEmptyCard = React.memo(function SearchEmptyCard({
  icon,
  iconBg,
  title,
  subtitle,
  isDark,
  theme,
}: SearchEmptyCardProps) {
  return (
    <View
      style={[
        styles.emptyCard,
        {
          backgroundColor: isDark ? theme.card : "#FFFFFF",
          borderColor: isDark ? "#4A4640" : "#000000",
        },
      ]}
    >
      {icon ? (
        <View
          style={[
            styles.emptyIconCircle,
            { backgroundColor: iconBg || "#F7CB54" },
          ]}
        >
          {icon}
        </View>
      ) : null}
      <Text style={[styles.emptyTitle, { color: theme.text }]}>{title}</Text>
      <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
        {subtitle}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  libraryHeaderWrap: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  libraryCard: {
    backgroundColor: "#F7CB54",
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 10,
    padding: 14,
    shadowColor: "#000000",
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
    marginBottom: 14,
  },
  libraryCardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
    minHeight: 30,
  },
  libraryLabel: {
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.8,
    color: "#000000",
  },
  statsGridRow: {
    flexDirection: "row",
    alignItems: "stretch",
    width: "100%",
    position: "relative",
  },
  activeTabSlider: {
    position: "absolute",
    top: 0,
    left: 0,
    height: 92,
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "#000000",
    shadowColor: "#000000",
    shadowOffset: { width: 1.5, height: 1.5 },
    shadowOpacity: 1,
    shadowRadius: 0,
    zIndex: 1,
  },
  statColWrapper: {
    width: "25%",
    flexGrow: 0,
    flexShrink: 0,
    position: "relative",
    paddingHorizontal: 1.5,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  statCol: {
    width: "100%",
    height: 92,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
    paddingHorizontal: 1,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "transparent",
    backgroundColor: "transparent",
  },
  statColActive: {
    backgroundColor: "#FFFFFF",
    borderColor: "#000000",
    shadowColor: "#000000",
    shadowOffset: { width: 1.5, height: 1.5 },
    shadowOpacity: 1,
    shadowRadius: 0,
    zIndex: 2,
  },
  statDivider: {
    position: "absolute",
    right: 0,
    top: 24,
    height: 44,
    width: 1,
    backgroundColor: "rgba(0, 0, 0, 0.18)",
    zIndex: 1,
  },
  statDividerHidden: {
    opacity: 0,
  },
  statNumber: {
    fontSize: 22,
    lineHeight: 26,
    fontWeight: "900",
    color: "#000000",
    marginTop: 4,
    marginBottom: 2,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
    includeFontPadding: false,
  },
  statLabel: {
    fontSize: 9.5,
    lineHeight: 14,
    fontWeight: "800",
    color: "#000000",
    textAlign: "center",
    includeFontPadding: false,
  },
  sectionHeaderRowWithIcon: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 12,
    marginTop: 6,
  },
  sectionEyebrowWithIcon: {
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.8,
  },
  emptyCard: {
    padding: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
    marginBottom: 20,
    shadowColor: "#000000",
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12,
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "900",
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
});

import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type LayoutChangeEvent,
} from "react-native";
import * as Haptics from "expo-haptics";
import { Bookmark, Clock, Pin, Sparkles } from "lucide-react-native";
import type {
  CollectionFilterDockTab,
  CollectionQuickFilterType,
} from "./collectionFilters";

interface CollectionFilterTrayProps {
  tabs: CollectionFilterDockTab[];
  activeFilter: CollectionQuickFilterType;
  onSelectFilter: (filterId: CollectionQuickFilterType) => void;
}

const SLIDER_HEIGHT = 52;
const SLIDER_INSET = 3;

const TRAY_VISUALS: Record<
  CollectionQuickFilterType,
  {
    icon: React.ComponentType<{
      size?: number;
      color?: string;
      fill?: string;
      strokeWidth?: number;
    }>;
    activeFill: string;
  }
> = {
  all: {
    icon: Bookmark,
    activeFill: "#A6E3D1",
  },
  unreviewed: {
    icon: Sparkles,
    activeFill: "#8FC9FF",
  },
  pinned: {
    icon: Pin,
    activeFill: "#FF8C79",
  },
  deadline: {
    icon: Clock,
    activeFill: "#D0B7FF",
  },
};

function getTrayAccessibilityLabel(tab: CollectionFilterDockTab): string {
  switch (tab.id) {
    case "all":
      return `Semua, ${tab.count} simpanan`;
    case "unreviewed":
      return tab.count > 0
        ? `Baru, ${tab.count} simpanan belum ditinjau`
        : "Baru, semua sudah ditinjau";
    case "pinned":
      return tab.count > 0
        ? `Disematkan, ${tab.count} simpanan`
        : "Disematkan, kosong";
    case "deadline":
      return `Tenggat, ${tab.count} simpanan`;
  }
}

/**
 * Sliding segmented filter tray styled identically to the Search screen's
 * yellow PUSTAKAMU card with a spring-animated white active segment and tinted icon fills.
 */
export function CollectionFilterTray({
  tabs,
  activeFilter,
  onSelectFilter,
}: CollectionFilterTrayProps) {
  const useNative = Platform.OS !== "web";
  const [gridWidth, setGridWidth] = useState(0);

  const indicatorX = useRef(new Animated.Value(SLIDER_INSET)).current;
  const hasInitializedSliderRef = useRef(false);
  const prevTabCountRef = useRef(tabs.length);

  const tabCount = Math.max(1, tabs.length);
  const activeIndex = Math.max(
    0,
    tabs.findIndex((tab) => tab.id === activeFilter)
  );
  const colWidth = gridWidth > 0 ? gridWidth / tabCount : 0;

  useEffect(() => {
    if (gridWidth <= 0) return;

    const targetX = activeIndex * (gridWidth / tabCount) + SLIDER_INSET;
    const countChanged = prevTabCountRef.current !== tabCount;
    prevTabCountRef.current = tabCount;

    if (!hasInitializedSliderRef.current || countChanged) {
      hasInitializedSliderRef.current = true;
      indicatorX.setValue(targetX);
      return;
    }

    Animated.spring(indicatorX, {
      toValue: targetX,
      tension: 92,
      friction: 10,
      useNativeDriver: useNative,
    }).start();
  }, [activeIndex, gridWidth, tabCount, indicatorX, useNative]);

  const handleLayout = (event: LayoutChangeEvent) => {
    const measured = event.nativeEvent.layout.width;
    if (measured <= 0) return;
    if (!hasInitializedSliderRef.current) {
      hasInitializedSliderRef.current = true;
      prevTabCountRef.current = tabCount;
      indicatorX.setValue(activeIndex * (measured / tabCount) + SLIDER_INSET);
    }
    if (Math.abs(measured - gridWidth) > 0.5) {
      setGridWidth(measured);
    }
  };

  return (
    <View style={styles.trayCard}>
      <View style={styles.gridRow} onLayout={handleLayout}>
        {gridWidth > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.activeTabSlider,
              {
                width: Math.max(0, colWidth - SLIDER_INSET * 2),
                transform: [{ translateX: indicatorX }],
              },
            ]}
          />
        ) : null}

        {tabs.map((tab, index) => {
          const visual = TRAY_VISUALS[tab.id];
          const TabIcon = visual.icon;
          const isActive = activeFilter === tab.id;
          const isEmpty = tab.id !== "all" && tab.count === 0;
          const isAdjacentToActive =
            activeFilter === tab.id || activeFilter === tabs[index + 1]?.id;

          return (
            <View key={tab.id} style={styles.segWrapper}>
              <TouchableOpacity
                style={[
                  styles.segButton,
                  gridWidth === 0 && isActive && styles.segActiveFallback,
                ]}
                onPress={() => {
                  Haptics.selectionAsync();
                  onSelectFilter(tab.id);
                }}
                activeOpacity={0.75}
                accessibilityRole="tab"
                accessibilityLabel={getTrayAccessibilityLabel(tab)}
                accessibilityState={{ selected: isActive }}
              >
                <View
                  style={[
                    styles.segInner,
                    !isActive && isEmpty && styles.segInnerMuted,
                  ]}
                >
                  <TabIcon
                    size={17}
                    color="#000000"
                    fill={isActive ? visual.activeFill : "none"}
                    strokeWidth={2.2}
                  />
                  <Text
                    style={[
                      styles.segLabel,
                      isActive && styles.segLabelActive,
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.85}
                    maxFontSizeMultiplier={1.15}
                  >
                    {tab.label}
                  </Text>
                </View>
              </TouchableOpacity>

              {index < tabs.length - 1 && (
                <View
                  pointerEvents="none"
                  style={[
                    styles.segDivider,
                    isAdjacentToActive && styles.segDividerHidden,
                  ]}
                />
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  trayCard: {
    backgroundColor: "#F7CB54",
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 10,
    padding: 5,
    shadowColor: "#000000",
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
    marginBottom: 16,
  },
  gridRow: {
    flexDirection: "row",
    alignItems: "stretch",
    width: "100%",
    position: "relative",
  },
  activeTabSlider: {
    position: "absolute",
    top: 0,
    left: 0,
    height: SLIDER_HEIGHT,
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "#000000",
    shadowColor: "#000000",
    shadowOffset: { width: 1.5, height: 1.5 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
    zIndex: 1,
  },
  segWrapper: {
    flex: 1,
    position: "relative",
    paddingHorizontal: SLIDER_INSET,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  segButton: {
    width: "100%",
    height: SLIDER_HEIGHT,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 2,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "transparent",
    backgroundColor: "transparent",
  },
  segActiveFallback: {
    backgroundColor: "#FFFFFF",
    borderColor: "#000000",
    shadowColor: "#000000",
    shadowOffset: { width: 1.5, height: 1.5 },
    shadowOpacity: 1,
    shadowRadius: 0,
  },
  segInner: {
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  segInnerMuted: {
    opacity: 0.48,
  },
  segLabel: {
    fontSize: 10.5,
    lineHeight: 14,
    fontWeight: "800",
    color: "#000000",
    textAlign: "center",
    includeFontPadding: false,
  },
  segLabelActive: {
    fontWeight: "900",
  },
  segDivider: {
    position: "absolute",
    right: 0,
    top: 13,
    height: 26,
    width: 1,
    backgroundColor: "rgba(0, 0, 0, 0.18)",
    zIndex: 1,
  },
  segDividerHidden: {
    opacity: 0,
  },
});

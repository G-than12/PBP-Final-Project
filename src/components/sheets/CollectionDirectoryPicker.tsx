import React, { useMemo, useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Animated,
  Platform,
} from "react-native";
import * as Haptics from "expo-haptics";
import { Check, ChevronDown, ChevronRight } from "lucide-react-native";
import { Collection } from "../../types/models";
import { THEME_LIGHT, THEME_DARK } from "../../constants/theme";
import {
  buildCollectionDirectoryEntries,
  getCollectionBreadcrumb,
} from "../../utils/collectionHierarchy";
import { AppIcon } from "../ui/AppIcon";

interface CollectionDirectoryPickerProps {
  collections: Collection[];
  selectedId: string;
  onSelect: (collectionId: string) => void;
  isDark: boolean;
  mode?: "collapsible" | "list";
  disabledId?: string;
  disabledLabel?: string;
  maxTreeHeight?: number;
}

export function CollectionDirectoryPicker({
  collections,
  selectedId,
  onSelect,
  isDark,
  mode = "collapsible",
  disabledId,
  disabledLabel = "Sekarang",
  maxTreeHeight = 230,
}: CollectionDirectoryPickerProps) {
  const theme = isDark ? THEME_DARK : THEME_LIGHT;
  const [isExpanded, setIsExpanded] = useState(false);
  const chevronAnim = useRef(new Animated.Value(0)).current;
  const useNative = Platform.OS !== "web";

  const entries = useMemo(
    () => buildCollectionDirectoryEntries(collections),
    [collections]
  );

  const breadcrumb = useMemo(
    () => getCollectionBreadcrumb(selectedId, collections),
    [selectedId, collections]
  );

  useEffect(() => {
    Animated.timing(chevronAnim, {
      toValue: isExpanded ? 1 : 0,
      duration: 180,
      useNativeDriver: useNative,
    }).start();
  }, [isExpanded, chevronAnim, useNative]);

  const guideLineColor = isDark ? "#4A4640" : "#C5BEB2";
  const borderCol = isDark ? "#4A4640" : "#000000";

  const renderTreeRows = () => (
    <View style={styles.treeList}>
      {entries.map((entry) => {
        const col = entry.collection;
        const isSelected = col.id === selectedId;
        const isDisabled = Boolean(disabledId && col.id === disabledId);
        const isSub = entry.depth === 1;

        return (
          <TouchableOpacity
            key={col.id}
            activeOpacity={0.8}
            disabled={isDisabled}
            accessibilityRole="button"
            accessibilityLabel={
              isSub && entry.parentName
                ? `${col.name}, subkoleksi dari ${entry.parentName}`
                : col.name
            }
            accessibilityState={{ selected: isSelected, disabled: isDisabled }}
            onPress={() => {
              Haptics.selectionAsync();
              onSelect(col.id);
              if (mode === "collapsible") {
                setIsExpanded(false);
              }
            }}
            style={[
              styles.treeRow,
              isSub ? styles.treeRowSub : styles.treeRowRoot,
              {
                backgroundColor: isSelected
                  ? isDark
                    ? "#3A321E"
                    : "#FFF4CC"
                  : isSub
                  ? isDark
                    ? "#201E1B"
                    : "#FAF7F2"
                  : theme.cardSecondary,
                borderColor: isSelected
                  ? isDark
                    ? "#F7CB54"
                    : "#000000"
                  : isDark
                  ? "#3A3630"
                  : "#E4DED4",
                opacity: isDisabled ? 0.5 : 1,
              },
            ]}
          >
            {isSub && (
              <View style={styles.branchGuideWrap} pointerEvents="none">
                <View
                  style={[
                    styles.branchVerticalTop,
                    { backgroundColor: guideLineColor },
                  ]}
                />
                {!entry.isLastChild && (
                  <View
                    style={[
                      styles.branchVerticalBottom,
                      { backgroundColor: guideLineColor },
                    ]}
                  />
                )}
                <View
                  style={[
                    styles.branchHorizontal,
                    { backgroundColor: guideLineColor },
                  ]}
                />
              </View>
            )}

            <View
              style={[
                isSub ? styles.subIconBox : styles.rootIconBox,
                {
                  backgroundColor: col.color,
                  borderColor: "#000000",
                },
              ]}
            >
              <AppIcon
                name={col.icon}
                size={isSub ? 13 : 15}
                color="#000000"
              />
            </View>

            <View style={styles.nameCol}>
              <Text
                style={[
                  isSub ? styles.subName : styles.rootName,
                  { color: theme.text },
                ]}
                numberOfLines={1}
              >
                {col.name}
              </Text>
              {!isSub && entry.childCount > 0 && (
                <Text style={[styles.metaHint, { color: theme.textMuted }]}>
                  {entry.childCount} subkoleksi
                </Text>
              )}
            </View>

            {isDisabled ? (
              <View
                style={[
                  styles.disabledBadge,
                  {
                    backgroundColor: theme.surface,
                    borderColor: borderCol,
                  },
                ]}
              >
                <Text style={[styles.disabledBadgeText, { color: theme.textMuted }]}>
                  {disabledLabel}
                </Text>
              </View>
            ) : isSelected ? (
              <View style={styles.selectedCheckPill}>
                <Check size={13} color="#000000" strokeWidth={3} />
              </View>
            ) : null}
          </TouchableOpacity>
        );
      })}
    </View>
  );

  if (mode === "list") {
    return renderTreeRows();
  }

  const activeCol = breadcrumb.collection;

  return (
    <View>
      <TouchableOpacity
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={`Folder tujuan: ${
          breadcrumb.parent
            ? `${breadcrumb.parent.name}, ${activeCol?.name}`
            : activeCol?.name || "Utama"
        }`}
        accessibilityState={{ expanded: isExpanded }}
        onPress={() => {
          Haptics.selectionAsync();
          setIsExpanded((prev) => !prev);
        }}
        style={[
          styles.selectorTrigger,
          {
            backgroundColor: theme.cardSecondary,
            borderColor: borderCol,
          },
        ]}
      >
        <View style={styles.selectorLeft}>
          <View
            style={[
              styles.triggerIconBadge,
              {
                backgroundColor: activeCol?.color || "#8FC9FF",
                borderColor: "#000000",
              },
            ]}
          >
            <AppIcon
              name={activeCol?.icon || "archive"}
              size={15}
              color="#000000"
            />
          </View>
          <View style={styles.breadcrumbRow}>
            {breadcrumb.parent ? (
              <>
                <Text
                  style={[styles.breadcrumbParent, { color: theme.textMuted }]}
                  numberOfLines={1}
                >
                  {breadcrumb.parent.name}
                </Text>
                <ChevronRight size={14} color={theme.textMuted} strokeWidth={2.5} />
                <Text
                  style={[styles.breadcrumbActive, { color: theme.text }]}
                  numberOfLines={1}
                >
                  {activeCol?.name}
                </Text>
              </>
            ) : (
              <Text
                style={[styles.breadcrumbActive, { color: theme.text }]}
                numberOfLines={1}
              >
                {activeCol?.name || "Utama"}
              </Text>
            )}
          </View>
        </View>

        <View style={styles.selectorRight}>
          <Text style={[styles.selectorChangeText, { color: theme.textMuted }]}>
            {isExpanded ? "Tutup" : "Ganti"}
          </Text>
          <Animated.View
            style={{
              transform: [
                {
                  rotate: chevronAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: ["0deg", "180deg"],
                  }),
                },
              ],
            }}
          >
            <ChevronDown size={16} color={theme.text} strokeWidth={2.5} />
          </Animated.View>
        </View>
      </TouchableOpacity>

      {isExpanded && (
        <View
          style={[
            styles.treeDrawer,
            {
              backgroundColor: theme.surface,
              borderColor: borderCol,
            },
          ]}
        >
          <ScrollView
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}
            style={{ maxHeight: maxTreeHeight }}
            contentContainerStyle={styles.treeDrawerContent}
          >
            {renderTreeRows()}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  selectorTrigger: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 2,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 9,
    gap: 10,
  },
  selectorLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  triggerIconBadge: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  breadcrumbRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    flex: 1,
    minWidth: 0,
  },
  breadcrumbParent: {
    fontSize: 13,
    fontWeight: "700",
    flexShrink: 1,
  },
  breadcrumbActive: {
    fontSize: 14,
    fontWeight: "900",
    flexShrink: 1,
  },
  selectorRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  selectorChangeText: {
    fontSize: 12,
    fontWeight: "700",
  },
  treeDrawer: {
    marginTop: 8,
    borderWidth: 2,
    borderRadius: 12,
    padding: 8,
  },
  treeDrawerContent: {
    gap: 4,
  },
  treeList: {
    gap: 5,
  },
  treeRow: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 10,
    borderWidth: 1.5,
    paddingRight: 10,
    gap: 9,
    position: "relative",
  },
  treeRowRoot: {
    paddingVertical: 8,
    paddingLeft: 10,
  },
  treeRowSub: {
    paddingVertical: 7,
    paddingLeft: 32,
  },
  branchGuideWrap: {
    position: "absolute",
    left: 14,
    top: -6,
    bottom: -6,
    width: 16,
  },
  branchVerticalTop: {
    position: "absolute",
    left: 0,
    top: 0,
    height: "52%",
    width: 2,
  },
  branchVerticalBottom: {
    position: "absolute",
    left: 0,
    top: "52%",
    bottom: 0,
    width: 2,
  },
  branchHorizontal: {
    position: "absolute",
    left: 0,
    top: "52%",
    width: 13,
    height: 2,
  },
  rootIconBox: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  subIconBox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  nameCol: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  rootName: {
    fontSize: 13.5,
    fontWeight: "800",
    flexShrink: 1,
  },
  subName: {
    fontSize: 13,
    fontWeight: "700",
    flexShrink: 1,
  },
  metaHint: {
    fontSize: 11,
    fontWeight: "600",
  },
  selectedCheckPill: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#F7CB54",
    borderWidth: 1.5,
    borderColor: "#000000",
    alignItems: "center",
    justifyContent: "center",
  },
  disabledBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1.5,
  },
  disabledBadgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
});

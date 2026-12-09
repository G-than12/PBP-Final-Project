import React, { useCallback, useMemo } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import * as Haptics from "expo-haptics";
import { Plus } from "lucide-react-native";
import type { Collection, SavedItem } from "../../types/models";
import type { ThemePalette } from "../../constants/theme";
import { getMemoizedCollectionStats } from "../../utils/collectionStats";
import { ManilaFolderCard, type FolderLayoutRect } from "../ui/ManilaFolderCard";

interface CollectionSubfoldersSectionProps {
  subcollections: Collection[];
  items: SavedItem[];
  isDark: boolean;
  theme: ThemePalette;
  onPressAddSubcollection: () => void;
  onOpenSubcollection: (subId: string) => void;
  onLongPressSubcollection: (
    sub: Collection,
    itemCount: number,
    rect: FolderLayoutRect
  ) => void;
}

export const CollectionSubfoldersSection = React.memo(
  function CollectionSubfoldersSection({
    subcollections,
    items,
    isDark,
    theme,
    onPressAddSubcollection,
    onOpenSubcollection,
    onLongPressSubcollection,
  }: CollectionSubfoldersSectionProps) {
    const stats = useMemo(
      () => getMemoizedCollectionStats(subcollections, items),
      [subcollections, items]
    );

    const handleOpen = useCallback(
      (col: Collection) => {
        onOpenSubcollection(col.id);
      },
      [onOpenSubcollection]
    );

    const handleLongPress = useCallback(
      (rect: FolderLayoutRect, col: Collection) => {
        onLongPressSubcollection(
          col,
          stats.itemCountByCollection.get(col.id) ?? 0,
          rect
        );
      },
      [onLongPressSubcollection, stats]
    );

    if (subcollections.length === 0) return null;

    return (
      <View style={styles.subSection}>
        <View style={styles.subHead}>
          <Text style={[styles.sectionLabel, { color: theme.text }]}>
            SUBKOLEKSI ({subcollections.length})
          </Text>
          <TouchableOpacity
            style={[
              styles.addSubBtn,
              {
                backgroundColor: theme.surface,
                borderColor: isDark ? "#4A4640" : "#000000",
              },
            ]}
            onPress={() => {
              Haptics.selectionAsync();
              onPressAddSubcollection();
            }}
          >
            <Plus size={12} color={theme.text} strokeWidth={3} />
            <Text style={[styles.addSubBtnText, { color: theme.text }]}>
              Subkoleksi
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.subGrid}>
          {subcollections.map((sub) => {
            const subItemCount = stats.itemCountByCollection.get(sub.id) ?? 0;
            const subFreshCount = stats.freshCountByCollection.get(sub.id) ?? 0;
            return (
              <View key={sub.id} style={styles.gridHalf}>
                <ManilaFolderCard
                  collection={sub}
                  itemCount={subItemCount}
                  freshCount={subFreshCount}
                  showSubcollectionCount={false}
                  onPress={handleOpen}
                  onLongPress={handleLongPress}
                />
              </View>
            );
          })}
        </View>
      </View>
    );
  }
);

const styles = StyleSheet.create({
  subSection: {
    marginBottom: 24,
  },
  subHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.8,
    marginBottom: 12,
  },
  addSubBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 2,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  addSubBtnText: {
    fontSize: 11,
    fontWeight: "800",
  },
  subGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 10,
  },
  gridHalf: {
    width: "47.5%",
    marginBottom: 18,
  },
});

import React, { useMemo } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import * as Haptics from "expo-haptics";
import { Plus } from "lucide-react-native";
import type { Collection, SavedItem } from "../../types/models";
import type { ThemePalette } from "../../constants/theme";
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

export function CollectionSubfoldersSection({
  subcollections,
  items,
  isDark,
  theme,
  onPressAddSubcollection,
  onOpenSubcollection,
  onLongPressSubcollection,
}: CollectionSubfoldersSectionProps) {
  const countsByCol = useMemo(() => {
    const total: Record<string, number> = {};
    const fresh: Record<string, number> = {};
    for (const item of items) {
      total[item.collectionId] = (total[item.collectionId] || 0) + 1;
      if (!item.isReviewed) {
        fresh[item.collectionId] = (fresh[item.collectionId] || 0) + 1;
      }
    }
    return { total, fresh };
  }, [items]);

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
          const subItemCount = countsByCol.total[sub.id] || 0;
          const subFreshCount = countsByCol.fresh[sub.id] || 0;
          return (
            <View key={sub.id} style={styles.gridHalf}>
              <ManilaFolderCard
                collection={sub}
                itemCount={subItemCount}
                freshCount={subFreshCount}
                showSubcollectionCount={false}
                onPress={() => onOpenSubcollection(sub.id)}
                onLongPress={(rect) =>
                  onLongPressSubcollection(sub, subItemCount, rect)
                }
              />
            </View>
          );
        })}
      </View>
    </View>
  );
}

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

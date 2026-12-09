import React from "react";
import { View, Text, TouchableOpacity, StyleSheet, Animated, FlatList, Platform } from "react-native";
import * as Haptics from "expo-haptics";
import { Bookmark, Folder, Inbox } from "lucide-react-native";
import { Collection, SavedItem } from "../../types/models";
import { THEME_LIGHT, THEME_DARK, NEO_SHADOW_SM } from "../../constants/theme";
import { PlatformLogo } from "../ui/PlatformLogo";
import { LinkThumbnail } from "../ui/LinkThumbnail";
import { resolveItemPlatform } from "../../utils/metadataParser";
import { getDeadlineStatus } from "../../utils/deadlineNumberDetector";

function formatClockTime(timestamp: number): string {
  const d = new Date(timestamp);
  const h = String(d.getHours()).padStart(2, "0");
  const m = String(d.getMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

interface ArchiveSelectedDateListProps {
  heading: string;
  subheading: string;
  selectedDateItems: SavedItem[];
  selectedDateSavedItems: SavedItem[];
  selectedDateDeadlineItems: SavedItem[];
  collections: Collection[];
  dateListAnim: Animated.Value;
  isDark: boolean;
  onOpenItem: (id: string) => void;
  topHeaderComponent?: React.ReactElement;
  listRef?: React.RefObject<React.ComponentRef<typeof FlatList<SavedItem>> | null>;
}

const keyExtractorById = (item: SavedItem) => item.id;

interface ArchiveSelectedDateCardProps {
  item: SavedItem;
  collection?: Collection;
  isSavedOnDate: boolean;
  isDeadlineOnDate: boolean;
  isDark: boolean;
  theme: typeof THEME_LIGHT;
  onOpenItem: (id: string) => void;
}

const ArchiveSelectedDateCard = React.memo(function ArchiveSelectedDateCard({
  item,
  collection,
  isSavedOnDate,
  isDeadlineOnDate,
  isDark,
  theme,
  onOpenItem,
}: ArchiveSelectedDateCardProps) {
  const status = React.useMemo(
    () => (item.deadline ? getDeadlineStatus(item.deadline) : null),
    [item.deadline]
  );

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => {
        Haptics.selectionAsync();
        onOpenItem(item.id);
      }}
      style={[
        styles.archiveItemCard,
        styles.archiveItemSpacing,
        {
          backgroundColor: theme.card,
          borderColor: isDark ? "#4A4640" : "#000000",
        },
      ]}
    >
      <View style={styles.archiveThumbWrapper}>
        <LinkThumbnail
          image={item.image}
          tags={item.tags}
          symbolSize="sm"
          style={[
            styles.archiveThumbnail,
            { borderColor: isDark ? "#4A4640" : "#000000" },
          ]}
        />
        <View
          style={[
            styles.platformBadgeFloating,
            {
              backgroundColor: isDark ? "#2A2724" : "#FFFFFF",
              borderColor: isDark ? "#4A4640" : "#000000",
            },
          ]}
        >
          <PlatformLogo
            platform={resolveItemPlatform(item.source, item.url)}
            size={14}
          />
        </View>
      </View>

      <View style={styles.archiveCardBody}>
        <View style={styles.archiveBadgesRow}>
          {isSavedOnDate && (
            <View style={styles.savedTimestampBadge}>
              <Bookmark size={10} color="#000000" />
              <Text style={styles.savedTimestampText}>
                Disimpan {formatClockTime(item.createdAt)}
              </Text>
            </View>
          )}

          {isDeadlineOnDate && status && (
            <View
              style={[
                styles.urgencyBadge,
                status.urgency === "passed" && styles.urgencyPassed,
                status.urgency === "urgent" && styles.urgencyUrgent,
                status.urgency === "warning" && styles.urgencyWarning,
              ]}
            >
              <Text style={styles.urgencyText}>⏰ {status.badgeLabel}</Text>
            </View>
          )}
        </View>

        <Text style={[styles.itemTitle, { color: theme.text }]} numberOfLines={2}>
          {item.title}
        </Text>

        {item.notes ? (
          <Text
            style={[styles.itemNotes, { color: theme.textSecondary }]}
            numberOfLines={1}
          >
            {item.notes}
          </Text>
        ) : null}

        <View style={styles.itemFooter}>
          {collection ? (
            <View
              style={[
                styles.collectionTag,
                { backgroundColor: collection.color || "#F5F0E8" },
              ]}
            >
              <Folder size={11} color="#000000" />
              <Text style={styles.collectionTagText}>{collection.name}</Text>
            </View>
          ) : (
            <View />
          )}

          <View style={styles.viewDetailPill}>
            <Text style={styles.viewDetailPillText}>Detail →</Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
});

export const ArchiveSelectedDateList = React.memo(function ArchiveSelectedDateList({
  heading,
  subheading,
  selectedDateItems,
  selectedDateSavedItems,
  selectedDateDeadlineItems,
  collections,
  dateListAnim,
  isDark,
  onOpenItem,
  topHeaderComponent,
  listRef,
}: ArchiveSelectedDateListProps) {
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  const collectionMap = React.useMemo(
    () => new Map(collections.map((c) => [c.id, c])),
    [collections]
  );
  const savedIdSet = React.useMemo(
    () => new Set(selectedDateSavedItems.map((s) => s.id)),
    [selectedDateSavedItems]
  );
  const deadlineIdSet = React.useMemo(
    () => new Set(selectedDateDeadlineItems.map((d) => d.id)),
    [selectedDateDeadlineItems]
  );

  const renderDateItem = React.useCallback(
    ({ item }: { item: SavedItem }) => (
      <ArchiveSelectedDateCard
        item={item}
        collection={collectionMap.get(item.collectionId)}
        isSavedOnDate={savedIdSet.has(item.id)}
        isDeadlineOnDate={deadlineIdSet.has(item.id)}
        isDark={isDark}
        theme={theme}
        onOpenItem={onOpenItem}
      />
    ),
    [collectionMap, savedIdSet, deadlineIdSet, isDark, theme, onOpenItem]
  );

  return (
    <FlatList
      ref={listRef}
      data={selectedDateItems}
      keyExtractor={keyExtractorById}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.scrollContent}
      initialNumToRender={10}
      maxToRenderPerBatch={10}
      windowSize={5}
      removeClippedSubviews={Platform.OS !== "web"}
      ListHeaderComponent={
        <>
          {topHeaderComponent}
          <Animated.View
            style={[
              styles.sectionContainer,
              {
                opacity: dateListAnim,
                transform: [
                  {
                    translateY: dateListAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [14, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <View style={styles.sectionTitleRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sectionHeading, { color: theme.text }]}>
                  {heading}
                </Text>
                <Text style={[styles.sectionSubheading, { color: theme.textMuted }]}>
                  {subheading}
                </Text>
              </View>
            </View>
          </Animated.View>
        </>
      }
      ListEmptyComponent={
        <View
          style={[
            styles.emptyCard,
            {
              backgroundColor: theme.card,
              borderColor: isDark ? "#4A4640" : "#000000",
            },
          ]}
        >
          <View
            style={[
              styles.emptyIconCircle,
              {
                backgroundColor: isDark ? "#2A2724" : "#F5F0E8",
                borderColor: isDark ? "#4A4640" : "#000000",
              },
            ]}
          >
            <Inbox
              size={26}
              color={isDark ? "#8A857D" : "#666158"}
              strokeWidth={2}
            />
          </View>
          <Text style={[styles.emptyTitle, { color: theme.text }]}>
            Tidak Ada Postingan di Tanggal Ini
          </Text>
          <Text style={[styles.emptySub, { color: theme.textMuted }]}>
            Kamu belum menyimpan tautan apa pun pada tanggal ini. Pilih tanggal yang memiliki thumbnail di kalender untuk melihat arsip simpananmu.
          </Text>
        </View>
      }
      renderItem={renderDateItem}
    />
  );
});

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 48,
  },
  sectionContainer: {
    marginTop: 4,
  },
  archiveItemSpacing: {
    marginBottom: 12,
  },
  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  sectionHeading: {
    fontSize: 17,
    fontWeight: "900",
    letterSpacing: -0.2,
  },
  sectionSubheading: {
    fontSize: 12,
    fontWeight: "500",
    marginTop: 3,
  },
  itemsList: {
    gap: 12,
  },
  archiveItemCard: {
    flexDirection: "row",
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 12,
    padding: 12,
    gap: 12,
    ...NEO_SHADOW_SM,
  },
  archiveThumbWrapper: {
    width: 84,
    height: 84,
    position: "relative",
  },
  archiveThumbnail: {
    width: "100%",
    height: "100%",
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: "#000000",
  },
  platformBadgeFloating: {
    position: "absolute",
    bottom: -4,
    right: -4,
    backgroundColor: "#FFFFFF",
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: "#000000",
    padding: 2,
  },
  archiveCardBody: {
    flex: 1,
    justifyContent: "space-between",
  },
  archiveBadgesRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 4,
  },
  savedTimestampBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#69B7F4",
    borderWidth: 1,
    borderColor: "#000000",
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  savedTimestampText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#000000",
  },
  urgencyBadge: {
    backgroundColor: "#F7CB54",
    borderWidth: 1,
    borderColor: "#000000",
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  urgencyPassed: {
    backgroundColor: "#FCA5A5",
  },
  urgencyUrgent: {
    backgroundColor: "#F87171",
  },
  urgencyWarning: {
    backgroundColor: "#FDE68A",
  },
  urgencyText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#000000",
  },
  itemTitle: {
    fontSize: 13,
    fontWeight: "800",
    lineHeight: 18,
    marginBottom: 4,
  },
  itemNotes: {
    fontSize: 11,
    fontStyle: "italic",
    marginBottom: 6,
  },
  itemFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 2,
  },
  collectionTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderColor: "#000000",
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  collectionTagText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#000000",
  },
  viewDetailPill: {
    backgroundColor: "#000000",
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  viewDetailPillText: {
    fontSize: 10,
    fontWeight: "900",
    color: "#FFFFFF",
  },
  emptyCard: {
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 12,
    padding: 24,
    alignItems: "center",
    ...NEO_SHADOW_SM,
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#F5F0E8",
    borderWidth: 2,
    borderColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 10,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "900",
    marginBottom: 6,
    textAlign: "center",
  },
  emptySub: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
    paddingHorizontal: 12,
  },
});

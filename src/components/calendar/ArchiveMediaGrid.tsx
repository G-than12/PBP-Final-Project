import React from "react";
import { View, Text, TouchableOpacity, StyleSheet, Animated } from "react-native";
import * as Haptics from "expo-haptics";
import { Inbox } from "lucide-react-native";
import { SavedItem } from "../../types/models";
import { THEME_LIGHT, THEME_DARK, NEO_SHADOW_SM } from "../../constants/theme";
import { PlatformLogo } from "../ui/PlatformLogo";
import { LinkThumbnail } from "../ui/LinkThumbnail";
import { resolveItemPlatform } from "../../utils/metadataParser";
import { formatDeadlineDate } from "../../utils/deadlineNumberDetector";

interface ArchiveMediaGridProps {
  items: SavedItem[];
  viewSwitchAnim: Animated.Value;
  isDark: boolean;
  onOpenItem: (id: string) => void;
}

export function ArchiveMediaGrid({
  items,
  viewSwitchAnim,
  isDark,
  onOpenItem,
}: ArchiveMediaGridProps) {
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  return (
    <Animated.View
      style={[
        styles.gridSectionContainer,
        {
          opacity: viewSwitchAnim,
          transform: [
            {
              translateY: viewSwitchAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [16, 0],
              }),
            },
            {
              scale: viewSwitchAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0.97, 1],
              }),
            },
          ],
        },
      ]}
    >
      <View style={styles.gridSectionHeader}>
        <Text style={[styles.gridSectionTitle, { color: theme.text }]}>
          Semua Koleksi Simpanan
        </Text>
        <Text style={[styles.gridSectionSubtitle, { color: theme.textMuted }]}>
          Jelajahi semua postingan berurutan dengan tanggal simpan
        </Text>
      </View>

      {items.length > 0 ? (
        <View style={styles.mediaGridRow}>
          {items.map((item) => (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.8}
              onPress={() => {
                Haptics.selectionAsync();
                onOpenItem(item.id);
              }}
              style={styles.mediaGridItem}
            >
              <LinkThumbnail
                image={item.image}
                tags={item.tags}
                symbolSize="sm"
                style={[
                  styles.mediaGridThumbnail,
                  { borderColor: isDark ? "#4A4640" : "#000000" },
                ]}
              >
                <View
                  style={[
                    styles.mediaGridPlatformBadge,
                    {
                      backgroundColor: isDark ? "#2A2724" : "#FFFFFF",
                      borderColor: isDark ? "#4A4640" : "#000000",
                    },
                  ]}
                >
                  <PlatformLogo
                    platform={resolveItemPlatform(item.source, item.url)}
                    size={13}
                  />
                </View>

                <View style={styles.mediaGridDateTag}>
                  <Text style={styles.mediaGridDateText}>
                    {formatDeadlineDate(item.createdAt, { withDay: false })}
                  </Text>
                </View>
              </LinkThumbnail>

              <Text
                style={[styles.mediaGridTitle, { color: theme.text }]}
                numberOfLines={1}
              >
                {item.title}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : (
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
            Belum Ada Postingan Disimpan
          </Text>
          <Text style={[styles.emptySub, { color: theme.textMuted }]}>
            Mulai simpan tautan dari Instagram, TikTok, YouTube, atau web untuk melihat arsip linimasa visualmu di sini.
          </Text>
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  gridSectionContainer: {
    marginTop: 0,
  },
  gridSectionHeader: {
    marginBottom: 14,
  },
  gridSectionTitle: {
    fontSize: 17,
    fontWeight: "900",
  },
  gridSectionSubtitle: {
    fontSize: 12,
    fontWeight: "500",
    marginTop: 3,
  },
  mediaGridRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: "2.2%",
    rowGap: 14,
  },
  mediaGridItem: {
    width: "31.8%",
  },
  mediaGridThumbnail: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "#000000",
    overflow: "hidden",
    position: "relative",
    ...NEO_SHADOW_SM,
  },
  mediaGridPlatformBadge: {
    position: "absolute",
    top: 4,
    left: 4,
    backgroundColor: "#FFFFFF",
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "#000000",
    padding: 2,
  },
  mediaGridDateTag: {
    position: "absolute",
    bottom: 4,
    left: 4,
    backgroundColor: "rgba(0,0,0,0.75)",
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  mediaGridDateText: {
    fontSize: 9,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  mediaGridTitle: {
    fontSize: 11,
    fontWeight: "700",
    marginTop: 5,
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

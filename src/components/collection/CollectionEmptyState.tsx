import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import * as Haptics from "expo-haptics";
import { Search, BookmarkPlus, BookOpen, Plus } from "lucide-react-native";
import { THEME_LIGHT, THEME_DARK } from "../../constants/theme";

interface CollectionEmptyStateProps {
  searchQuery: string;
  filterType: "all" | "unreviewed" | "pinned" | "deadline";
  isDark: boolean;
  onClearSearch: () => void;
  onResetFilter: () => void;
  onOpenGuide: () => void;
  onAddLink?: () => void;
}

export function CollectionEmptyState({
  searchQuery,
  filterType,
  isDark,
  onClearSearch,
  onResetFilter,
  onOpenGuide,
  onAddLink,
}: CollectionEmptyStateProps) {
  const theme = isDark ? THEME_DARK : THEME_LIGHT;
  const hasQuery = Boolean(searchQuery.trim());

  const title = hasQuery
    ? "Tidak ada hasil"
    : filterType === "pinned"
    ? "Belum ada sematan"
    : filterType === "unreviewed"
    ? "Semua sudah ditinjau"
    : filterType === "deadline"
    ? "Belum ada tenggat"
    : "Belum ada tautan";

  const desc = hasQuery
    ? `Tidak ada tautan yang cocok dengan "${searchQuery}".`
    : filterType === "pinned"
    ? "Tautan yang kamu sematkan akan tampil di sini."
    : filterType === "unreviewed"
    ? "Semua tautan di folder ini sudah selesai ditinjau."
    : filterType === "deadline"
    ? "Tautan yang memiliki deadline atau pengingat akan muncul di sini."
    : "Folder ini masih kosong. Simpan tautan pertamamu atau bagikan langsung dari aplikasi lain.";

  return (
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
          styles.emptyIconBox,
          {
            backgroundColor: isDark ? "#2A2723" : "#F7CB54",
            borderColor: isDark ? "#4A4640" : "#000000",
          },
        ]}
      >
        {hasQuery ? (
          <Search
            size={22}
            color={isDark ? theme.text : "#000000"}
            strokeWidth={2.4}
          />
        ) : (
          <BookmarkPlus
            size={22}
            color={isDark ? theme.text : "#000000"}
            strokeWidth={2.4}
          />
        )}
      </View>

      <Text style={[styles.emptyTitle, { color: theme.text }]}>{title}</Text>
      <Text style={[styles.emptyDesc, { color: theme.textMuted }]}>{desc}</Text>

      {hasQuery ? (
        <TouchableOpacity
          style={[
            styles.emptyResetBtn,
            {
              backgroundColor: theme.surface,
              borderColor: isDark ? "#4A4640" : "#000000",
            },
          ]}
          onPress={onClearSearch}
          activeOpacity={0.8}
        >
          <Text style={[styles.emptyResetBtnText, { color: theme.text }]}>
            Hapus pencarian
          </Text>
        </TouchableOpacity>
      ) : filterType !== "all" ? (
        <TouchableOpacity
          style={[
            styles.emptyResetBtn,
            {
              backgroundColor: theme.surface,
              borderColor: isDark ? "#4A4640" : "#000000",
            },
          ]}
          onPress={onResetFilter}
          activeOpacity={0.8}
        >
          <Text style={[styles.emptyResetBtnText, { color: theme.text }]}>
            Lihat semua
          </Text>
        </TouchableOpacity>
      ) : (
        <View style={styles.emptyCtaRow}>
          {onAddLink ? (
            <TouchableOpacity
              style={styles.emptyPrimaryBtn}
              onPress={() => {
                Haptics.selectionAsync();
                onAddLink();
              }}
              activeOpacity={0.85}
            >
              <Plus size={15} color="#000000" strokeWidth={3} />
              <Text style={styles.emptyPrimaryBtnText}>Simpan Link</Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            style={[
              styles.emptyGuideBtn,
              {
                backgroundColor: theme.surface,
                borderColor: isDark ? "#4A4640" : "#000000",
              },
            ]}
            onPress={() => {
              Haptics.selectionAsync();
              onOpenGuide();
            }}
            activeOpacity={0.85}
          >
            <BookOpen size={15} color={theme.text} strokeWidth={2.4} />
            <Text style={[styles.emptyGuideBtnText, { color: theme.text }]}>
              Panduan Simpan
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  emptyCard: {
    borderWidth: 2,
    borderRadius: 14,
    paddingVertical: 32,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000000",
    shadowOffset: { width: 3.5, height: 3.5 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
    marginTop: 8,
    marginBottom: 24,
  },
  emptyIconBox: {
    width: 52,
    height: 52,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "900",
    letterSpacing: -0.4,
    marginBottom: 6,
    textAlign: "center",
  },
  emptyDesc: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    marginBottom: 18,
    maxWidth: 290,
  },
  emptyCtaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 10,
  },
  emptyPrimaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#F7CB54",
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 8,
    paddingVertical: 9,
    paddingHorizontal: 16,
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  emptyPrimaryBtnText: {
    fontSize: 12,
    fontWeight: "900",
    color: "#000000",
  },
  emptyGuideBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderWidth: 2,
    borderRadius: 8,
    paddingVertical: 9,
    paddingHorizontal: 16,
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  emptyGuideBtnText: {
    fontSize: 12,
    fontWeight: "800",
  },
  emptyResetBtn: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderWidth: 2,
    borderRadius: 8,
    shadowColor: "#000000",
    shadowOffset: { width: 1.5, height: 1.5 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  emptyResetBtnText: {
    fontSize: 12,
    fontWeight: "800",
  },
});

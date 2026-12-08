import React from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { AlertTriangle, ExternalLink, RefreshCw } from "lucide-react-native";
import { SavedItem } from "../../types/models";
import { ThemePalette, WEB_INPUT_RESET } from "../../constants/theme";
import { isFetchableUrl } from "../../utils/metadataParser";
import { LinkThumbnail } from "../ui/LinkThumbnail";
import { NeoButton } from "../ui/NeoButton";

interface DuplicateWarningBannerProps {
  duplicateItem: SavedItem;
  collectionName: string;
  isDark: boolean;
  theme: ThemePalette;
  onOpenItem: () => void;
}

export function DuplicateWarningBanner({
  duplicateItem,
  collectionName,
  isDark,
  theme,
  onOpenItem,
}: DuplicateWarningBannerProps) {
  return (
    <View
      style={[
        styles.duplicateBanner,
        {
          backgroundColor: isDark ? "#2F2414" : "#FFF3CD",
          borderColor: isDark ? "#D4A017" : "#000000",
        },
      ]}
    >
      <View style={styles.duplicateHeader}>
        <AlertTriangle
          size={15}
          color={isDark ? "#F4C430" : "#8A5A00"}
          strokeWidth={2.4}
        />
        <Text
          style={[
            styles.duplicateTitle,
            { color: isDark ? "#F4C430" : "#5C3D00" },
          ]}
        >
          Tautan ini sudah ada di koleksi {collectionName}
        </Text>
      </View>
      <View style={styles.duplicateFooter}>
        <Text
          style={[
            styles.duplicateBody,
            { color: isDark ? "#E5DEC9" : "#2D2200" },
          ]}
          numberOfLines={1}
        >
          {duplicateItem.title}
        </Text>
        <TouchableOpacity
          style={[
            styles.duplicateViewBtn,
            {
              backgroundColor: theme.surface,
              borderColor: isDark ? "#D4A017" : "#000000",
            },
          ]}
          onPress={onOpenItem}
          activeOpacity={0.8}
        >
          <ExternalLink size={12} color={theme.text} strokeWidth={2.3} />
          <Text style={[styles.duplicateViewBtnText, { color: theme.text }]}>
            Buka
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

interface SaveLinkPreviewCardProps {
  url: string;
  title: string;
  imageUrl: string;
  tags: string[];
  isFetchingMeta: boolean;
  theme: ThemePalette;
  borderColor: string;
  onChangeTitle: (txt: string) => void;
  onRefreshMeta: () => void;
}

export function SaveLinkPreviewCard({
  url,
  title,
  imageUrl,
  tags,
  isFetchingMeta,
  theme,
  borderColor,
  onChangeTitle,
  onRefreshMeta,
}: SaveLinkPreviewCardProps) {
  return (
    <View
      style={[
        styles.previewCard,
        {
          backgroundColor: theme.cardSecondary,
          borderColor,
        },
      ]}
    >
      <LinkThumbnail
        image={imageUrl}
        tags={tags}
        symbolSize="sm"
        style={styles.previewThumb}
      />
      <View style={styles.previewBody}>
        <View style={styles.previewTopRow}>
          <Text style={[styles.previewMicroLabel, { color: theme.textMuted }]}>
            {isFetchingMeta ? "Mengambil info tautan..." : "Judul tautan"}
          </Text>
          {isFetchableUrl(url) && (
            <TouchableOpacity
              style={[
                styles.refreshMetaBtn,
                {
                  backgroundColor: theme.surface,
                  borderColor,
                },
              ]}
              onPress={onRefreshMeta}
              disabled={isFetchingMeta}
            >
              {isFetchingMeta ? (
                <ActivityIndicator size="small" color={theme.text} />
              ) : (
                <RefreshCw size={11} color={theme.text} />
              )}
              <Text style={[styles.refreshMetaText, { color: theme.text }]}>
                {isFetchingMeta ? "Memuat" : "Segarkan"}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        <TextInput
          style={[styles.inlinePreviewTitleInput, { color: theme.text }]}
          placeholder="Beri judul biar gampang dicari..."
          placeholderTextColor={theme.textSecondary}
          value={title}
          onChangeText={onChangeTitle}
          multiline
          maxLength={160}
        />
      </View>
    </View>
  );
}

interface MetaNoticeBannerProps {
  notice: string;
  isDark: boolean;
  theme: ThemePalette;
  borderColor: string;
}

export function MetaNoticeBanner({
  notice,
  isDark,
  theme,
  borderColor,
}: MetaNoticeBannerProps) {
  return (
    <View
      style={[
        styles.noticeBox,
        {
          backgroundColor: isDark ? "#2E2B28" : "#FFF8DF",
          borderColor,
        },
      ]}
    >
      <Text style={[styles.noticeText, { color: theme.text }]}>{notice}</Text>
    </View>
  );
}

interface DuplicateConfirmCardProps {
  collectionName: string;
  isDark: boolean;
  onCancel: () => void;
  onConfirmSave: () => void;
}

export function DuplicateConfirmCard({
  collectionName,
  isDark,
  onCancel,
  onConfirmSave,
}: DuplicateConfirmCardProps) {
  return (
    <View
      style={[
        styles.duplicateConfirmCard,
        {
          backgroundColor: isDark ? "#2F2414" : "#FFF3CD",
          borderColor: isDark ? "#D4A017" : "#000000",
        },
      ]}
    >
      <View style={styles.duplicateHeader}>
        <AlertTriangle
          size={18}
          color={isDark ? "#F4C430" : "#8A5A00"}
          strokeWidth={2.5}
        />
        <Text
          style={[
            styles.duplicateConfirmTitle,
            { color: isDark ? "#F4C430" : "#5C3D00" },
          ]}
        >
          Simpan salinan baru?
        </Text>
      </View>
      <Text
        style={[
          styles.duplicateConfirmBody,
          { color: isDark ? "#E5DEC9" : "#2D2200" },
        ]}
      >
        Link ini sudah tersimpan di koleksi &ldquo;{collectionName}
        &rdquo;. Tetap buat salinan terpisah?
      </Text>
      <View style={styles.duplicateConfirmActions}>
        <NeoButton
          variant="secondary"
          size="md"
          onPress={onCancel}
          style={styles.duplicateConfirmBtn}
        >
          Batal
        </NeoButton>
        <NeoButton
          variant="yellow"
          size="md"
          onPress={onConfirmSave}
          style={styles.duplicateConfirmBtn}
        >
          Tetap Simpan
        </NeoButton>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  previewCard: {
    flexDirection: "row",
    borderWidth: 2,
    borderRadius: 12,
    padding: 10,
    gap: 10,
    marginBottom: 14,
    alignItems: "flex-start",
  },
  previewThumb: {
    width: 78,
    height: 78,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "#000000",
  },
  previewBody: {
    flex: 1,
    gap: 4,
    minWidth: 0,
  },
  previewTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  previewMicroLabel: {
    fontSize: 11,
    fontWeight: "700",
  },
  refreshMetaBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1.5,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  refreshMetaText: {
    fontSize: 10,
    fontWeight: "800",
  },
  inlinePreviewTitleInput: {
    fontSize: 14,
    fontWeight: "800",
    lineHeight: 19,
    paddingVertical: 2,
    paddingHorizontal: 0,
    minHeight: 44,
    textAlignVertical: "top",
    ...WEB_INPUT_RESET,
  },
  noticeBox: {
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 14,
  },
  noticeText: {
    fontSize: 11.5,
    fontWeight: "600",
    lineHeight: 16,
  },
  duplicateBanner: {
    borderWidth: 2,
    borderRadius: 10,
    padding: 10,
    marginBottom: 14,
  },
  duplicateHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginBottom: 6,
  },
  duplicateTitle: {
    fontSize: 12.5,
    fontWeight: "800",
    flex: 1,
  },
  duplicateFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  duplicateBody: {
    fontSize: 11.5,
    fontWeight: "600",
    flex: 1,
  },
  duplicateViewBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1.5,
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  duplicateViewBtnText: {
    fontSize: 11.5,
    fontWeight: "800",
  },
  duplicateConfirmCard: {
    borderWidth: 2,
    borderRadius: 12,
    padding: 14,
    marginTop: 4,
    marginBottom: 24,
  },
  duplicateConfirmTitle: {
    fontSize: 14,
    fontWeight: "800",
  },
  duplicateConfirmBody: {
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 18,
    marginTop: 4,
    marginBottom: 12,
  },
  duplicateConfirmActions: {
    flexDirection: "row",
    gap: 10,
  },
  duplicateConfirmBtn: {
    flex: 1,
  },
});

import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import {
  Plus,
  FolderPlus,
  Edit3,
  Share2,
  Trash2,
  CheckSquare,
} from "lucide-react-native";
import { NeoBottomSheet } from "../ui/NeoBottomSheet";
import { THEME_LIGHT, THEME_DARK } from "../../constants/theme";

interface CollectionMenuSheetProps {
  visible: boolean;
  collectionName: string;
  isSubcollection: boolean;
  isSystem?: boolean;
  canSelectMultiple?: boolean;
  isDark: boolean;
  onClose: () => void;
  onAddLink: () => void;
  onAddSubcollection: () => void;
  onStartMultiSelect?: () => void;
  onEdit: () => void;
  onShare: () => void;
  onDelete: () => void;
}

export function CollectionMenuSheet({
  visible,
  collectionName,
  isSubcollection,
  isSystem = false,
  canSelectMultiple = false,
  isDark,
  onClose,
  onAddLink,
  onAddSubcollection,
  onStartMultiSelect,
  onEdit,
  onShare,
  onDelete,
}: CollectionMenuSheetProps) {
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  const triggerAfterClose = (action: () => void) => {
    onClose();
    setTimeout(action, 190);
  };

  return (
    <NeoBottomSheet visible={visible} title="Opsi Koleksi" onClose={onClose}>
      <View style={styles.menuList}>
        <TouchableOpacity
          style={[styles.menuItem, { borderBottomColor: theme.border }]}
          onPress={() => triggerAfterClose(onAddLink)}
        >
          <View style={[styles.menuIconSquare, { backgroundColor: "#F7CB54" }]}>
            <Plus size={18} color="#000000" />
          </View>
          <View style={styles.menuItemTextCol}>
            <Text style={[styles.menuItemTitle, { color: theme.text }]}>
              Tambah Link
            </Text>
            <Text style={[styles.menuItemSub, { color: theme.textMuted }]}>
              Simpan URL baru ke {collectionName}
            </Text>
          </View>
        </TouchableOpacity>

        {!isSubcollection && (
          <TouchableOpacity
            style={[styles.menuItem, { borderBottomColor: theme.border }]}
            onPress={() => triggerAfterClose(onAddSubcollection)}
          >
            <View style={[styles.menuIconSquare, { backgroundColor: "#A6E3D1" }]}>
              <FolderPlus size={18} color="#000000" />
            </View>
            <View style={styles.menuItemTextCol}>
              <Text style={[styles.menuItemTitle, { color: theme.text }]}>
                Tambah Subkoleksi
              </Text>
              <Text style={[styles.menuItemSub, { color: theme.textMuted }]}>
                Buat subfolder di dalam koleksi ini
              </Text>
            </View>
          </TouchableOpacity>
        )}

        {canSelectMultiple && onStartMultiSelect ? (
          <TouchableOpacity
            style={[styles.menuItem, { borderBottomColor: theme.border }]}
            onPress={() => triggerAfterClose(onStartMultiSelect)}
          >
            <View style={[styles.menuIconSquare, { backgroundColor: "#FFE7A3" }]}>
              <CheckSquare size={18} color="#000000" />
            </View>
            <View style={styles.menuItemTextCol}>
              <Text style={[styles.menuItemTitle, { color: theme.text }]}>
                Pilih Banyak Simpanan
              </Text>
              <Text style={[styles.menuItemSub, { color: theme.textMuted }]}>
                Pindahkan, beri tag, atau hapus sekaligus
              </Text>
            </View>
          </TouchableOpacity>
        ) : null}

        <TouchableOpacity
          style={[styles.menuItem, { borderBottomColor: theme.border }]}
          onPress={() => triggerAfterClose(onEdit)}
        >
          <View style={[styles.menuIconSquare, { backgroundColor: "#8FC9FF" }]}>
            <Edit3 size={18} color="#000000" />
          </View>
          <View style={styles.menuItemTextCol}>
            <Text style={[styles.menuItemTitle, { color: theme.text }]}>
              Edit Koleksi
            </Text>
            <Text style={[styles.menuItemSub, { color: theme.textMuted }]}>
              Ubah nama, warna, atau ikon
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.menuItem,
            { borderBottomColor: theme.border },
            isSystem && styles.menuItemLast,
          ]}
          onPress={() => triggerAfterClose(onShare)}
        >
          <View style={[styles.menuIconSquare, { backgroundColor: "#D0B7FF" }]}>
            <Share2 size={18} color="#000000" />
          </View>
          <View style={styles.menuItemTextCol}>
            <Text style={[styles.menuItemTitle, { color: theme.text }]}>
              Bagikan Koleksi
            </Text>
            <Text style={[styles.menuItemSub, { color: theme.textMuted }]}>
              Kirim daftar link ke aplikasi lain
            </Text>
          </View>
        </TouchableOpacity>

        {!isSystem && (
          <TouchableOpacity
            style={[styles.menuItem, styles.menuItemDanger]}
            onPress={() => triggerAfterClose(onDelete)}
          >
            <View style={[styles.menuIconSquare, { backgroundColor: "#FEE2E2" }]}>
              <Trash2 size={18} color="#EF4444" />
            </View>
            <View style={styles.menuItemTextCol}>
              <Text style={[styles.menuItemTitle, { color: "#EF4444" }]}>
                Hapus Koleksi
              </Text>
              <Text style={[styles.menuItemSub, { color: theme.textMuted }]}>
                Hapus folder ini (link akan dipindah ke Utama)
              </Text>
            </View>
          </TouchableOpacity>
        )}
      </View>
    </NeoBottomSheet>
  );
}

const styles = StyleSheet.create({
  menuList: {
    paddingVertical: 8,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E1D8",
    gap: 12,
  },
  menuItemDanger: {
    borderBottomWidth: 0,
  },
  menuItemLast: {
    borderBottomWidth: 0,
  },
  menuIconSquare: {
    width: 38,
    height: 38,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
  },
  menuItemTextCol: {
    flex: 1,
  },
  menuItemTitle: {
    fontSize: 14,
    fontWeight: "800",
  },
  menuItemSub: {
    fontSize: 11,
    marginTop: 2,
  },
});

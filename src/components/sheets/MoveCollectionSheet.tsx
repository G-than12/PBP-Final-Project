import React from "react";
import { ScrollView, StyleSheet } from "react-native";
import * as Haptics from "expo-haptics";
import { Collection } from "../../types/models";
import { useSimpanInStore } from "../../store/useSimpanInStore";
import { NeoBottomSheet } from "../ui/NeoBottomSheet";
import { CollectionDirectoryPicker } from "./CollectionDirectoryPicker";

interface MoveCollectionSheetProps {
  visible: boolean;
  collections: Collection[];
  currentCollectionId: string;
  onClose: () => void;
  onMove: (targetCollectionId: string) => void;
}

export function MoveCollectionSheet({
  visible,
  collections,
  currentCollectionId,
  onClose,
  onMove,
}: MoveCollectionSheetProps) {
  const isDark = useSimpanInStore((state) => state.settings.darkMode);

  const handleSelect = (id: string) => {
    if (id === currentCollectionId) return;
    Haptics.selectionAsync();
    onMove(id);
    onClose();
  };

  return (
    <NeoBottomSheet visible={visible} title="Pindahkan ke Koleksi" onClose={onClose}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
      >
        <CollectionDirectoryPicker
          collections={collections}
          selectedId={currentCollectionId}
          disabledId={currentCollectionId}
          disabledLabel="Koleksi ini"
          onSelect={handleSelect}
          isDark={isDark}
          mode="list"
        />
      </ScrollView>
    </NeoBottomSheet>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  scrollContent: {
    paddingBottom: 24,
  },
});

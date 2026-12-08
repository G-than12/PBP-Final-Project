import React, { useState } from "react";
import { useRouter } from "expo-router";
import { Collection, SavedItem } from "../../types/models";
import { useSimpanInStore } from "../../store/useSimpanInStore";
import { openExternalLink, shareLinkItem } from "../../utils/linkActions";
import {
  notifyTogglePinToast,
  performDeleteCollectionWithUndo,
  performDeleteLinkWithUndo,
} from "../../utils/feedbackActions";
import {
  FolderQuickActionModal,
  FolderActionTarget,
} from "../ui/FolderQuickActionModal";
import {
  ItemQuickActionModal,
  ItemActionTarget,
} from "../ui/ItemQuickActionModal";
import { NeoConfirmModal } from "../ui/NeoConfirmModal";
import { ShareCollectionSheet } from "../sheets/ShareCollectionSheet";
import { CollectionFormSheet } from "../sheets/CollectionFormSheet";

export type { FolderActionTarget, ItemActionTarget };

interface QuickActionModalsHostProps {
  folderActionTarget: FolderActionTarget | null;
  onClearFolderAction: () => void;
  itemActionTarget: ItemActionTarget | null;
  onClearItemAction: () => void;
  deleteFolderFallbackTitle?: string;
  onAfterUpdateCollection?: (
    prevCollection: Collection,
    updatedData: { parentId?: string | null }
  ) => void;
}

/**
 * Shared long-press quick-action modal stack for folders and saved links.
 */
export function QuickActionModalsHost({
  folderActionTarget,
  onClearFolderAction,
  itemActionTarget,
  onClearItemAction,
  deleteFolderFallbackTitle = "Hapus Koleksi?",
  onAfterUpdateCollection,
}: QuickActionModalsHostProps) {
  const router = useRouter();
  const collections = useSimpanInStore((state) => state.collections);
  const items = useSimpanInStore((state) => state.items);
  const updateCollection = useSimpanInStore((state) => state.updateCollection);
  const togglePin = useSimpanInStore((state) => state.togglePin);

  const [editingCollection, setEditingCollection] = useState<Collection | null>(null);
  const [sharingCollection, setSharingCollection] = useState<Collection | null>(null);
  const [deletingCollection, setDeletingCollection] = useState<Collection | null>(null);
  const [deletingItem, setDeletingItem] = useState<SavedItem | null>(null);

  return (
    <>
      <FolderQuickActionModal
        visible={!!folderActionTarget}
        target={folderActionTarget}
        onClose={onClearFolderAction}
        onEdit={(col) => setEditingCollection(col)}
        onShare={(col) => setSharingCollection(col)}
        onDelete={(col) => setDeletingCollection(col)}
        onOpen={(col) => router.push(`/collection/${col.id}`)}
      />

      <ShareCollectionSheet
        visible={!!sharingCollection}
        collection={sharingCollection}
        items={items}
        subcollections={
          sharingCollection
            ? collections.filter((c) => c.parentId === sharingCollection.id)
            : []
        }
        onClose={() => setSharingCollection(null)}
      />

      <CollectionFormSheet
        visible={!!editingCollection}
        editingCollection={editingCollection}
        existingCollections={collections}
        onClose={() => setEditingCollection(null)}
        onSave={(data) => {
          const prev = editingCollection;
          if (prev) {
            updateCollection(prev.id, data);
          }
          setEditingCollection(null);
          if (prev && onAfterUpdateCollection) {
            onAfterUpdateCollection(prev, data);
          }
        }}
      />

      <NeoConfirmModal
        visible={!!deletingCollection}
        title={
          deletingCollection
            ? `Hapus "${deletingCollection.name}"?`
            : deleteFolderFallbackTitle
        }
        message="Koleksi ini akan dihapus. Semua tautan di dalamnya akan dipindahkan dengan aman ke koleksi 'Utama'."
        confirmText="Ya, Hapus"
        cancelText="Batal"
        isDestructive
        onConfirm={() => {
          if (deletingCollection) {
            performDeleteCollectionWithUndo(deletingCollection);
            setDeletingCollection(null);
          }
        }}
        onCancel={() => setDeletingCollection(null)}
      />

      <ItemQuickActionModal
        visible={!!itemActionTarget}
        target={itemActionTarget}
        onClose={onClearItemAction}
        onOpenLink={(it) => openExternalLink(it.url)}
        onTogglePin={(it) => {
          togglePin(it.id);
          notifyTogglePinToast(it.isPinned);
        }}
        onShare={(it) => shareLinkItem(it)}
        onDelete={(it) => setDeletingItem(it)}
        onOpenDetail={(it) => router.push(`/link/${it.id}`)}
      />

      <NeoConfirmModal
        visible={!!deletingItem}
        title="Hapus Simpanan?"
        message={
          deletingItem
            ? `Hapus "${deletingItem.title}"? Kamu bisa membatalkannya lewat tombol Urungkan.`
            : ""
        }
        confirmText="Ya, Hapus"
        cancelText="Batal"
        isDestructive
        onConfirm={() => {
          if (deletingItem) {
            performDeleteLinkWithUndo(deletingItem);
            setDeletingItem(null);
          }
        }}
        onCancel={() => setDeletingItem(null)}
      />
    </>
  );
}

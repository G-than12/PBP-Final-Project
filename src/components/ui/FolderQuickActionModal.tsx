import React, { useRef } from "react";
import {
  View,
  Text,
  Modal,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  Animated,
} from "react-native";
import * as Haptics from "expo-haptics";
import { Edit3, Share2, Trash2 } from "lucide-react-native";
import { Collection } from "../../types/models";
import { ManilaFolderCard, FolderLayoutRect } from "./ManilaFolderCard";
import { useModalTransition } from "./useModalTransition";

export interface FolderActionTarget {
  collection: Collection;
  itemCount: number;
  subcollectionCount?: number;
  freshCount?: number;
  isMain?: boolean;
  rect: FolderLayoutRect;
}

interface FolderQuickActionModalProps {
  visible: boolean;
  target: FolderActionTarget | null;
  onClose: () => void;
  onEdit: (collection: Collection) => void;
  onShare: (collection: Collection) => void;
  onDelete: (collection: Collection) => void;
  onOpen: (collection: Collection) => void;
}

export function FolderQuickActionModal({
  visible,
  target,
  onClose,
  onEdit,
  onShare,
  onDelete,
  onOpen,
}: FolderQuickActionModalProps) {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const { isRendered, progress } = useModalTransition(visible && !!target, {
    enterType: "spring",
    tension: 95,
    friction: 9,
    exitDurationMs: 170,
  });

  const cachedTargetRef = useRef<FolderActionTarget | null>(null);
  if (visible && target) {
    cachedTargetRef.current = target;
  }
  const activeTarget = cachedTargetRef.current;

  if (!isRendered || !activeTarget) return null;

  const rect = activeTarget.rect;
  const isFallback = !rect.width || !rect.height || rect.width <= 0;

  const cardWidth = isFallback ? 166 : rect.width;
  const cardHeight = isFallback ? 96 : rect.height;

  // Keep elevated card locked closely to its original window coordinates
  const cardTop = isFallback
    ? (screenHeight - cardHeight) / 2
    : Math.min(Math.max(48, rect.y), screenHeight - cardHeight - 28);
  const cardLeft = isFallback
    ? (screenWidth - cardWidth) / 2
    : Math.min(Math.max(14, rect.x), screenWidth - cardWidth - 14);

  const isLeftColumn = cardLeft + cardWidth / 2 < screenWidth / 2;
  const clusterTop = Math.max(10, cardTop - 22);

  // Compact bubble cluster hugging the top shoulder of the card
  const editLeft = isLeftColumn
    ? Math.max(10, cardLeft)
    : Math.min(screenWidth - 54, cardLeft + cardWidth - 44);
  const editTop = clusterTop;

  const shareLeft = isLeftColumn
    ? cardLeft + 50
    : cardLeft + cardWidth - 94;
  const shareTop = clusterTop - 4;

  const trashLeft = isLeftColumn
    ? cardLeft + 100
    : cardLeft + cardWidth - 144;
  const trashTop = clusterTop;

  const isSystem = activeTarget.collection.isSystem || activeTarget.collection.id === "inbox";

  const bubbleAnimStyle = {
    opacity: progress,
    transform: [
      {
        scale: progress.interpolate({
          inputRange: [0, 1],
          outputRange: [0.65, 1],
        }),
      },
    ],
  };

  return (
    <Modal
      transparent
      visible={isRendered}
      animationType="none"
      onRequestClose={onClose}
    >
      <Animated.View
        pointerEvents={visible ? "auto" : "none"}
        style={[styles.modalRoot, { opacity: progress }]}
      >
        {/* Dark Dimmed Backdrop */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Tutup menu opsi koleksi"
        >
          <View style={styles.dimLayer} />
        </Pressable>

        {/* Elevated Target Card in its exact position */}
        <Animated.View
          style={[
            styles.elevatedCardWrap,
            {
              top: cardTop,
              left: cardLeft,
              width: cardWidth,
              transform: [
                {
                  scale: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.97, 1],
                  }),
                },
              ],
            },
          ]}
        >
          <ManilaFolderCard
            collection={activeTarget.collection}
            itemCount={activeTarget.itemCount}
            subcollectionCount={activeTarget.subcollectionCount}
            freshCount={activeTarget.freshCount}
            isMain={activeTarget.isMain}
            onPress={() => {
              onClose();
              onOpen(activeTarget.collection);
            }}
          />
        </Animated.View>

        {/* Action Button 1: Edit (Pencil) */}
        <Animated.View
          style={[
            styles.actionAnchor,
            styles.editCircle,
            { top: editTop, left: editLeft },
            bubbleAnimStyle,
          ]}
        >
          <Pressable
            style={({ pressed }) => [
              styles.actionCircle,
              { backgroundColor: pressed ? "#F7CB54" : "#FFFFFF" },
            ]}
            onPress={() => {
              Haptics.selectionAsync();
              const targetCol = activeTarget.collection;
              onClose();
              setTimeout(() => onEdit(targetCol), 175);
            }}
            accessibilityLabel={`Edit ${activeTarget.collection.name}`}
          >
            <Edit3 size={20} color="#000000" strokeWidth={2.4} />
          </Pressable>
        </Animated.View>

        {/* Action Button 2: Share (Share2) */}
        <Animated.View
          style={[
            styles.actionAnchor,
            styles.shareCircle,
            { top: shareTop, left: shareLeft },
            bubbleAnimStyle,
          ]}
        >
          <Pressable
            style={({ pressed }) => [
              styles.actionCircle,
              { backgroundColor: pressed ? "#F7CB54" : "#FFFFFF" },
            ]}
            onPress={() => {
              Haptics.selectionAsync();
              const targetCol = activeTarget.collection;
              onClose();
              setTimeout(() => onShare(targetCol), 175);
            }}
            accessibilityLabel={`Bagikan ${activeTarget.collection.name}`}
          >
            <Share2 size={20} color="#000000" strokeWidth={2.4} />
          </Pressable>
        </Animated.View>

        {/* Action Button 3: Delete (Trash2) */}
        {!isSystem && (
          <Animated.View
            style={[
              styles.actionAnchor,
              styles.trashCircle,
              { top: trashTop, left: trashLeft },
              bubbleAnimStyle,
            ]}
          >
            <Pressable
              style={({ pressed }) => [
                styles.actionCircle,
                { backgroundColor: pressed ? "#FF4D6D" : "#FFFFFF" },
              ]}
              onPress={() => {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                const targetCol = activeTarget.collection;
                onClose();
                setTimeout(() => onDelete(targetCol), 175);
              }}
              accessibilityLabel={`Hapus ${activeTarget.collection.name}`}
            >
              {({ pressed }) => (
                <Trash2
                  size={20}
                  color={pressed ? "#FFFFFF" : "#000000"}
                  strokeWidth={2.4}
                />
              )}
            </Pressable>
          </Animated.View>
        )}
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
  },
  dimLayer: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.65)",
  },
  elevatedCardWrap: {
    position: "absolute",
    zIndex: 10,
  },
  actionAnchor: {
    position: "absolute",
  },
  actionCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000000",
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 6,
  },
  editCircle: {
    zIndex: 20,
  },
  shareCircle: {
    zIndex: 21,
  },
  trashCircle: {
    zIndex: 22,
  },
});

import React, { useRef } from "react";
import {
  View,
  Text,
  Modal,
  Pressable,
  StyleSheet,
  Dimensions,
  Platform,
  Animated,
} from "react-native";
import * as Haptics from "expo-haptics";
import { ExternalLink, Pin, Share2, Trash2 } from "lucide-react-native";
import { SavedItem } from "../../types/models";
import { FigmaItemCard, ItemLayoutRect } from "./FigmaItemCard";
import { useModalTransition } from "./useModalTransition";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

export interface ItemActionTarget {
  item: SavedItem;
  rect: ItemLayoutRect;
  layout?: "grid" | "horizontal";
}

interface ItemQuickActionModalProps {
  visible: boolean;
  target: ItemActionTarget | null;
  onClose: () => void;
  onOpenLink: (item: SavedItem) => void;
  onTogglePin: (item: SavedItem) => void;
  onShare: (item: SavedItem) => void;
  onDelete: (item: SavedItem) => void;
  onOpenDetail: (item: SavedItem) => void;
}

export function ItemQuickActionModal({
  visible,
  target,
  onClose,
  onOpenLink,
  onTogglePin,
  onShare,
  onDelete,
  onOpenDetail,
}: ItemQuickActionModalProps) {
  const { isRendered, progress } = useModalTransition(visible && !!target, {
    enterType: "spring",
    tension: 95,
    friction: 9,
    exitDurationMs: 170,
  });

  const cachedTargetRef = useRef<ItemActionTarget | null>(null);
  if (visible && target) {
    cachedTargetRef.current = target;
  }
  const activeTarget = cachedTargetRef.current;

  if (!isRendered || !activeTarget) return null;

  const rect = activeTarget.rect;
  const isFallback = !rect.width || !rect.height || rect.width <= 0;

  const cardWidth = isFallback ? 166 : rect.width;
  const cardHeight = isFallback ? 190 : rect.height;

  // Boundary-safe positioning
  const cardTop = isFallback
    ? (SCREEN_HEIGHT - cardHeight) / 2
    : Math.min(Math.max(36, rect.y), SCREEN_HEIGHT - cardHeight - 30);
  const cardLeft = isFallback
    ? (SCREEN_WIDTH - cardWidth) / 2
    : Math.min(Math.max(14, rect.x), SCREEN_WIDTH - cardWidth - 14);

  const isLeftColumn = cardLeft < 100;

  // Exact coordinates cascading around the card's shoulder
  const openLinkLeft = isLeftColumn
    ? cardLeft + 22
    : cardLeft + cardWidth - 66;
  const openLinkTop = cardTop - 26;

  const pinLeft = isLeftColumn
    ? cardLeft + 66
    : cardLeft + cardWidth - 110;
  const pinTop = cardTop - 18;

  const shareLeft = isLeftColumn
    ? cardLeft + 98
    : cardLeft - 32;
  const shareTop = cardTop + 24;

  const trashLeft = isLeftColumn
    ? cardLeft + 90
    : cardLeft - 24;
  const trashTop = cardTop + 72;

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
      statusBarTranslucent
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
          accessibilityLabel="Tutup menu opsi simpanan"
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
          <FigmaItemCard
            item={activeTarget.item}
            layout={activeTarget.layout}
            onPress={() => {
              onClose();
              onOpenDetail(activeTarget.item);
            }}
          />
        </Animated.View>

        {/* Action Button 1: Open Link (ExternalLink) */}
        <Animated.View
          style={[
            styles.actionAnchor,
            styles.circleB1,
            { top: openLinkTop, left: openLinkLeft },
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
              onClose();
              onOpenLink(activeTarget.item);
            }}
            accessibilityLabel="Buka tautan asli"
          >
            <ExternalLink size={20} color="#000000" strokeWidth={2.4} />
          </Pressable>
        </Animated.View>

        {/* Action Button 2: Pin / Unpin (Pin) */}
        <Animated.View
          style={[
            styles.actionAnchor,
            styles.circleB2,
            { top: pinTop, left: pinLeft },
            bubbleAnimStyle,
          ]}
        >
          <Pressable
            style={({ pressed }) => [
              styles.actionCircle,
              {
                backgroundColor: pressed
                  ? "#F7CB54"
                  : activeTarget.item.isPinned
                  ? "#F7CB54"
                  : "#FFFFFF",
              },
            ]}
            onPress={() => {
              Haptics.selectionAsync();
              onTogglePin(activeTarget.item);
              onClose();
            }}
            accessibilityLabel={activeTarget.item.isPinned ? "Lepas sematan" : "Sematkan simpanan"}
          >
            <Pin
              size={20}
              color="#000000"
              strokeWidth={2.4}
              fill={activeTarget.item.isPinned ? "#000000" : "none"}
            />
          </Pressable>
        </Animated.View>

        {/* Action Button 3: Share (Share2) */}
        <Animated.View
          style={[
            styles.actionAnchor,
            styles.circleB3,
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
              onClose();
              onShare(activeTarget.item);
            }}
            accessibilityLabel="Bagikan tautan"
          >
            <Share2 size={20} color="#000000" strokeWidth={2.4} />
          </Pressable>
        </Animated.View>

        {/* Action Button 4: Delete (Trash2) */}
        <Animated.View
          style={[
            styles.actionAnchor,
            styles.circleB4,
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
              const targetItem = activeTarget.item;
              onClose();
              setTimeout(() => onDelete(targetItem), 175);
            }}
            accessibilityLabel="Hapus simpanan"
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
  circleB1: {
    zIndex: 20,
  },
  circleB2: {
    zIndex: 21,
  },
  circleB3: {
    zIndex: 22,
  },
  circleB4: {
    zIndex: 23,
  },
});

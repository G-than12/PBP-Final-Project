import React, { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Pressable,
} from "react-native";
import { useIsFocused } from "expo-router";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Plus, Calendar } from "lucide-react-native";
import { THEME_LIGHT, THEME_DARK, NEO_SHADOW_SM } from "../../constants/theme";
import { useToastStore } from "../../store/useToastStore";

interface HomeSpeedDialFabProps {
  isDark: boolean;
  urgentDeadlinesCount: number;
  onOpenCalendar: () => void;
  onOpenSaveLink: () => void;
}

export function HomeSpeedDialFab({
  isDark,
  urgentDeadlinesCount,
  onOpenCalendar,
  onOpenSaveLink,
}: HomeSpeedDialFabProps) {
  const theme = isDark ? THEME_DARK : THEME_LIGHT;
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const fabBottom = Math.max(insets.bottom, 16) + 8;
  const dialBottom = fabBottom + 70;
  const [speedDialOpen, setSpeedDialOpen] = useState(false);

  useEffect(() => {
    if (!isFocused) return;
    return useToastStore.getState().registerBottomDock("fab");
  }, [isFocused]);
  const fabRotateAnim = useRef(new Animated.Value(0)).current;
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const bubble1Anim = useRef(new Animated.Value(0)).current;
  const bubble2Anim = useRef(new Animated.Value(0)).current;

  const closeSpeedDial = (callback?: () => void) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Animated.parallel([
      Animated.timing(fabRotateAnim, {
        toValue: 0,
        duration: 160,
        useNativeDriver: true,
      }),
      Animated.timing(backdropAnim, {
        toValue: 0,
        duration: 160,
        useNativeDriver: true,
      }),
      Animated.timing(bubble2Anim, {
        toValue: 0,
        duration: 120,
        useNativeDriver: true,
      }),
      Animated.timing(bubble1Anim, {
        toValue: 0,
        duration: 160,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setSpeedDialOpen(false);
      if (callback) callback();
    });
  };

  const toggleSpeedDial = () => {
    if (speedDialOpen) {
      closeSpeedDial();
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setSpeedDialOpen(true);
      Animated.parallel([
        Animated.timing(backdropAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.spring(fabRotateAnim, {
          toValue: 1,
          tension: 70,
          friction: 8,
          useNativeDriver: true,
        }),
        Animated.spring(bubble1Anim, {
          toValue: 1,
          tension: 80,
          friction: 7,
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(45),
          Animated.spring(bubble2Anim, {
            toValue: 1,
            tension: 80,
            friction: 7,
            useNativeDriver: true,
          }),
        ]),
      ]).start();
    }
  };

  return (
    <>
      {speedDialOpen && (
        <Animated.View
          style={[styles.speedDialBackdrop, { opacity: backdropAnim }]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => closeSpeedDial()}
            accessibilityRole="button"
            accessibilityLabel="Tutup menu tambah cepat"
          />
        </Animated.View>
      )}

      {speedDialOpen && (
        <View
          style={[styles.speedDialContainer, { bottom: dialBottom }]}
          pointerEvents="box-none"
        >
          <Animated.View
            style={[
              styles.speedDialRow,
              {
                opacity: bubble2Anim,
                transform: [
                  {
                    translateY: bubble2Anim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [24, 0],
                    }),
                  },
                  {
                    scale: bubble2Anim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.5, 1],
                    }),
                  },
                ],
              },
            ]}
          >
            <View
              style={[
                styles.speedDialLabelPill,
                { backgroundColor: theme.card },
              ]}
            >
              <Text
                style={[styles.speedDialLabelText, { color: theme.text }]}
                maxFontSizeMultiplier={1.25}
              >
                Kalender & Tenggat
              </Text>
            </View>
            <TouchableOpacity
              style={[styles.speedDialBubble, { backgroundColor: "#A6E3D1" }]}
              activeOpacity={0.8}
              onPress={() => closeSpeedDial(onOpenCalendar)}
              accessibilityRole="button"
              accessibilityLabel="Buka Kalender & Tenggat"
            >
              <Calendar size={22} color="#000000" strokeWidth={2.4} />
              {urgentDeadlinesCount > 0 && (
                <View style={styles.bubbleNotificationBadge}>
                  <Text
                    style={styles.bubbleNotificationText}
                    maxFontSizeMultiplier={1.15}
                  >
                    {urgentDeadlinesCount > 9 ? "9+" : urgentDeadlinesCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </Animated.View>

          <Animated.View
            style={[
              styles.speedDialRow,
              {
                opacity: bubble1Anim,
                transform: [
                  {
                    translateY: bubble1Anim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [14, 0],
                    }),
                  },
                  {
                    scale: bubble1Anim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.5, 1],
                    }),
                  },
                ],
              },
            ]}
          >
            <View
              style={[
                styles.speedDialLabelPill,
                { backgroundColor: theme.card },
              ]}
            >
              <Text
                style={[styles.speedDialLabelText, { color: theme.text }]}
                maxFontSizeMultiplier={1.25}
              >
                Simpan Tautan
              </Text>
            </View>
            <TouchableOpacity
              style={[styles.speedDialBubble, { backgroundColor: "#F7CB54" }]}
              activeOpacity={0.8}
              onPress={() => closeSpeedDial(onOpenSaveLink)}
              accessibilityRole="button"
              accessibilityLabel="Simpan Tautan Baru"
            >
              <Plus size={24} color="#000000" strokeWidth={3} />
            </TouchableOpacity>
          </Animated.View>
        </View>
      )}

      <TouchableOpacity
        style={[styles.fabBtn, { bottom: fabBottom }]}
        activeOpacity={0.85}
        onPress={toggleSpeedDial}
        accessibilityRole="button"
        accessibilityLabel={speedDialOpen ? "Tutup Menu Aksi" : "Buka Menu Aksi"}
        accessibilityState={{ expanded: speedDialOpen }}
      >
        <Animated.View
          style={{
            transform: [
              {
                rotate: fabRotateAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: ["0deg", "45deg"],
                }),
              },
            ],
          }}
        >
          <Plus size={28} color="#000000" strokeWidth={3} />
        </Animated.View>
      </TouchableOpacity>
    </>
  );
}

const styles = StyleSheet.create({
  fabBtn: {
    position: "absolute",
    bottom: 24,
    right: 20,
    width: 58,
    height: 58,
    borderRadius: 6,
    backgroundColor: "#F7CB54",
    borderWidth: 2,
    borderColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000000",
    shadowOffset: { width: 4, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 6,
    zIndex: 99,
  },
  speedDialBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    zIndex: 90,
  },
  speedDialContainer: {
    position: "absolute",
    bottom: 94,
    right: 20,
    zIndex: 95,
    gap: 14,
    alignItems: "flex-end",
  },
  speedDialRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  speedDialLabelPill: {
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    ...NEO_SHADOW_SM,
  },
  speedDialLabelText: {
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: -0.2,
  },
  speedDialBubble: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
    ...NEO_SHADOW_SM,
    position: "relative",
  },
  bubbleNotificationBadge: {
    position: "absolute",
    top: -5,
    right: -5,
    backgroundColor: "#EF4444",
    borderWidth: 1.5,
    borderColor: "#000000",
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  bubbleNotificationText: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "900",
  },
});

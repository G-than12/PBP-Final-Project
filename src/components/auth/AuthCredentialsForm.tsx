import React, { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Animated,
  PanResponder,
  Platform,
} from "react-native";
import Svg, { Path } from "react-native-svg";
import * as Haptics from "expo-haptics";
import { Mail, Lock, Eye, EyeOff, Cloud } from "lucide-react-native";
import { ThemePalette } from "../../constants/theme";
import { NeoCard } from "../ui/NeoCard";
import { NeoButton } from "../ui/NeoButton";
import { AuthFeedback, AuthFeedbackBanner } from "./AuthRecoveryViews";

function GoogleLogoIcon({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <Path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <Path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <Path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </Svg>
  );
}

interface AuthCredentialsFormProps {
  isDark: boolean;
  theme: ThemePalette;
  authMode: "login" | "register";
  email: string;
  password: string;
  showPassword: boolean;
  isLoading: boolean;
  isGoogleLoading: boolean;
  lockoutSeconds: number;
  feedback: AuthFeedback | null;
  onSwitchMode: (mode: "login" | "register") => void;
  onChangeEmail: (val: string) => void;
  onChangePassword: (val: string) => void;
  onToggleShowPassword: () => void;
  onForgotPassword: () => void;
  onGoogleSignIn: () => void;
  onSubmit: () => void;
}

export function AuthCredentialsForm({
  isDark,
  theme,
  authMode,
  email,
  password,
  showPassword,
  isLoading,
  isGoogleLoading,
  lockoutSeconds,
  feedback,
  onSwitchMode,
  onChangeEmail,
  onChangePassword,
  onToggleShowPassword,
  onForgotPassword,
  onGoogleSignIn,
  onSubmit,
}: AuthCredentialsFormProps) {
  const [tabTrackWidth, setTabTrackWidth] = useState(0);
  const useNative = Platform.OS !== "web";
  const tabSlideAnim = useRef(
    new Animated.Value(authMode === "register" ? 1 : 0),
  ).current;

  const switchModeRef = useRef(onSwitchMode);
  switchModeRef.current = onSwitchMode;

  useEffect(() => {
    Animated.spring(tabSlideAnim, {
      toValue: authMode === "register" ? 1 : 0,
      tension: 115,
      friction: 13,
      overshootClamping: true,
      useNativeDriver: useNative,
    }).start();
  }, [authMode, tabSlideAnim, useNative]);

  const authSwipePanResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dx) > 18 &&
        Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.4,
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dx < -32 || gesture.vx < -0.35) {
          switchModeRef.current("register");
        } else if (gesture.dx > 32 || gesture.vx > 0.35) {
          switchModeRef.current("login");
        }
      },
    }),
  ).current;

  const tabPillWidth = Math.max(0, (tabTrackWidth - 4) / 2);

  return (
    <>
      {/* Google Quick OAuth Button */}
      <NeoButton
        variant="secondary"
        size="lg"
        style={[
          styles.googleBtn,
          !(isLoading || isGoogleLoading) && {
            backgroundColor: theme.surface,
          },
        ]}
        onPress={onGoogleSignIn}
        disabled={isLoading || isGoogleLoading}
        icon={<GoogleLogoIcon size={18} />}
      >
        {isGoogleLoading ? "Menghubungkan Google..." : "Lanjut dengan Google"}
      </NeoButton>

      <View style={styles.orDividerRow}>
        <View
          style={[styles.orDividerLine, { backgroundColor: theme.border }]}
        />
        <Text style={[styles.orDividerText, { color: theme.textMuted }]}>
          atau dengan email
        </Text>
        <View
          style={[styles.orDividerLine, { backgroundColor: theme.border }]}
        />
      </View>

      {/* Segmented Mode Switcher with Sliding Pill */}
      <View
        {...authSwipePanResponder.panHandlers}
        style={[
          styles.tabRow,
          {
            backgroundColor: theme.cardSecondary,
            borderColor: isDark ? "#4A4640" : "#000000",
          },
        ]}
      >
        <View
          style={styles.tabInner}
          onLayout={(e) => setTabTrackWidth(e.nativeEvent.layout.width)}
        >
          {tabPillWidth > 0 && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.tabSliderPill,
                {
                  width: tabPillWidth,
                  transform: [
                    {
                      translateX: tabSlideAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, tabPillWidth + 4],
                      }),
                    },
                  ],
                },
              ]}
            />
          )}

          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.tabBtn}
            onPress={() => onSwitchMode("login")}
          >
            <Text
              style={[
                styles.tabText,
                { color: authMode === "login" ? "#000000" : theme.textMuted },
              ]}
            >
              Masuk
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.tabBtn}
            onPress={() => onSwitchMode("register")}
          >
            <Text
              style={[
                styles.tabText,
                {
                  color: authMode === "register" ? "#000000" : theme.textMuted,
                },
              ]}
            >
              Daftar Akun
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Form Card */}
      <NeoCard color={theme.card} style={styles.formCard}>
        <Text style={[styles.inputLabel, { color: theme.text }]}>Email</Text>
        <View
          style={[
            styles.inputBox,
            {
              backgroundColor: theme.cardSecondary,
              borderColor: isDark ? "#4A4640" : "#000000",
            },
          ]}
        >
          <Mail size={16} color={theme.textMuted} />
          <TextInput
            style={[styles.inputField, { color: theme.text }]}
            placeholder="nama@email.com"
            placeholderTextColor={theme.textSecondary}
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={onChangeEmail}
          />
        </View>

        <View style={styles.passwordLabelRow}>
          <Text
            style={[styles.inputLabel, { color: theme.text, marginBottom: 0 }]}
          >
            Kata Sandi
          </Text>
          {authMode === "login" && (
            <TouchableOpacity
              onPress={() => {
                Haptics.selectionAsync();
                onForgotPassword();
              }}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Text
                style={[
                  styles.forgotLinkText,
                  { color: isDark ? "#F7CB54" : "#2563EB" },
                ]}
              >
                Lupa kata sandi?
              </Text>
            </TouchableOpacity>
          )}
        </View>
        <View
          style={[
            styles.inputBox,
            {
              backgroundColor: theme.cardSecondary,
              borderColor: isDark ? "#4A4640" : "#000000",
            },
          ]}
        >
          <Lock size={16} color={theme.textMuted} />
          <TextInput
            style={[styles.inputField, { color: theme.text }]}
            placeholder="Minimal 6 karakter"
            placeholderTextColor={theme.textSecondary}
            secureTextEntry={!showPassword}
            value={password}
            onChangeText={onChangePassword}
          />
          <TouchableOpacity
            onPress={onToggleShowPassword}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            {showPassword ? (
              <EyeOff size={16} color={theme.textMuted} />
            ) : (
              <Eye size={16} color={theme.textMuted} />
            )}
          </TouchableOpacity>
        </View>

        <AuthFeedbackBanner feedback={feedback} />

        <View style={styles.submitWrap}>
          <NeoButton
            variant="yellow"
            size="lg"
            onPress={onSubmit}
            disabled={
              isLoading ||
              isGoogleLoading ||
              (authMode === "login" && lockoutSeconds > 0)
            }
            icon={<Cloud size={18} color="#000000" />}
          >
            {isLoading
              ? "Memproses..."
              : authMode === "login" && lockoutSeconds > 0
                ? `Tunggu ${lockoutSeconds} detik...`
                : authMode === "login"
                  ? "Masuk & Sinkronkan"
                  : "Daftar Sekarang"}
          </NeoButton>
        </View>
      </NeoCard>
    </>
  );
}

const styles = StyleSheet.create({
  googleBtn: {
    width: "100%",
  },
  orDividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginVertical: 14,
  },
  orDividerLine: {
    flex: 1,
    height: 1.5,
  },
  orDividerText: {
    fontSize: 12,
    fontWeight: "700",
  },
  tabRow: {
    borderWidth: 2,
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
  },
  tabInner: {
    flexDirection: "row",
    position: "relative",
    gap: 4,
  },
  tabSliderPill: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "#F7CB54",
    borderWidth: 1.5,
    borderColor: "#000000",
    borderRadius: 8,
    zIndex: 1,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: "center",
    zIndex: 2,
  },
  tabText: {
    fontSize: 13,
    fontWeight: "800",
  },
  formCard: {
    padding: 18,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "800",
    marginBottom: 6,
  },
  passwordLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
    marginBottom: 6,
  },
  forgotLinkText: {
    fontSize: 12,
    fontWeight: "800",
  },
  inputBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 2,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  inputField: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    paddingVertical: 2,
  },
  submitWrap: {
    marginTop: 18,
  },
});

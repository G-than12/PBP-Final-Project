import React from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from "react-native";
import * as Haptics from "expo-haptics";
import {
  Cloud,
  KeyRound,
  Lock,
  Eye,
  EyeOff,
  Mail,
  RefreshCw,
} from "lucide-react-native";
import { ThemePalette } from "../../constants/theme";
import { NeoCard } from "../ui/NeoCard";
import { NeoButton } from "../ui/NeoButton";

export interface AuthFeedback {
  type: "error" | "success" | "info";
  text: string;
}

export function AuthFeedbackBanner({
  feedback,
}: {
  feedback: AuthFeedback | null;
}) {
  if (!feedback) return null;
  return (
    <View
      style={[
        styles.feedbackBox,
        {
          backgroundColor:
            feedback.type === "error"
              ? "#FEE2E2"
              : feedback.type === "success"
                ? "#A6E3D1"
                : "#FFE7A3",
        },
      ]}
    >
      <Text style={styles.feedbackText}>{feedback.text}</Text>
    </View>
  );
}

interface SharedAuthCardProps {
  isDark: boolean;
  theme: ThemePalette;
  isLoading: boolean;
  feedback: AuthFeedback | null;
}

interface AuthOtpCardProps extends SharedAuthCardProps {
  otpCode: string;
  resendCooldown: number;
  onChangeOtpCode: (val: string) => void;
  onVerifyOtp: () => void;
  onResendOtp: () => void;
}

export function AuthOtpCard({
  isDark,
  theme,
  isLoading,
  feedback,
  otpCode,
  resendCooldown,
  onChangeOtpCode,
  onVerifyOtp,
  onResendOtp,
}: AuthOtpCardProps) {
  return (
    <NeoCard color={theme.card} style={styles.formCard}>
      <Text style={[styles.inputLabel, { color: theme.text }]}>
        Kode Verifikasi (6 Digit)
      </Text>
      <View
        style={[
          styles.inputBox,
          {
            backgroundColor: theme.cardSecondary,
            borderColor: isDark ? "#4A4640" : "#000000",
          },
        ]}
      >
        <KeyRound size={16} color={theme.textMuted} />
        <TextInput
          style={[styles.otpField, { color: theme.text }]}
          placeholder="123456"
          placeholderTextColor={theme.textSecondary}
          keyboardType="number-pad"
          maxLength={6}
          value={otpCode}
          onChangeText={(txt) => onChangeOtpCode(txt.replace(/[^0-9]/g, ""))}
        />
      </View>

      <AuthFeedbackBanner feedback={feedback} />

      <View style={styles.submitWrap}>
        <NeoButton
          variant="yellow"
          size="lg"
          onPress={onVerifyOtp}
          disabled={isLoading || otpCode.length < 6}
          icon={<Cloud size={18} color="#000000" />}
        >
          {isLoading ? "Memverifikasi..." : "Verifikasi & Masuk"}
        </NeoButton>
      </View>

      <TouchableOpacity
        onPress={onResendOtp}
        disabled={resendCooldown > 0}
        style={styles.resendBtn}
      >
        <RefreshCw
          size={13}
          color={resendCooldown > 0 ? theme.textSecondary : theme.text}
        />
        <Text
          style={[
            styles.resendText,
            {
              color: resendCooldown > 0 ? theme.textSecondary : theme.text,
            },
          ]}
        >
          {resendCooldown > 0
            ? `Kirim ulang kode dalam ${resendCooldown} dtk`
            : "Kirim ulang kode OTP"}
        </Text>
      </TouchableOpacity>
    </NeoCard>
  );
}

interface AuthRecoveryRequestCardProps extends SharedAuthCardProps {
  email: string;
  onChangeEmail: (val: string) => void;
  onRequestReset: () => void;
  onBackToLogin: () => void;
}

export function AuthRecoveryRequestCard({
  isDark,
  theme,
  isLoading,
  feedback,
  email,
  onChangeEmail,
  onRequestReset,
  onBackToLogin,
}: AuthRecoveryRequestCardProps) {
  return (
    <NeoCard color={theme.card} style={styles.formCard}>
      <Text style={[styles.inputLabel, { color: theme.text }]}>Email Akun</Text>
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

      <AuthFeedbackBanner feedback={feedback} />

      <View style={styles.submitWrap}>
        <NeoButton
          variant="yellow"
          size="lg"
          onPress={onRequestReset}
          disabled={isLoading}
          icon={<Mail size={18} color="#000000" />}
        >
          {isLoading ? "Mengirim..." : "Kirim Email Reset Sandi"}
        </NeoButton>
      </View>

      <TouchableOpacity
        onPress={() => {
          Haptics.selectionAsync();
          onBackToLogin();
        }}
        style={styles.resendBtn}
      >
        <Text style={[styles.resendText, { color: theme.textMuted }]}>
          Kembali ke halaman Masuk
        </Text>
      </TouchableOpacity>
    </NeoCard>
  );
}

interface AuthRecoveryVerifyCardProps extends SharedAuthCardProps {
  recoveryOtpCode: string;
  resendCooldown: number;
  onChangeRecoveryOtpCode: (val: string) => void;
  onVerifyRecoveryOtp: () => void;
  onCheckRecoverySession: () => void;
  onResendPasswordReset: () => void;
}

export function AuthRecoveryVerifyCard({
  isDark,
  theme,
  isLoading,
  feedback,
  recoveryOtpCode,
  resendCooldown,
  onChangeRecoveryOtpCode,
  onVerifyRecoveryOtp,
  onCheckRecoverySession,
  onResendPasswordReset,
}: AuthRecoveryVerifyCardProps) {
  return (
    <NeoCard color={theme.card} style={styles.formCard}>
      <Text style={[styles.inputLabel, { color: theme.text }]}>
        Kode Reset (6 Digit Opsional)
      </Text>
      <View
        style={[
          styles.inputBox,
          {
            backgroundColor: theme.cardSecondary,
            borderColor: isDark ? "#4A4640" : "#000000",
          },
        ]}
      >
        <KeyRound size={16} color={theme.textMuted} />
        <TextInput
          style={[styles.otpField, { color: theme.text }]}
          placeholder="123456"
          placeholderTextColor={theme.textSecondary}
          keyboardType="number-pad"
          maxLength={6}
          value={recoveryOtpCode}
          onChangeText={(txt) =>
            onChangeRecoveryOtpCode(txt.replace(/[^0-9]/g, ""))
          }
        />
      </View>

      <AuthFeedbackBanner feedback={feedback} />

      <View style={styles.submitWrap}>
        <NeoButton
          variant="yellow"
          size="lg"
          onPress={onVerifyRecoveryOtp}
          disabled={isLoading || recoveryOtpCode.length < 6}
          icon={<KeyRound size={18} color="#000000" />}
        >
          {isLoading ? "Memverifikasi..." : "Verifikasi Kode OTP"}
        </NeoButton>
      </View>

      <TouchableOpacity
        onPress={onCheckRecoverySession}
        disabled={isLoading}
        style={styles.resendBtn}
      >
        <Text style={[styles.resendText, { color: theme.text }]}>
          Sudah klik tautan reset di email? Lanjutkan →
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        onPress={onResendPasswordReset}
        disabled={resendCooldown > 0}
        style={styles.resendBtn}
      >
        <RefreshCw
          size={13}
          color={resendCooldown > 0 ? theme.textSecondary : theme.text}
        />
        <Text
          style={[
            styles.resendText,
            {
              color: resendCooldown > 0 ? theme.textSecondary : theme.text,
            },
          ]}
        >
          {resendCooldown > 0
            ? `Kirim ulang email dalam ${resendCooldown} dtk`
            : "Kirim ulang email reset"}
        </Text>
      </TouchableOpacity>
    </NeoCard>
  );
}

interface AuthNewPasswordCardProps extends SharedAuthCardProps {
  newPassword: string;
  confirmNewPassword: string;
  showNewPassword: boolean;
  showConfirmPassword: boolean;
  onChangeNewPassword: (val: string) => void;
  onChangeConfirmNewPassword: (val: string) => void;
  onToggleShowNewPassword: () => void;
  onToggleShowConfirmPassword: () => void;
  onUpdatePassword: () => void;
}

export function AuthNewPasswordCard({
  isDark,
  theme,
  isLoading,
  feedback,
  newPassword,
  confirmNewPassword,
  showNewPassword,
  showConfirmPassword,
  onChangeNewPassword,
  onChangeConfirmNewPassword,
  onToggleShowNewPassword,
  onToggleShowConfirmPassword,
  onUpdatePassword,
}: AuthNewPasswordCardProps) {
  return (
    <NeoCard color={theme.card} style={styles.formCard}>
      <Text style={[styles.inputLabel, { color: theme.text }]}>
        Kata Sandi Baru
      </Text>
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
          secureTextEntry={!showNewPassword}
          value={newPassword}
          onChangeText={onChangeNewPassword}
        />
        <TouchableOpacity
          onPress={onToggleShowNewPassword}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          {showNewPassword ? (
            <EyeOff size={16} color={theme.textMuted} />
          ) : (
            <Eye size={16} color={theme.textMuted} />
          )}
        </TouchableOpacity>
      </View>

      <Text style={[styles.inputLabel, { color: theme.text, marginTop: 12 }]}>
        Ulangi Kata Sandi Baru
      </Text>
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
          placeholder="Ketik ulang kata sandi baru"
          placeholderTextColor={theme.textSecondary}
          secureTextEntry={!showConfirmPassword}
          value={confirmNewPassword}
          onChangeText={onChangeConfirmNewPassword}
        />
        <TouchableOpacity
          onPress={onToggleShowConfirmPassword}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          {showConfirmPassword ? (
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
          onPress={onUpdatePassword}
          disabled={isLoading}
          icon={<Cloud size={18} color="#000000" />}
        >
          {isLoading ? "Menyimpan..." : "Simpan Kata Sandi Baru"}
        </NeoButton>
      </View>
    </NeoCard>
  );
}

const styles = StyleSheet.create({
  formCard: {
    padding: 18,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "800",
    marginBottom: 6,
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
  otpField: {
    flex: 1,
    fontSize: 20,
    fontWeight: "900",
    letterSpacing: 6,
    paddingVertical: 2,
  },
  submitWrap: {
    marginTop: 18,
  },
  feedbackBox: {
    marginTop: 14,
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  feedbackText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#000000",
    lineHeight: 17,
  },
  resendBtn: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 6,
  },
  resendText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
});

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Animated,
  Platform,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { ChevronLeft } from "lucide-react-native";
import { useSimpanInStore } from "../src/store/useSimpanInStore";
import { THEME_LIGHT, THEME_DARK } from "../src/constants/theme";
import { SimpanInMascot } from "../src/components/ui/SimpanInMascot";
import { safeBack } from "../src/utils/navigation";
import { getErrorMessage } from "../src/utils/errors";
import { dismissKeyboardSafe } from "../src/utils/keyboard";
import { useSmoothKeyboard } from "../src/components/ui/useSmoothKeyboard";
import { showNeoToast } from "../src/store/useToastStore";
import {
  getConfiguredSupabaseUrl,
  getSupabaseClient,
  getSupabaseUnavailableMessage,
  isSupabaseConfigured,
} from "../src/lib/supabase";
import {
  applyRecoverySessionFromUrl,
  completeOAuthSessionFromUrl,
  getAuthRedirectUrl,
  getCurrentSupabaseUser,
  signInWithGoogleSupabase,
  signInWithSupabase,
  signUpWithSupabase,
  verifySignupOtp,
  resendSignupOtp,
  sendPasswordResetEmail,
  verifyRecoveryOtp,
  updateSupabasePassword,
  translateAuthError,
  SupabaseUserInfo,
} from "../src/services/supabaseSync";
import { parseSupabaseAuthRedirectUrl } from "../src/utils/syncMerge";
import {
  isPasswordRecoveryPending,
  runFullCloudSync,
  setPasswordRecoveryPending,
} from "../src/services/cloudSyncCoordinator";
import {
  AuthFeedback,
  AuthNewPasswordCard,
  AuthOtpCard,
  AuthRecoveryRequestCard,
  AuthRecoveryVerifyCard,
} from "../src/components/auth/AuthRecoveryViews";
import { AuthCredentialsForm } from "../src/components/auth/AuthCredentialsForm";

WebBrowser.maybeCompleteAuthSession();

const MAX_LOGIN_ATTEMPTS = 3;
const LOCKOUT_DURATION_SECONDS = 30;
const RESEND_OTP_COOLDOWN_SECONDS = 60;

export default function AuthScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ from?: string }>();
  const fromOnboarding = params.from === "onboarding";
  const initialRecovery = isPasswordRecoveryPending();

  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  const setCloudSync = useSimpanInStore((state) => state.setCloudSync);
  const prepareWorkspaceForAuthenticatedUser = useSimpanInStore(
    (state) => state.prepareWorkspaceForAuthenticatedUser
  );

  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const isSubmittingEmailRef = useRef(false);
  const completingOAuthRef = useRef(false);

  // OTP Verification state
  const [otpStep, setOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);

  // Forgot Password / Recovery state
  const [recoveryStep, setRecoveryStep] = useState<
    null | "request" | "verify" | "new_password"
  >(initialRecovery ? "new_password" : null);
  const [recoveryOtpCode, setRecoveryOtpCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Login rate limit state (max 3 attempts -> 30s cooldown)
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);
  const { fallbackPaddingAnim, onContainerLayout } = useSmoothKeyboard({
    enabled: true,
  });

  const [feedback, setFeedback] = useState<AuthFeedback | null>(
    initialRecovery
      ? {
          type: "info",
          text: "Sesi pemulihan aktif. Silakan buat kata sandi baru untuk akunmu.",
        }
      : null
  );

  const switchAuthMode = useCallback(
    (nextMode: "login" | "register") => {
      if (nextMode === authMode) return;
      Haptics.selectionAsync();
      dismissKeyboardSafe();
      setAuthMode(nextMode);
      setFeedback(null);
    },
    [authMode]
  );

  const finishAuthNavigation = useCallback(() => {
    dismissKeyboardSafe();
    setPasswordRecoveryPending(false);
    if (fromOnboarding) {
      router.replace("/home");
    } else {
      safeBack(router, "/settings");
    }
  }, [fromOnboarding, router]);

  const showFeedback = (
    type: "error" | "success" | "info",
    _title: string,
    text: string
  ) => {
    setFeedback({ type, text });
    if (type === "error") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } else if (type === "success") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  };

  const completeAuthWorkspaceAndToast = useCallback(
    async (user: SupabaseUserInfo, message: string) => {
      const prevCloudSync = useSimpanInStore.getState().settings.cloudSyncEnabled;
      if (user.id) {
        prepareWorkspaceForAuthenticatedUser(
          user.id,
          getConfiguredSupabaseUrl()
        );
      }
      setCloudSync(true);
      try {
        await runFullCloudSync({ enableCloudSync: true });
      } catch (err) {
        setCloudSync(prevCloudSync);
        throw err;
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showNeoToast({
        message,
        tone: "success",
        durationMs: 3400,
      });
      finishAuthNavigation();
    },
    [
      finishAuthNavigation,
      prepareWorkspaceForAuthenticatedUser,
      setCloudSync,
    ]
  );

  const finalizeAuthenticatedUser = useCallback(
    async (user: SupabaseUserInfo, provider: "google" | "oauth" = "oauth") => {
      if (completingOAuthRef.current) return;
      completingOAuthRef.current = true;
      try {
        if (Platform.OS === "web" && typeof window !== "undefined") {
          const cleanUrl = `${window.location.pathname}${
            fromOnboarding ? "?from=onboarding" : ""
          }`;
          window.history.replaceState(null, "", cleanUrl);
        }
        const msg =
          provider === "google"
            ? user.email
              ? `Berhasil masuk dengan Google (${user.email})`
              : "Berhasil masuk dengan Google"
            : user.email
            ? `Berhasil masuk sebagai ${user.email}`
            : "Berhasil masuk · Cloud tersinkron";
        await completeAuthWorkspaceAndToast(user, msg);
      } catch (err: unknown) {
        completingOAuthRef.current = false;
        showFeedback("error", "Sinkronisasi Gagal", translateAuthError(err));
      } finally {
        setIsGoogleLoading(false);
      }
    },
    [completeAuthWorkspaceAndToast, fromOnboarding]
  );

  useEffect(() => {
    const handleIncomingAuthUrl = (incomingUrl: string | null | undefined) => {
      if (!incomingUrl) return;
      const parsed = parseSupabaseAuthRedirectUrl(incomingUrl);
      if (
        !parsed.error &&
        !parsed.errorDescription &&
        !parsed.isRecovery &&
        !parsed.accessToken &&
        !parsed.code
      ) {
        return;
      }

      if (Platform.OS === "web" && typeof window !== "undefined") {
        const cleanUrl = `${window.location.pathname}${
          fromOnboarding ? "?from=onboarding" : ""
        }`;
        window.history.replaceState(null, "", cleanUrl);
      }

      if (parsed.error || parsed.errorDescription) {
        setFeedback({
          type: "error",
          text: translateAuthError({
            message: parsed.errorDescription || parsed.error,
          }),
        });
      } else if (parsed.isRecovery) {
        setIsLoading(true);
        applyRecoverySessionFromUrl(incomingUrl)
          .then((verified) => {
            if (verified) {
              setPasswordRecoveryPending(true);
              setOtpStep(false);
              setRecoveryStep("new_password");
              setFeedback({
                type: "info",
                text: "Tautan pemulihan terverifikasi. Silakan buat kata sandi baru.",
              });
            }
          })
          .catch((err) => {
            setPasswordRecoveryPending(false);
            setFeedback({
              type: "error",
              text: translateAuthError(err),
            });
          })
          .finally(() => {
            setIsLoading(false);
          });
      } else if (parsed.accessToken || parsed.code) {
        setIsGoogleLoading(true);
        completeOAuthSessionFromUrl(incomingUrl)
          .then((user) => {
            if (user) {
              return finalizeAuthenticatedUser(user, "google");
            }
            setIsGoogleLoading(false);
          })
          .catch((err) => {
            setIsGoogleLoading(false);
            setFeedback({
              type: "error",
              text: translateAuthError(err),
            });
          });
      }
    };

    if (Platform.OS === "web" && typeof window !== "undefined") {
      handleIncomingAuthUrl(window.location.href);
    }

    let urlSub: { remove: () => void } | null = null;
    if (Platform.OS !== "web") {
      Linking.getInitialURL()
        .then((initialUrl) => handleIncomingAuthUrl(initialUrl))
        .catch(() => {});
      urlSub = Linking.addEventListener("url", (event) => {
        handleIncomingAuthUrl(event.url);
      });
    }

    const client = getSupabaseClient();
    if (!client) {
      return () => {
        urlSub?.remove();
      };
    }
    const { data } = client.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        setPasswordRecoveryPending(true);
        setOtpStep(false);
        setRecoveryStep("new_password");
        setFeedback({
          type: "info",
          text: "Tautan pemulihan terverifikasi. Silakan buat kata sandi baru.",
        });
        return;
      }
      if (
        event === "SIGNED_IN" &&
        session?.user &&
        !isSubmittingEmailRef.current &&
        !isPasswordRecoveryPending()
      ) {
        const provider =
          session.user.app_metadata?.provider === "google"
            ? "google"
            : "oauth";
        void finalizeAuthenticatedUser(
          {
            id: session.user.id,
            email: session.user.email || "",
          },
          provider
        );
      }
    });
    return () => {
      urlSub?.remove();
      data.subscription.unsubscribe();
    };
  }, [finalizeAuthenticatedUser, fromOnboarding]);

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const timer = setInterval(() => {
      setLockoutSeconds((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockoutSeconds]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const getRecoveryRedirectUrl = (): string | undefined => {
    try {
      return getAuthRedirectUrl();
    } catch {
      return undefined;
    }
  };

  const handleGoogleSignIn = async () => {
    setFeedback(null);
    if (!isSupabaseConfigured) {
      showFeedback(
        "error",
        "Cloud Belum Siap",
        getSupabaseUnavailableMessage()
      );
      return;
    }

    Haptics.selectionAsync();
    setIsGoogleLoading(true);
    try {
      const res = await signInWithGoogleSupabase({ fromOnboarding });
      if (res.status === "signed_in") {
        await finalizeAuthenticatedUser(res.user, "google");
      } else if (res.status === "cancelled") {
        setIsGoogleLoading(false);
      }
    } catch (err: unknown) {
      setIsGoogleLoading(false);
      showFeedback("error", "Gagal Masuk dengan Google", translateAuthError(err));
    }
  };

  const handleSubmit = async () => {
    setFeedback(null);

    if (!isSupabaseConfigured) {
      showFeedback(
        "error",
        "Cloud Belum Siap",
        getSupabaseUnavailableMessage()
      );
      return;
    }

    if (authMode === "login" && lockoutSeconds > 0) {
      showFeedback(
        "error",
        "Terlalu Banyak Percobaan",
        `Silakan tunggu ${lockoutSeconds} detik sebelum mencoba masuk kembali.`
      );
      return;
    }

    if (!email.trim() || !password) {
      showFeedback(
        "error",
        "Data Belum Lengkap",
        "Mohon isi email dan kata sandi terlebih dahulu."
      );
      return;
    }

    if (authMode === "register" && password.length < 6) {
      showFeedback(
        "error",
        "Kata Sandi Terlalu Pendek",
        "Kata sandi minimal 6 karakter."
      );
      return;
    }

    Haptics.selectionAsync();
    isSubmittingEmailRef.current = true;
    setIsLoading(true);
    try {
      if (authMode === "login") {
        const signedInUser = await signInWithSupabase(email, password);
        setFailedAttempts(0);
        setLockoutSeconds(0);
        await completeAuthWorkspaceAndToast(
          signedInUser,
          signedInUser.email
            ? `Berhasil masuk sebagai ${signedInUser.email}`
            : "Berhasil masuk · Cloud tersinkron"
        );
      } else {
        const res = await signUpWithSupabase(email, password);
        if (res.needsEmailConfirmation) {
          setOtpStep(true);
          setOtpCode("");
          setResendCooldown(RESEND_OTP_COOLDOWN_SECONDS);
          showFeedback(
            "info",
            "Masukkan Kode OTP",
            `Kode verifikasi 6 digit telah dikirim ke ${email.trim()}. Cek kotak masuk atau folder Spam.`
          );
        } else if (res.user) {
          await completeAuthWorkspaceAndToast(
            res.user,
            res.user.email
              ? `Akun dibuat & masuk sebagai ${res.user.email}`
              : "Akun berhasil dibuat · Cloud aktif"
          );
        } else {
          showFeedback(
            "error",
            "Gagal Mendaftar",
            "Tidak dapat membuat akun. Coba gunakan email lain."
          );
        }
      }
    } catch (err: unknown) {
      const rawMsg = getErrorMessage(err, "").toLowerCase();
      if (authMode === "login" && rawMsg.includes("email not confirmed")) {
        setOtpStep(true);
        setOtpCode("");
        let otpResent = false;
        try {
          await resendSignupOtp(email);
          otpResent = true;
          setResendCooldown(RESEND_OTP_COOLDOWN_SECONDS);
        } catch {
          otpResent = false;
        }
        showFeedback(
          "info",
          "Verifikasi Email Diperlukan",
          otpResent
            ? `Akun belum diverifikasi. Kami telah mengirim ulang kode OTP ke ${email.trim()}.`
            : `Akun belum diverifikasi. Masukkan kode OTP dari emailmu atau tekan Kirim Ulang di ${email.trim()}.`
        );
      } else if (authMode === "login" && rawMsg.includes("invalid login credentials")) {
        const nextAttempts = failedAttempts + 1;
        if (nextAttempts >= MAX_LOGIN_ATTEMPTS) {
          setFailedAttempts(0);
          setLockoutSeconds(LOCKOUT_DURATION_SECONDS);
          showFeedback(
            "error",
            "Terlalu Banyak Percobaan",
            `Salah kata sandi ${MAX_LOGIN_ATTEMPTS} kali. Silakan tunggu ${LOCKOUT_DURATION_SECONDS} detik.`
          );
        } else {
          setFailedAttempts(nextAttempts);
          const remaining = MAX_LOGIN_ATTEMPTS - nextAttempts;
          showFeedback(
            "error",
            "Gagal Masuk",
            `Email atau kata sandi salah. Sisa ${remaining} percobaan sebelum jeda ${LOCKOUT_DURATION_SECONDS} detik.`
          );
        }
      } else {
        showFeedback(
          "error",
          authMode === "login" ? "Gagal Masuk" : "Gagal Mendaftar",
          translateAuthError(err)
        );
      }
    } finally {
      isSubmittingEmailRef.current = false;
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    setFeedback(null);
    const cleanOtp = otpCode.trim();
    if (cleanOtp.length < 6) {
      showFeedback(
        "error",
        "Kode OTP Belum Lengkap",
        "Masukkan 6 digit kode OTP dari emailmu."
      );
      return;
    }

    Haptics.selectionAsync();
    isSubmittingEmailRef.current = true;
    setIsLoading(true);
    try {
      const verifiedUser = await verifySignupOtp(email, cleanOtp);
      await completeAuthWorkspaceAndToast(
        verifiedUser,
        verifiedUser.email
          ? `Email terverifikasi · Masuk sebagai ${verifiedUser.email}`
          : "Email terverifikasi · Berhasil masuk"
      );
    } catch (err: unknown) {
      showFeedback("error", "Verifikasi Gagal", translateAuthError(err));
    } finally {
      isSubmittingEmailRef.current = false;
      setIsLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0) return;
    setFeedback(null);
    Haptics.selectionAsync();
    try {
      await resendSignupOtp(email);
      setResendCooldown(RESEND_OTP_COOLDOWN_SECONDS);
      showFeedback(
        "success",
        "Kode Terkirim",
        `Kode OTP baru telah dikirim ke ${email.trim()}.`
      );
    } catch (err: unknown) {
      showFeedback("error", "Gagal Kirim Ulang", translateAuthError(err));
    }
  };

  const handleRequestPasswordReset = async () => {
    setFeedback(null);
    if (!isSupabaseConfigured) {
      showFeedback(
        "error",
        "Cloud Belum Siap",
        getSupabaseUnavailableMessage()
      );
      return;
    }
    if (!email.trim()) {
      showFeedback(
        "error",
        "Email Diperlukan",
        "Masukkan alamat email akun SimpanIn kamu terlebih dahulu."
      );
      return;
    }

    Haptics.selectionAsync();
    setIsLoading(true);
    try {
      await sendPasswordResetEmail(email, getRecoveryRedirectUrl());
      setRecoveryStep("verify");
      setRecoveryOtpCode("");
      setResendCooldown(RESEND_OTP_COOLDOWN_SECONDS);
      showFeedback(
        "info",
        "Email Reset Terkirim",
        `Cek kotak masuk atau folder Spam di ${email.trim()}. Klik tautan reset di email, atau masukkan kode OTP 6 digit jika tersedia.`
      );
    } catch (err: unknown) {
      showFeedback("error", "Gagal Mengirim Reset", translateAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendPasswordReset = async () => {
    if (resendCooldown > 0) return;
    setFeedback(null);
    Haptics.selectionAsync();
    try {
      await sendPasswordResetEmail(email, getRecoveryRedirectUrl());
      setResendCooldown(RESEND_OTP_COOLDOWN_SECONDS);
      showFeedback(
        "success",
        "Email Reset Terkirim Ulang",
        `Instruksi reset sandi baru telah dikirim ke ${email.trim()}.`
      );
    } catch (err: unknown) {
      showFeedback("error", "Gagal Kirim Ulang", translateAuthError(err));
    }
  };

  const handleVerifyRecoveryOtp = async () => {
    setFeedback(null);
    const cleanOtp = recoveryOtpCode.trim();
    if (cleanOtp.length < 6) {
      showFeedback(
        "error",
        "Kode OTP Belum Lengkap",
        "Masukkan 6 digit kode pemulihan dari emailmu."
      );
      return;
    }

    Haptics.selectionAsync();
    isSubmittingEmailRef.current = true;
    setPasswordRecoveryPending(true);
    setIsLoading(true);
    try {
      await verifyRecoveryOtp(email, cleanOtp);
      setRecoveryStep("new_password");
      showFeedback(
        "success",
        "Kode Terverifikasi",
        "Sekarang masukkan kata sandi baru untuk akunmu."
      );
    } catch (err: unknown) {
      setPasswordRecoveryPending(false);
      showFeedback("error", "Verifikasi Gagal", translateAuthError(err));
    } finally {
      isSubmittingEmailRef.current = false;
      setIsLoading(false);
    }
  };

  const handleCheckRecoveryLinkSession = async () => {
    setFeedback(null);
    Haptics.selectionAsync();
    setIsLoading(true);
    try {
      const currentUser = await getCurrentSupabaseUser();
      if (currentUser) {
        setPasswordRecoveryPending(true);
        setRecoveryStep("new_password");
        setFeedback({
          type: "success",
          text: "Sesi pemulihan terdeteksi. Silakan buat kata sandi baru.",
        });
      } else {
        showFeedback(
          "info",
          "Belum Terdeteksi",
          "Pastikan kamu sudah mengetuk tautan reset di email pada perangkat ini, atau masukkan kode OTP 6 digit."
        );
      }
    } catch (err: unknown) {
      showFeedback("error", "Gagal Memeriksa Sesi", translateAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleUpdateNewPassword = async () => {
    setFeedback(null);
    if (newPassword.length < 6) {
      showFeedback(
        "error",
        "Kata Sandi Terlalu Pendek",
        "Kata sandi baru minimal 6 karakter."
      );
      return;
    }
    if (newPassword !== confirmNewPassword) {
      showFeedback(
        "error",
        "Kata Sandi Tidak Cocok",
        "Konfirmasi kata sandi harus sama dengan kata sandi baru."
      );
      return;
    }

    Haptics.selectionAsync();
    isSubmittingEmailRef.current = true;
    setIsLoading(true);
    try {
      const updatedUser = await updateSupabasePassword(newPassword);
      setPasswordRecoveryPending(false);
      await completeAuthWorkspaceAndToast(
        updatedUser,
        updatedUser.email
          ? `Kata sandi diperbarui · Masuk sebagai ${updatedUser.email}`
          : "Kata sandi diperbarui · Berhasil masuk"
      );
    } catch (err: unknown) {
      showFeedback("error", "Gagal Memperbarui Sandi", translateAuthError(err));
    } finally {
      isSubmittingEmailRef.current = false;
      setIsLoading(false);
    }
  };

  const handleHeaderBack = () => {
    Haptics.selectionAsync();
    dismissKeyboardSafe();
    if (otpStep) {
      setOtpStep(false);
      setFeedback(null);
      return;
    }
    if (recoveryStep === "verify") {
      setRecoveryStep("request");
      setFeedback(null);
      return;
    }
    if (recoveryStep === "request" || recoveryStep === "new_password") {
      setPasswordRecoveryPending(false);
      setRecoveryStep(null);
      setFeedback(null);
      return;
    }
    safeBack(router, "/settings");
  };

  const showTopBack = Boolean(otpStep || recoveryStep || !fromOnboarding);

  const heroTitle = otpStep
    ? "Verifikasi Email"
    : recoveryStep === "request"
    ? "Lupa Kata Sandi?"
    : recoveryStep === "verify"
    ? "Cek Email Kamu"
    : recoveryStep === "new_password"
    ? "Buat Kata Sandi Baru"
    : authMode === "login"
    ? "Masuk ke SimpanIn"
    : "Buat Akun SimpanIn";

  const heroSubtitle = otpStep
    ? `Masukkan kode 6 digit yang kami kirim ke ${email.trim()}`
    : recoveryStep === "request"
    ? "Masukkan email akun SimpanIn kamu untuk menerima tautan atau kode reset kata sandi."
    : recoveryStep === "verify"
    ? `Kami mengirim email pemulihan ke ${email.trim()}. Klik tautan di email tersebut atau masukkan kode OTP 6 digit.`
    : recoveryStep === "new_password"
    ? "Masukkan kata sandi baru minimal 6 karakter untuk mengamankan akunmu."
    : "Simpan semua koleksi & link kamu ke cloud agar aman saat ganti perangkat.";

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={[styles.container, { backgroundColor: theme.background }]}
    >
      {/* Top Bar */}
      <View style={styles.topBar}>
        {showTopBack ? (
          <TouchableOpacity
            style={[
              styles.backBtn,
              {
                backgroundColor: theme.surface,
                borderColor: isDark ? "#4A4640" : "#000000",
              },
            ]}
            onPress={handleHeaderBack}
            accessibilityLabel="Kembali"
          >
            <ChevronLeft size={22} color={theme.text} />
          </TouchableOpacity>
        ) : (
          <View style={styles.backBtnPlaceholder} />
        )}

        <TouchableOpacity
          onPress={() => {
            Haptics.selectionAsync();
            finishAuthNavigation();
          }}
          style={styles.skipBtn}
        >
          <Text style={[styles.skipText, { color: theme.textMuted }]}>
            {fromOnboarding ? "Lewati (Pakai Offline)" : "Tutup"}
          </Text>
        </TouchableOpacity>
      </View>

      <Animated.View
        onLayout={onContainerLayout}
        style={[styles.flex, { paddingBottom: fallbackPaddingAnim }]}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        >
          {/* Mascot & Brand Header */}
          <View style={styles.heroHeader}>
            <SimpanInMascot size={74} />
            <Text style={[styles.title, { color: theme.text }]}>
              {heroTitle}
            </Text>
            <Text style={[styles.subtitle, { color: theme.textMuted }]}>
              {heroSubtitle}
            </Text>
          </View>

          {otpStep ? (
            <AuthOtpCard
              isDark={isDark}
              theme={theme}
              isLoading={isLoading}
              feedback={feedback}
              otpCode={otpCode}
              resendCooldown={resendCooldown}
              onChangeOtpCode={setOtpCode}
              onVerifyOtp={handleVerifyOtp}
              onResendOtp={handleResendOtp}
            />
          ) : recoveryStep === "request" ? (
            <AuthRecoveryRequestCard
              isDark={isDark}
              theme={theme}
              isLoading={isLoading}
              feedback={feedback}
              email={email}
              onChangeEmail={setEmail}
              onRequestReset={handleRequestPasswordReset}
              onBackToLogin={() => {
                setRecoveryStep(null);
                setFeedback(null);
              }}
            />
          ) : recoveryStep === "verify" ? (
            <AuthRecoveryVerifyCard
              isDark={isDark}
              theme={theme}
              isLoading={isLoading}
              feedback={feedback}
              recoveryOtpCode={recoveryOtpCode}
              resendCooldown={resendCooldown}
              onChangeRecoveryOtpCode={setRecoveryOtpCode}
              onVerifyRecoveryOtp={handleVerifyRecoveryOtp}
              onCheckRecoverySession={handleCheckRecoveryLinkSession}
              onResendPasswordReset={handleResendPasswordReset}
            />
          ) : recoveryStep === "new_password" ? (
            <AuthNewPasswordCard
              isDark={isDark}
              theme={theme}
              isLoading={isLoading}
              feedback={feedback}
              newPassword={newPassword}
              confirmNewPassword={confirmNewPassword}
              showNewPassword={showNewPassword}
              showConfirmPassword={showConfirmPassword}
              onChangeNewPassword={setNewPassword}
              onChangeConfirmNewPassword={setConfirmNewPassword}
              onToggleShowNewPassword={() =>
                setShowNewPassword((prev) => !prev)
              }
              onToggleShowConfirmPassword={() =>
                setShowConfirmPassword((prev) => !prev)
              }
              onUpdatePassword={handleUpdateNewPassword}
            />
          ) : (
            <AuthCredentialsForm
              isDark={isDark}
              theme={theme}
              authMode={authMode}
              email={email}
              password={password}
              showPassword={showPassword}
              isLoading={isLoading}
              isGoogleLoading={isGoogleLoading}
              lockoutSeconds={lockoutSeconds}
              feedback={feedback}
              onSwitchMode={switchAuthMode}
              onChangeEmail={setEmail}
              onChangePassword={setPassword}
              onToggleShowPassword={() => setShowPassword((prev) => !prev)}
              onForgotPassword={() => {
                setRecoveryStep("request");
                setFeedback(null);
              }}
              onGoogleSignIn={handleGoogleSignIn}
              onSubmit={handleSubmit}
            />
          )}

          {!otpStep && !recoveryStep && (
            <TouchableOpacity
              onPress={() => {
                Haptics.selectionAsync();
                finishAuthNavigation();
              }}
              style={styles.offlineBtn}
            >
              <Text style={[styles.offlineText, { color: theme.textMuted }]}>
                Tetap gunakan secara lokal tanpa akun →
              </Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 8,
    borderWidth: 2,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  backBtnPlaceholder: {
    width: 42,
    height: 42,
  },
  skipBtn: {
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  skipText: {
    fontSize: 13,
    fontWeight: "700",
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 32,
  },
  heroHeader: {
    alignItems: "center",
    marginBottom: 22,
  },
  title: {
    fontSize: 24,
    fontWeight: "900",
    letterSpacing: -0.5,
    marginTop: 14,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    marginTop: 6,
    maxWidth: 300,
  },
  offlineBtn: {
    marginTop: 18,
    alignItems: "center",
    paddingVertical: 8,
  },
  offlineText: {
    fontSize: 13,
    fontWeight: "700",
  },
});

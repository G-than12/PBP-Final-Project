import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Animated,
  PanResponder,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import Svg, { Path } from "react-native-svg";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import {
  ChevronLeft,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Cloud,
  KeyRound,
  RefreshCw,
} from "lucide-react-native";
import { useSimpanInStore } from "../src/store/useSimpanInStore";
import { THEME_LIGHT, THEME_DARK } from "../src/constants/theme";
import { NeoCard } from "../src/components/ui/NeoCard";
import { NeoButton } from "../src/components/ui/NeoButton";
import { SimpanInMascot } from "../src/components/ui/SimpanInMascot";
import { safeBack } from "../src/utils/navigation";
import { getErrorMessage } from "../src/utils/errors";
import {
  getConfiguredSupabaseUrl,
  getSupabaseClient,
  isSupabaseConfigured,
} from "../src/lib/supabase";
import {
  completeOAuthSessionFromUrl,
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

WebBrowser.maybeCompleteAuthSession();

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

const MAX_LOGIN_ATTEMPTS = 3;
const LOCKOUT_DURATION_SECONDS = 30;
const RESEND_OTP_COOLDOWN_SECONDS = 60;

export default function AuthScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ from?: string; recovery?: string }>();
  const fromOnboarding = params.from === "onboarding";
  const initialRecovery = params.recovery === "1" || isPasswordRecoveryPending();

  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  const setCloudSync = useSimpanInStore((state) => state.setCloudSync);
  const prepareWorkspaceForAuthenticatedUser = useSimpanInStore(
    (state) => state.prepareWorkspaceForAuthenticatedUser
  );

  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [tabTrackWidth, setTabTrackWidth] = useState(0);
  const useNative = Platform.OS !== "web";
  const tabSlideAnim = useRef(new Animated.Value(0)).current;
  const authModeRef = useRef<"login" | "register">("login");
  authModeRef.current = authMode;

  const switchAuthMode = useCallback((nextMode: "login" | "register") => {
    if (nextMode === authModeRef.current) return;
    Haptics.selectionAsync();
    setAuthMode(nextMode);
    setFeedback(null);
  }, []);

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
          switchAuthMode("register");
        } else if (gesture.dx > 32 || gesture.vx > 0.35) {
          switchAuthMode("login");
        }
      },
    })
  ).current;

  const tabPillWidth = Math.max(0, (tabTrackWidth - 4) / 2);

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

  const [feedback, setFeedback] = useState<{
    type: "error" | "success" | "info";
    text: string;
  } | null>(
    initialRecovery
      ? {
          type: "info",
          text: "Sesi pemulihan aktif. Silakan buat kata sandi baru untuk akunmu.",
        }
      : null
  );

  const finishAuthNavigation = useCallback(() => {
    setPasswordRecoveryPending(false);
    if (fromOnboarding) {
      router.replace("/home");
    } else {
      safeBack(router, "/settings");
    }
  }, [fromOnboarding, router]);

  const finalizeAuthenticatedUser = useCallback(
    async (user: SupabaseUserInfo) => {
      if (completingOAuthRef.current) return;
      completingOAuthRef.current = true;
      try {
        prepareWorkspaceForAuthenticatedUser(
          user.id,
          getConfiguredSupabaseUrl()
        );
        setCloudSync(true);
        await runFullCloudSync({ enableCloudSync: true });
        if (Platform.OS === "web" && typeof window !== "undefined") {
          const cleanUrl = `${window.location.pathname}${
            fromOnboarding ? "?from=onboarding" : ""
          }`;
          window.history.replaceState(null, "", cleanUrl);
        }
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        finishAuthNavigation();
      } catch (err: unknown) {
        completingOAuthRef.current = false;
        showFeedback("error", "Sinkronisasi Gagal", translateAuthError(err));
      } finally {
        setIsGoogleLoading(false);
      }
    },
    [
      finishAuthNavigation,
      fromOnboarding,
      prepareWorkspaceForAuthenticatedUser,
      setCloudSync,
    ]
  );

  useEffect(() => {
    if (params.recovery === "1") {
      setRecoveryStep("new_password");
      setOtpStep(false);
    }
  }, [params.recovery]);

  useEffect(() => {
    if (Platform.OS === "web" && typeof window !== "undefined") {
      const parsed = parseSupabaseAuthRedirectUrl(window.location.href);
      if (parsed.error || parsed.errorDescription) {
        const cleanUrl = `${window.location.pathname}${
          fromOnboarding ? "?from=onboarding" : ""
        }`;
        window.history.replaceState(null, "", cleanUrl);
        setFeedback({
          type: "error",
          text: translateAuthError({
            message: parsed.errorDescription || parsed.error,
          }),
        });
      } else if (!parsed.isRecovery && (parsed.accessToken || parsed.code)) {
        setIsGoogleLoading(true);
        completeOAuthSessionFromUrl(window.location.href)
          .then((user) => {
            if (user) {
              return finalizeAuthenticatedUser(user);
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
    }

    const client = getSupabaseClient();
    if (!client) return;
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
        void finalizeAuthenticatedUser({
          id: session.user.id,
          email: session.user.email || "",
        });
      }
    });
    return () => data.subscription.unsubscribe();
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

  const showFeedback = (type: "error" | "success" | "info", _title: string, text: string) => {
    setFeedback({ type, text });
    if (type === "error") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } else if (type === "success") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  };

  const getRecoveryRedirectUrl = (): string | undefined => {
    if (Platform.OS === "web" && typeof window !== "undefined") {
      return `${window.location.origin}/auth`;
    }
    try {
      return Linking.createURL("/auth");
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
        "Konfigurasi layanan cloud (.env) belum terbaca. Restart Expo lalu coba lagi."
      );
      return;
    }

    Haptics.selectionAsync();
    setIsGoogleLoading(true);
    try {
      const res = await signInWithGoogleSupabase({ fromOnboarding });
      if (res.status === "signed_in") {
        await finalizeAuthenticatedUser(res.user);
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
        "Konfigurasi layanan cloud (.env) belum terbaca. Restart Expo lalu coba lagi."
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
        prepareWorkspaceForAuthenticatedUser(
          signedInUser.id,
          getConfiguredSupabaseUrl()
        );
        setCloudSync(true);
        await runFullCloudSync({ enableCloudSync: true });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        finishAuthNavigation();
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
          prepareWorkspaceForAuthenticatedUser(
            res.user.id,
            getConfiguredSupabaseUrl()
          );
          setCloudSync(true);
          await runFullCloudSync({ enableCloudSync: true });
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          finishAuthNavigation();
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
        resendSignupOtp(email).catch(() => {});
        setResendCooldown(RESEND_OTP_COOLDOWN_SECONDS);
        showFeedback(
          "info",
          "Verifikasi Email Diperlukan",
          `Akun belum diverifikasi. Kami telah mengirim ulang kode OTP ke ${email.trim()}.`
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
      showFeedback("error", "Kode OTP Belum Lengkap", "Masukkan 6 digit kode OTP dari email Anda.");
      return;
    }

    Haptics.selectionAsync();
    isSubmittingEmailRef.current = true;
    setIsLoading(true);
    try {
      const verifiedUser = await verifySignupOtp(email, cleanOtp);
      prepareWorkspaceForAuthenticatedUser(
        verifiedUser.id,
        getConfiguredSupabaseUrl()
      );
      setCloudSync(true);
      await runFullCloudSync({ enableCloudSync: true });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      finishAuthNavigation();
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
        "Konfigurasi layanan cloud (.env) belum terbaca. Restart Expo lalu coba lagi."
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
        "Masukkan 6 digit kode pemulihan dari email Anda."
      );
      return;
    }

    Haptics.selectionAsync();
    setIsLoading(true);
    try {
      await verifyRecoveryOtp(email, cleanOtp);
      setPasswordRecoveryPending(true);
      setRecoveryStep("new_password");
      showFeedback(
        "success",
        "Kode Terverifikasi",
        "Sekarang masukkan kata sandi baru untuk akunmu."
      );
    } catch (err: unknown) {
      showFeedback("error", "Verifikasi Gagal", translateAuthError(err));
    } finally {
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
      if (updatedUser.id) {
        prepareWorkspaceForAuthenticatedUser(
          updatedUser.id,
          getConfiguredSupabaseUrl()
        );
      }
      setCloudSync(true);
      await runFullCloudSync({ enableCloudSync: true });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      finishAuthNavigation();
    } catch (err: unknown) {
      showFeedback("error", "Gagal Memperbarui Sandi", translateAuthError(err));
    } finally {
      isSubmittingEmailRef.current = false;
      setIsLoading(false);
    }
  };

  const renderFeedbackBox = () => {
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
  };

  const handleHeaderBack = () => {
    Haptics.selectionAsync();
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

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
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
                  onChangeText={(txt) => setOtpCode(txt.replace(/[^0-9]/g, ""))}
                />
              </View>

              {renderFeedbackBox()}

              <View style={styles.submitWrap}>
                <NeoButton
                  variant="yellow"
                  size="lg"
                  onPress={handleVerifyOtp}
                  disabled={isLoading || otpCode.length < 6}
                  icon={<Cloud size={18} color="#000000" />}
                >
                  {isLoading ? "Memverifikasi..." : "Verifikasi & Masuk"}
                </NeoButton>
              </View>

              <TouchableOpacity
                onPress={handleResendOtp}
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
          ) : recoveryStep === "request" ? (
            <NeoCard color={theme.card} style={styles.formCard}>
              <Text style={[styles.inputLabel, { color: theme.text }]}>
                Email Akun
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
                <Mail size={16} color={theme.textMuted} />
                <TextInput
                  style={[styles.inputField, { color: theme.text }]}
                  placeholder="nama@email.com"
                  placeholderTextColor={theme.textSecondary}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  value={email}
                  onChangeText={setEmail}
                />
              </View>

              {renderFeedbackBox()}

              <View style={styles.submitWrap}>
                <NeoButton
                  variant="yellow"
                  size="lg"
                  onPress={handleRequestPasswordReset}
                  disabled={isLoading}
                  icon={<Mail size={18} color="#000000" />}
                >
                  {isLoading ? "Mengirim..." : "Kirim Email Reset Sandi"}
                </NeoButton>
              </View>

              <TouchableOpacity
                onPress={() => {
                  Haptics.selectionAsync();
                  setRecoveryStep(null);
                  setFeedback(null);
                }}
                style={styles.resendBtn}
              >
                <Text style={[styles.resendText, { color: theme.textMuted }]}>
                  Kembali ke halaman Masuk
                </Text>
              </TouchableOpacity>
            </NeoCard>
          ) : recoveryStep === "verify" ? (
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
                    setRecoveryOtpCode(txt.replace(/[^0-9]/g, ""))
                  }
                />
              </View>

              {renderFeedbackBox()}

              <View style={styles.submitWrap}>
                <NeoButton
                  variant="yellow"
                  size="lg"
                  onPress={handleVerifyRecoveryOtp}
                  disabled={isLoading || recoveryOtpCode.length < 6}
                  icon={<KeyRound size={18} color="#000000" />}
                >
                  {isLoading ? "Memverifikasi..." : "Verifikasi Kode OTP"}
                </NeoButton>
              </View>

              <TouchableOpacity
                onPress={handleCheckRecoveryLinkSession}
                disabled={isLoading}
                style={styles.resendBtn}
              >
                <Text style={[styles.resendText, { color: theme.text }]}>
                  Sudah klik tautan reset di email? Lanjutkan →
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleResendPasswordReset}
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
          ) : recoveryStep === "new_password" ? (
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
                  onChangeText={setNewPassword}
                />
                <TouchableOpacity
                  onPress={() => setShowNewPassword((prev) => !prev)}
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
                  onChangeText={setConfirmNewPassword}
                />
                <TouchableOpacity
                  onPress={() => setShowConfirmPassword((prev) => !prev)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  {showConfirmPassword ? (
                    <EyeOff size={16} color={theme.textMuted} />
                  ) : (
                    <Eye size={16} color={theme.textMuted} />
                  )}
                </TouchableOpacity>
              </View>

              {renderFeedbackBox()}

              <View style={styles.submitWrap}>
                <NeoButton
                  variant="yellow"
                  size="lg"
                  onPress={handleUpdateNewPassword}
                  disabled={isLoading}
                  icon={<Cloud size={18} color="#000000" />}
                >
                  {isLoading ? "Menyimpan..." : "Simpan Kata Sandi Baru"}
                </NeoButton>
              </View>
            </NeoCard>
          ) : (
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
                onPress={handleGoogleSignIn}
                disabled={isLoading || isGoogleLoading}
                icon={<GoogleLogoIcon size={18} />}
              >
                {isGoogleLoading
                  ? "Menghubungkan Google..."
                  : "Lanjut dengan Google"}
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
                    onPress={() => switchAuthMode("login")}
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
                    onPress={() => switchAuthMode("register")}
                  >
                    <Text
                      style={[
                        styles.tabText,
                        { color: authMode === "register" ? "#000000" : theme.textMuted },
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
                    onChangeText={setEmail}
                  />
                </View>

                <View style={styles.passwordLabelRow}>
                  <Text style={[styles.inputLabel, { color: theme.text, marginBottom: 0 }]}>
                    Kata Sandi
                  </Text>
                  {authMode === "login" && (
                    <TouchableOpacity
                      onPress={() => {
                        Haptics.selectionAsync();
                        setRecoveryStep("request");
                        setFeedback(null);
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
                    onChangeText={setPassword}
                  />
                  <TouchableOpacity
                    onPress={() => setShowPassword((prev) => !prev)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    {showPassword ? (
                      <EyeOff size={16} color={theme.textMuted} />
                    ) : (
                      <Eye size={16} color={theme.textMuted} />
                    )}
                  </TouchableOpacity>
                </View>

                {renderFeedbackBox()}

                <View style={styles.submitWrap}>
                  <NeoButton
                    variant="yellow"
                    size="lg"
                    onPress={handleSubmit}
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
      </KeyboardAvoidingView>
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
  offlineBtn: {
    marginTop: 18,
    alignItems: "center",
    paddingVertical: 8,
  },
  offlineText: {
    fontSize: 13,
    fontWeight: "700",
  },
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
});

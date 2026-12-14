import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { Collection, SavedItem, AppSettings, SyncTombstone } from "../types/models";
import {
  getSupabaseClient,
  getSupabaseUnavailableMessage,
  isSupabaseConfigured,
} from "../lib/supabase";
import { getErrorCode, getErrorMessage } from "../utils/errors";
import {
  RemoteCollectionRecord,
  RemoteItemRecord,
  getEntityUpdatedAt,
  mergeCollectionsWithTombstones,
  mergeItemsWithTombstones,
  parseAuthRecoveryUrl,
  parseSupabaseAuthRedirectUrl,
  parseTimestampMs,
} from "../utils/syncMerge";

const OAUTH_PENDING_KEY = "simpanin_oauth_pending_v1";
const COMPLETED_CODE_TTL_MS = 2 * 60 * 1000;
let nativeOAuthFlowPending = false;
const inflightCodeExchanges = new Map<string, Promise<SupabaseUserInfo | null>>();
const completedCodeExchanges = new Map<
  string,
  { user: SupabaseUserInfo; expiresAt: number }
>();

function markOAuthFlowInitiated(): void {
  nativeOAuthFlowPending = true;
  if (Platform.OS === "web" && typeof window !== "undefined") {
    try {
      window.sessionStorage?.setItem(OAUTH_PENDING_KEY, String(Date.now()));
    } catch {
      // ignore sessionStorage failure
    }
  }
}

function consumeOAuthFlowInitiated(): boolean {
  const wasNativePending = nativeOAuthFlowPending;
  nativeOAuthFlowPending = false;
  if (Platform.OS === "web" && typeof window !== "undefined") {
    try {
      const raw = window.sessionStorage?.getItem(OAUTH_PENDING_KEY);
      if (raw) {
        window.sessionStorage?.removeItem(OAUTH_PENDING_KEY);
        const ts = Number(raw);
        return Number.isFinite(ts) && Date.now() - ts <= 15 * 60 * 1000;
      }
    } catch {
      // ignore sessionStorage failure
    }
  }
  return wasNativePending;
}

function clearOAuthFlowInitiated(): void {
  nativeOAuthFlowPending = false;
  if (Platform.OS === "web" && typeof window !== "undefined") {
    try {
      window.sessionStorage?.removeItem(OAUTH_PENDING_KEY);
    } catch {
      // ignore sessionStorage failure
    }
  }
}

function safeToIsoString(ms: number): string {
  const safeMs =
    typeof ms === "number" &&
    Number.isFinite(ms) &&
    Math.abs(ms) <= 8_640_000_000_000_000
      ? ms
      : Date.now();
  return new Date(safeMs).toISOString();
}

export interface SupabaseUserInfo {
  id: string;
  email: string;
}

const DEFAULT_SYSTEM_COLLECTION: Collection = {
  id: "inbox",
  name: "Utama",
  color: "#8FC9FF",
  icon: "archive",
  isSystem: true,
  parentId: null,
  createdAt: 1700000000000,
};

interface RemoteCollectionRow {
  id: string;
  name?: string | null;
  color?: string | null;
  icon?: string | null;
  is_system?: boolean | null;
  parent_id?: string | null;
  created_at?: string | number | null;
  updated_at?: string | number | null;
  deleted_at?: string | number | null;
}

interface RemoteItemRow {
  id: string;
  url: string;
  title?: string | null;
  description?: string | null;
  source?: string | null;
  collection_id?: string | null;
  is_pinned?: boolean | null;
  is_reviewed?: boolean | null;
  tags?: string[] | null;
  notes?: string | null;
  image?: string | null;
  author?: string | null;
  deadline?: string | number | null;
  reminder_timing?: SavedItem["reminderTiming"] | null;
  custom_reminder_time?: string | number | null;
  created_at?: string | number | null;
  updated_at?: string | number | null;
  deleted_at?: string | number | null;
}

function isMissingDeletedAtColumnError(err: unknown): boolean {
  const code = getErrorCode(err).toUpperCase();
  const msg = getErrorMessage(err, "").toLowerCase();
  return (
    msg.includes("deleted_at") &&
    (code === "42703" ||
      code === "PGRST204" ||
      msg.includes("column") ||
      msg.includes("schema cache"))
  );
}

function mapSupabaseSyncError(err: unknown): Error {
  if (isMissingDeletedAtColumnError(err)) {
    return new Error(
      "Kolom deleted_at belum ada di tabel Supabase. Jalankan ulang file supabase/schema.sql di SQL Editor Supabase."
    );
  }
  return err instanceof Error
    ? err
    : new Error(getErrorMessage(err, "Terjadi kesalahan sinkronisasi cloud."));
}

function mapCollectionToRow(
  col: Collection,
  userId: string,
  options?: { updatedAt?: number; deletedAt?: number | null }
) {
  const updatedAt = options?.updatedAt ?? getEntityUpdatedAt(col);
  const deletedAt =
    options && "deletedAt" in options
      ? options.deletedAt ?? null
      : col.deletedAt ?? null;

  return {
    id: col.id,
    user_id: userId,
    name: col.name,
    color: col.color,
    icon: col.icon,
    is_system: Boolean(col.isSystem),
    parent_id: col.parentId ?? null,
    created_at: col.createdAt,
    updated_at: safeToIsoString(updatedAt),
    deleted_at: deletedAt !== null ? safeToIsoString(deletedAt) : null,
  };
}

function mapRowToCollectionRecord(row: RemoteCollectionRow): RemoteCollectionRecord {
  const createdAt = parseTimestampMs(row.created_at) ?? Date.now();
  const deletedAt = parseTimestampMs(row.deleted_at);
  const updatedAt = parseTimestampMs(row.updated_at) ?? deletedAt ?? createdAt;

  return {
    collection: {
      id: String(row.id),
      name: String(row.name || "Koleksi"),
      color: String(row.color || "#8FC9FF"),
      icon: String(row.icon || "folder"),
      isSystem: Boolean(row.is_system),
      parentId: row.parent_id ?? null,
      createdAt,
      updatedAt,
      deletedAt: deletedAt ?? null,
    },
    updatedAt,
    deletedAt,
  };
}

function mapItemToRow(
  item: SavedItem,
  userId: string,
  options?: { updatedAt?: number; deletedAt?: number | null }
) {
  const updatedAt = options?.updatedAt ?? getEntityUpdatedAt(item);
  const deletedAt =
    options && "deletedAt" in options
      ? options.deletedAt ?? null
      : item.deletedAt ?? null;

  return {
    id: item.id,
    user_id: userId,
    url: item.url,
    title: item.title,
    description: item.description || "",
    source: item.source || "Web",
    collection_id: item.collectionId,
    is_pinned: Boolean(item.isPinned),
    is_reviewed: Boolean(item.isReviewed),
    tags: Array.isArray(item.tags) ? item.tags : [],
    notes: item.notes || "",
    image: item.image ?? null,
    author: item.author ?? null,
    deadline: item.deadline ?? null,
    reminder_timing: item.reminderTiming ?? null,
    custom_reminder_time: item.customReminderTime ?? null,
    created_at: item.createdAt,
    updated_at: safeToIsoString(updatedAt),
    deleted_at: deletedAt !== null ? safeToIsoString(deletedAt) : null,
  };
}

function mapRowToItemRecord(row: RemoteItemRow): RemoteItemRecord {
  const createdAt = parseTimestampMs(row.created_at) ?? Date.now();
  const deletedAt = parseTimestampMs(row.deleted_at);
  const updatedAt = parseTimestampMs(row.updated_at) ?? deletedAt ?? createdAt;

  return {
    item: {
      id: String(row.id),
      url: String(row.url),
      title: String(row.title || row.url),
      description: String(row.description || ""),
      source: String(row.source || "Web"),
      collectionId: String(row.collection_id || "inbox"),
      isPinned: Boolean(row.is_pinned),
      isReviewed: Boolean(row.is_reviewed),
      tags: Array.isArray(row.tags) ? row.tags : [],
      notes: String(row.notes || ""),
      image: row.image ?? undefined,
      author: row.author ?? undefined,
      deadline:
        row.deadline !== null && row.deadline !== undefined
          ? Number(row.deadline)
          : null,
      reminderTiming: row.reminder_timing ?? null,
      customReminderTime:
        row.custom_reminder_time !== null && row.custom_reminder_time !== undefined
          ? Number(row.custom_reminder_time)
          : null,
      createdAt,
      updatedAt,
      deletedAt: deletedAt ?? null,
    },
    updatedAt,
    deletedAt,
  };
}

export async function getCurrentSupabaseUser(): Promise<SupabaseUserInfo | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  const user = data.session?.user;
  if (!user) return null;
  return {
    id: user.id,
    email: user.email || "",
  };
}

export async function signInWithSupabase(
  email: string,
  password: string
): Promise<SupabaseUserInfo> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getSupabaseUnavailableMessage());
  }
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  if (!data.user) throw new Error("Gagal masuk ke akun.");
  return { id: data.user.id, email: data.user.email || email.trim() };
}

async function exchangeCodeForSessionOnce(
  client: NonNullable<ReturnType<typeof getSupabaseClient>>,
  code: string
): Promise<SupabaseUserInfo | null> {
  const now = Date.now();
  const cached = completedCodeExchanges.get(code);
  if (cached && cached.expiresAt > now) {
    return cached.user;
  }
  if (cached) {
    completedCodeExchanges.delete(code);
  }

  const existing = inflightCodeExchanges.get(code);
  if (existing) return existing;

  const task = (async (): Promise<SupabaseUserInfo | null> => {
    const { data, error } = await client.auth.exchangeCodeForSession(code);
    if (error) throw error;
    let resolvedUser: SupabaseUserInfo | null = null;
    if (data.user) {
      resolvedUser = { id: data.user.id, email: data.user.email || "" };
    } else {
      const { data: userData, error: userErr } = await client.auth.getUser();
      if (!userErr && userData.user) {
        resolvedUser = { id: userData.user.id, email: userData.user.email || "" };
      }
    }
    if (resolvedUser) {
      if (completedCodeExchanges.size >= 20) {
        const current = Date.now();
        for (const [key, entry] of completedCodeExchanges.entries()) {
          if (entry.expiresAt <= current) {
            completedCodeExchanges.delete(key);
          }
        }
      }
      completedCodeExchanges.set(code, {
        user: resolvedUser,
        expiresAt: Date.now() + COMPLETED_CODE_TTL_MS,
      });
    }
    return resolvedUser;
  })().finally(() => {
    inflightCodeExchanges.delete(code);
  });

  inflightCodeExchanges.set(code, task);
  return task;
}

export async function completeOAuthSessionFromUrl(
  url: string
): Promise<SupabaseUserInfo | null> {
  const parsed = parseSupabaseAuthRedirectUrl(url);
  if (parsed.error || parsed.errorDescription) {
    clearOAuthFlowInitiated();
    throw new Error(parsed.errorDescription || parsed.error || "Login Google gagal.");
  }
  if (parsed.isRecovery) {
    return null;
  }

  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getSupabaseUnavailableMessage());
  }

  if (parsed.code) {
    clearOAuthFlowInitiated();
    return await exchangeCodeForSessionOnce(client, parsed.code);
  }

  if (parsed.accessToken && parsed.refreshToken) {
    const wasInitiatedHere = consumeOAuthFlowInitiated();
    if (!wasInitiatedHere) {
      throw new Error(
        "Tautan login tidak valid atau kedaluwarsa. Mulai ulang proses masuk dari aplikasi."
      );
    }
    const { data, error } = await client.auth.setSession({
      access_token: parsed.accessToken,
      refresh_token: parsed.refreshToken,
    });
    if (error) throw error;
    const { data: verifiedData, error: verifiedErr } = await client.auth.getUser();
    if (verifiedErr || !verifiedData.user) {
      throw new Error("Sesi login tidak terverifikasi oleh server.");
    }
    const user = verifiedData.user || data.user;
    return { id: user.id, email: user.email || "" };
  }

  return null;
}

export function getAuthRedirectUrl(options?: {
  fromOnboarding?: boolean;
}): string {
  const querySuffix = options?.fromOnboarding ? "?from=onboarding" : "";
  if (Platform.OS === "web" && typeof window !== "undefined") {
    return `${window.location.origin}/auth${querySuffix}`;
  }

  const executionEnv = (Constants as { executionEnvironment?: string | null })
    ?.executionEnvironment;
  const isExpoGo =
    executionEnv === "storeClient" || Constants?.appOwnership === "expo";

  if (isExpoGo) {
    const linkingUri = Constants.linkingUri;
    if (linkingUri && /^exps?:\/\//i.test(linkingUri)) {
      const base = linkingUri.replace(/\/+$/, "");
      return base.endsWith("/--") ? `${base}/auth` : `${base}/--/auth`;
    }
    const hostUri = Constants.expoConfig?.hostUri;
    if (hostUri) {
      const cleanHost = hostUri
        .replace(/^https?:\/\//i, "")
        .replace(/\/+$/, "");
      return `exp://${cleanHost}/--/auth`;
    }
  }

  return Linking.createURL("auth");
}

export async function signInWithGoogleSupabase(options?: {
  fromOnboarding?: boolean;
}): Promise<
  | { status: "redirecting" }
  | { status: "cancelled" }
  | { status: "signed_in"; user: SupabaseUserInfo }
> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getSupabaseUnavailableMessage());
  }

  markOAuthFlowInitiated();
  const redirectTo = getAuthRedirectUrl(options);

  if (Platform.OS === "web" && typeof window !== "undefined") {
    const { error } = await client.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        queryParams: {
          prompt: "select_account",
        },
      },
    });
    if (error) {
      clearOAuthFlowInitiated();
      throw error;
    }
    return { status: "redirecting" };
  }

  const { data, error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      skipBrowserRedirect: true,
      queryParams: {
        prompt: "select_account",
      },
    },
  });
  if (error) {
    clearOAuthFlowInitiated();
    throw error;
  }
  if (!data?.url) {
    clearOAuthFlowInitiated();
    throw new Error("URL autentikasi Google tidak tersedia.");
  }

  const authResult = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (authResult.type !== "success" || !authResult.url) {
    if (inflightCodeExchanges.size > 0) {
      await Promise.allSettled(Array.from(inflightCodeExchanges.values()));
    }
    const existingUser = await getCurrentSupabaseUser().catch(() => null);
    if (existingUser) {
      clearOAuthFlowInitiated();
      return { status: "signed_in", user: existingUser };
    }
    clearOAuthFlowInitiated();
    return { status: "cancelled" };
  }

  const user = await completeOAuthSessionFromUrl(authResult.url);
  if (!user) {
    throw new Error("Sesi Google tidak ditemukan setelah autentikasi.");
  }
  return { status: "signed_in", user };
}

export async function signUpWithSupabase(
  email: string,
  password: string
): Promise<{ user: SupabaseUserInfo | null; needsEmailConfirmation: boolean }> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getSupabaseUnavailableMessage());
  }
  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  const userInfo = data.user
    ? { id: data.user.id, email: data.user.email || email.trim() }
    : null;
  return {
    user: userInfo,
    needsEmailConfirmation: Boolean(data.user && !data.session),
  };
}

export async function verifySignupOtp(
  email: string,
  token: string
): Promise<SupabaseUserInfo> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error("Layanan cloud belum dikonfigurasi.");
  }
  const { data, error } = await client.auth.verifyOtp({
    email: email.trim(),
    token: token.trim(),
    type: "signup",
  });
  if (error) throw error;
  if (!data.user) throw new Error("Verifikasi OTP gagal.");
  return { id: data.user.id, email: data.user.email || email.trim() };
}

export async function resendSignupOtp(email: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error("Layanan cloud belum dikonfigurasi.");
  }
  const { error } = await client.auth.resend({
    type: "signup",
    email: email.trim(),
  });
  if (error) throw error;
}

export async function sendPasswordResetEmail(
  email: string,
  redirectTo?: string
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error("Layanan cloud belum dikonfigurasi.");
  }
  const { error } = await client.auth.resetPasswordForEmail(
    email.trim(),
    redirectTo ? { redirectTo } : undefined
  );
  if (error) throw error;
}

export async function verifyRecoveryOtp(
  email: string,
  token: string
): Promise<SupabaseUserInfo> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error("Layanan cloud belum dikonfigurasi.");
  }
  const { data, error } = await client.auth.verifyOtp({
    email: email.trim(),
    token: token.trim(),
    type: "recovery",
  });
  if (error) throw error;
  if (!data.user) throw new Error("Verifikasi kode pemulihan gagal.");
  return { id: data.user.id, email: data.user.email || email.trim() };
}

export async function updateSupabasePassword(
  newPassword: string
): Promise<SupabaseUserInfo> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error("Layanan cloud belum dikonfigurasi.");
  }
  const { data, error } = await client.auth.updateUser({
    password: newPassword,
  });
  if (error) throw error;
  if (!data.user) throw new Error("Gagal memperbarui kata sandi.");
  return { id: data.user.id, email: data.user.email || "" };
}

/**
 * Establishes a Supabase recovery session from a verified recovery deep-link / redirect URL
 * containing `#access_token=...&type=recovery`, `?token_hash=...&type=recovery`, or `?code=...&type=recovery`.
 */
export async function applyRecoverySessionFromUrl(url: string): Promise<boolean> {
  const parsed = parseAuthRecoveryUrl(url);
  if (!parsed.isRecovery) {
    return false;
  }

  const client = getSupabaseClient();
  if (!client) return false;

  if (parsed.tokenHash) {
    const { error } = await client.auth.verifyOtp({
      token_hash: parsed.tokenHash,
      type: "recovery",
    });
    if (error) throw error;
    return true;
  }

  if (parsed.code) {
    const user = await exchangeCodeForSessionOnce(client, parsed.code);
    return Boolean(user);
  }

  if (parsed.accessToken && parsed.refreshToken) {
    const { error } = await client.auth.setSession({
      access_token: parsed.accessToken,
      refresh_token: parsed.refreshToken,
    });
    if (error) throw error;
    const { data: verifiedData, error: verifiedErr } = await client.auth.getUser();
    if (verifiedErr || !verifiedData.user) {
      throw new Error("Sesi pemulihan tidak valid atau kedaluwarsa.");
    }
    return true;
  }

  return false;
}

export function translateAuthError(err: unknown): string {
  const rawMessage = getErrorMessage(err, "");
  const msg = rawMessage.toLowerCase();
  if (msg.includes("invalid login credentials")) {
    return "Email atau kata sandi salah.";
  }
  if (msg.includes("email not confirmed")) {
    return "Email belum diverifikasi. Silakan masukkan kode OTP yang dikirim ke emailmu.";
  }
  if (msg.includes("already registered") || msg.includes("already been registered")) {
    return "Email ini sudah terdaftar. Silakan masuk dengan akunmu.";
  }
  if (msg.includes("new password should be different") || msg.includes("same_password")) {
    return "Kata sandi baru harus berbeda dari kata sandi sebelumnya.";
  }
  if (msg.includes("auth session missing") || msg.includes("session_not_found")) {
    return "Sesi pemulihan tidak ditemukan atau sudah kedaluwarsa. Minta ulang email reset sandi.";
  }
  if (msg.includes("token has expired") || msg.includes("otp") || msg.includes("expired")) {
    return "Kode OTP salah atau sudah kedaluwarsa. Silakan kirim ulang kode.";
  }
  if (msg.includes("rate limit") || msg.includes("too many requests") || msg.includes("for security purposes")) {
    return "Terlalu banyak permintaan. Tunggu beberapa saat sebelum mencoba lagi.";
  }
  if (msg.includes("password should be at least")) {
    return "Kata sandi minimal 6 karakter.";
  }
  if (msg.includes("unsupported provider") || msg.includes("provider is not enabled")) {
    return "Login Google belum diaktifkan di Supabase Dashboard (Authentication → Providers → Google).";
  }
  if (msg.includes("access_denied") || msg.includes("user cancelled")) {
    return "Login Google dibatalkan.";
  }
  if (msg.includes("unable to validate email") || msg.includes("invalid email")) {
    return "Format email tidak valid.";
  }
  return rawMessage || "Terjadi kesalahan. Periksa koneksi internet dan coba lagi.";
}

export async function signOutSupabase(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  const { error } = await client.auth.signOut();
  if (error) {
    console.warn("Supabase signOut warning:", getErrorMessage(error, "signOut failed"));
  }
}

interface RemoteUserSettingsRow {
  dark_mode?: boolean | null;
  home_title?: string[] | null;
  cloud_sync_enabled?: boolean | null;
  auto_extract_metadata?: boolean | null;
  notifications_enabled?: boolean | null;
  updated_at?: string | number | null;
}

export async function syncAllWithSupabase(
  localCollections: Collection[],
  localItems: SavedItem[],
  localSettings: AppSettings,
  options?: {
    deletedCollections?: SyncTombstone[];
    deletedItems?: SyncTombstone[];
    pendingCollectionIds?: ReadonlySet<string>;
    pendingItemIds?: ReadonlySet<string>;
    systemCollection?: Collection;
  }
): Promise<{
  collections: Collection[];
  items: SavedItem[];
  deletedCollections: SyncTombstone[];
  deletedItems: SyncTombstone[];
  remoteSettings?: Partial<AppSettings> | null;
}> {
  const client = getSupabaseClient();
  if (!client || !isSupabaseConfigured) {
    throw new Error("Supabase belum dikonfigurasi.");
  }
  const { data: userData, error: userErr } = await client.auth.getUser();
  if (userErr || !userData.user) {
    throw new Error("Silakan masuk ke akun Supabase terlebih dahulu.");
  }
  const userId = userData.user.id;

  const [colsRes, itemsRes, settingsRes] = await Promise.all([
    client.from("collections").select("*").eq("user_id", userId),
    client.from("saved_items").select("*").eq("user_id", userId),
    client.from("user_settings").select("*").eq("user_id", userId),
  ]);

  if (colsRes.error) throw mapSupabaseSyncError(colsRes.error);
  if (itemsRes.error) throw mapSupabaseSyncError(itemsRes.error);

  const remoteColRecords = (colsRes.data || []).map(mapRowToCollectionRecord);
  const remoteItemRecords = (itemsRes.data || []).map(mapRowToItemRecord);
  const remoteSettingsRow =
    !settingsRes.error && Array.isArray(settingsRes.data) && settingsRes.data.length > 0
      ? (settingsRes.data[0] as RemoteUserSettingsRow)
      : null;

  const systemCollection =
    options?.systemCollection ||
    localCollections.find((c) => c.id === "inbox" || c.isSystem) ||
    DEFAULT_SYSTEM_COLLECTION;

  const colMerge = mergeCollectionsWithTombstones({
    localCollections,
    localTombstones: options?.deletedCollections || [],
    remoteRecords: remoteColRecords,
    systemCollection,
    pendingCollectionIds: options?.pendingCollectionIds,
  });

  const validColIds = new Set(colMerge.collections.map((c) => c.id));
  const fallbackCollectionId =
    colMerge.collections.find((c) => c.id === systemCollection.id || c.isSystem)?.id ||
    colMerge.collections[0]?.id ||
    systemCollection.id;

  const itemMerge = mergeItemsWithTombstones({
    localItems,
    localTombstones: options?.deletedItems || [],
    remoteRecords: remoteItemRecords,
    validCollectionIds: validColIds,
    fallbackCollectionId,
    pendingItemIds: options?.pendingItemIds,
  });

  if (colMerge.collectionsToPush.length > 0) {
    const { error } = await client
      .from("collections")
      .upsert(
        colMerge.collectionsToPush.map((c) =>
          mapCollectionToRow(c.collection, userId, {
            updatedAt: c.updatedAt,
            deletedAt: c.deletedAt,
          })
        ),
        { onConflict: "user_id,id" }
      );
    if (error) throw mapSupabaseSyncError(error);
  }

  if (itemMerge.itemsToPush.length > 0) {
    const { error } = await client
      .from("saved_items")
      .upsert(
        itemMerge.itemsToPush.map((it) =>
          mapItemToRow(it.item, userId, {
            updatedAt: it.updatedAt,
            deletedAt: it.deletedAt,
          })
        ),
        { onConflict: "user_id,id" }
      );
    if (error) throw mapSupabaseSyncError(error);
  }

  const localSettingsUpdatedAt = parseTimestampMs(localSettings.settingsUpdatedAt) ?? 0;
  const remoteSettingsUpdatedAt = remoteSettingsRow
    ? parseTimestampMs(remoteSettingsRow.updated_at) ?? 0
    : 0;
  const shouldAdoptRemoteSettings =
    Boolean(remoteSettingsRow) &&
    (remoteSettingsUpdatedAt > localSettingsUpdatedAt ||
      (localSettingsUpdatedAt === 0 && !localSettings.lastCloudSyncAt && remoteSettingsUpdatedAt > 0));

  let adoptedRemoteSettings: Partial<AppSettings> | null = null;
  if (shouldAdoptRemoteSettings && remoteSettingsRow) {
    const nextSettings: Partial<AppSettings> = {
      settingsUpdatedAt: remoteSettingsUpdatedAt,
    };
    if (typeof remoteSettingsRow.dark_mode === "boolean") {
      nextSettings.darkMode = remoteSettingsRow.dark_mode;
    }
    if (
      Array.isArray(remoteSettingsRow.home_title) &&
      remoteSettingsRow.home_title.length === 2 &&
      typeof remoteSettingsRow.home_title[0] === "string" &&
      typeof remoteSettingsRow.home_title[1] === "string"
    ) {
      nextSettings.homeTitle = [
        remoteSettingsRow.home_title[0],
        remoteSettingsRow.home_title[1],
      ];
    }
    if (typeof remoteSettingsRow.auto_extract_metadata === "boolean") {
      nextSettings.autoExtractMetadata = remoteSettingsRow.auto_extract_metadata;
    }
    if (typeof remoteSettingsRow.notifications_enabled === "boolean") {
      nextSettings.notificationsEnabled = remoteSettingsRow.notifications_enabled;
    }
    adoptedRemoteSettings = nextSettings;
  } else {
    const pushTimestamp =
      localSettingsUpdatedAt > 0 ? localSettingsUpdatedAt : Date.now();
    const { error: settingsErr } = await client.from("user_settings").upsert(
      {
        user_id: userId,
        dark_mode: localSettings.darkMode,
        home_title: localSettings.homeTitle,
        cloud_sync_enabled: localSettings.cloudSyncEnabled,
        auto_extract_metadata: localSettings.autoExtractMetadata,
        notifications_enabled: localSettings.notificationsEnabled,
        updated_at: safeToIsoString(pushTimestamp),
      },
      { onConflict: "user_id" }
    );
    if (settingsErr) throw mapSupabaseSyncError(settingsErr);
  }

  return {
    collections: colMerge.collections,
    items: itemMerge.items,
    deletedCollections: colMerge.tombstones,
    deletedItems: itemMerge.tombstones,
    remoteSettings: adoptedRemoteSettings,
  };
}

export async function getActiveSyncUserId(): Promise<string | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data } = await client.auth.getSession();
    return data.session?.user?.id || null;
  } catch {
    return null;
  }
}

export async function pushCollectionToSupabase(
  col: Collection,
  expectedUserId?: string
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase belum dikonfigurasi.");
  const userId = await getActiveSyncUserId();
  if (!userId) throw new Error("Sesi cloud belum aktif.");
  if (expectedUserId && userId !== expectedUserId) {
    throw new Error("Sesi akun berubah saat sinkronisasi.");
  }

  const { error } = await client
    .from("collections")
    .upsert(mapCollectionToRow(col, userId, { deletedAt: null }), {
      onConflict: "user_id,id",
    });
  if (error) throw mapSupabaseSyncError(error);
}

export async function deleteCollectionFromSupabase(
  collectionId: string,
  deletedAt: number = Date.now(),
  expectedUserId?: string
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase belum dikonfigurasi.");
  const userId = await getActiveSyncUserId();
  if (!userId) throw new Error("Sesi cloud belum aktif.");
  if (expectedUserId && userId !== expectedUserId) {
    throw new Error("Sesi akun berubah saat sinkronisasi.");
  }

  const isoDeleted = safeToIsoString(deletedAt);
  const { error } = await client
    .from("collections")
    .update({
      deleted_at: isoDeleted,
      updated_at: isoDeleted,
    })
    .eq("user_id", userId)
    .eq("id", collectionId);
  if (error) throw mapSupabaseSyncError(error);
}

export async function pushItemToSupabase(
  item: SavedItem,
  expectedUserId?: string
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase belum dikonfigurasi.");
  const userId = await getActiveSyncUserId();
  if (!userId) throw new Error("Sesi cloud belum aktif.");
  if (expectedUserId && userId !== expectedUserId) {
    throw new Error("Sesi akun berubah saat sinkronisasi.");
  }

  const { error } = await client
    .from("saved_items")
    .upsert(mapItemToRow(item, userId, { deletedAt: null }), {
      onConflict: "user_id,id",
    });
  if (error) throw mapSupabaseSyncError(error);
}

export async function deleteItemFromSupabase(
  itemId: string,
  deletedAt: number = Date.now(),
  expectedUserId?: string
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase belum dikonfigurasi.");
  const userId = await getActiveSyncUserId();
  if (!userId) throw new Error("Sesi cloud belum aktif.");
  if (expectedUserId && userId !== expectedUserId) {
    throw new Error("Sesi akun berubah saat sinkronisasi.");
  }

  const isoDeleted = safeToIsoString(deletedAt);
  const { error } = await client
    .from("saved_items")
    .update({
      deleted_at: isoDeleted,
      updated_at: isoDeleted,
    })
    .eq("user_id", userId)
    .eq("id", itemId);
  if (error) throw mapSupabaseSyncError(error);
}

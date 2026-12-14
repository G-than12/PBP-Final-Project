import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import type { AppSettings, Collection, SavedItem } from "../../types/models";

type ModuleLoader = {
  _load: (request: string, parent: NodeModule | null, isMain: boolean) => unknown;
};

interface MockQueryState {
  collectionsRows: Array<Record<string, unknown>>;
  savedItemsRows: Array<Record<string, unknown>>;
  userSettingsRows: Array<Record<string, unknown>>;
  upsertedByTable: Record<string, Array<Record<string, unknown>>>;
  updatedByTable: Array<{
    table: string;
    payload: Record<string, unknown>;
    filters: Record<string, string>;
  }>;
  injectedError: { table: string; error: { code?: string; message: string } } | null;
  activeUserId: string | null;
  configured: boolean;
  codeExchangeCount: number;
}

const mockState: MockQueryState = {
  collectionsRows: [],
  savedItemsRows: [],
  userSettingsRows: [],
  upsertedByTable: {},
  updatedByTable: [],
  injectedError: null,
  activeUserId: "user_123",
  configured: true,
  codeExchangeCount: 0,
};

function makeFakeSupabaseClient() {
  return {
    auth: {
      getUser: async () =>
        mockState.activeUserId
          ? { data: { user: { id: mockState.activeUserId, email: "test@simpanin.id" } }, error: null }
          : { data: { user: null }, error: new Error("Auth session missing") },
      getSession: async () => ({
        data: {
          session: mockState.activeUserId
            ? { user: { id: mockState.activeUserId, email: "test@simpanin.id" } }
            : null,
        },
      }),
      exchangeCodeForSession: async () => {
        mockState.codeExchangeCount += 1;
        return {
          data: { user: { id: mockState.activeUserId || "user_pkce", email: "pkce@simpanin.id" } },
          error: null,
        };
      },
      setSession: async () => ({
        data: { user: { id: mockState.activeUserId || "user_tok", email: "tok@simpanin.id" } },
        error: null,
      }),
      signOut: async () => ({ error: null }),
    },
    from: (table: string) => ({
      select: () => ({
        eq: async () => {
          if (mockState.injectedError?.table === table) {
            return { data: null, error: mockState.injectedError.error };
          }
          if (table === "collections") {
            return { data: mockState.collectionsRows, error: null };
          }
          if (table === "saved_items") {
            return { data: mockState.savedItemsRows, error: null };
          }
          if (table === "user_settings") {
            return { data: mockState.userSettingsRows, error: null };
          }
          return { data: [], error: null };
        },
      }),
      upsert: async (rows: Record<string, unknown> | Array<Record<string, unknown>>) => {
        if (mockState.injectedError?.table === table) {
          return { error: mockState.injectedError.error };
        }
        const normalized = Array.isArray(rows) ? rows : [rows];
        mockState.upsertedByTable[table] = [
          ...(mockState.upsertedByTable[table] || []),
          ...normalized,
        ];
        return { error: null };
      },
      update: (payload: Record<string, unknown>) => {
        const filters: Record<string, string> = {};
        const builder = {
          eq: (col: string, val: string) => {
            filters[col] = val;
            return builder;
          },
          then: (
            resolve: (res: { error: unknown }) => void,
            reject: (err: unknown) => void
          ) => {
            if (mockState.injectedError?.table === table) {
              Promise.resolve({ error: mockState.injectedError.error }).then(resolve, reject);
              return;
            }
            mockState.updatedByTable.push({ table, payload, filters });
            Promise.resolve({ error: null }).then(resolve, reject);
          },
        };
        return builder;
      },
    }),
  };
}

const NodeModule = require("node:module") as ModuleLoader;
const originalLoad = NodeModule._load;
type SupabaseSyncModule = typeof import("../supabaseSync");
let syncModule: SupabaseSyncModule;

const mockConstants: {
  appOwnership: string | null;
  executionEnvironment: string | null;
  expoVersion: string | null;
  linkingUri: string | null;
  expoConfig: { hostUri?: string } | null;
} = {
  appOwnership: null,
  executionEnvironment: null,
  expoVersion: null,
  linkingUri: null,
  expoConfig: null,
};

before(() => {
  NodeModule._load = function patchedLoad(
    request: string,
    parent: NodeModule | null,
    isMain: boolean
  ) {
    if (request === "react-native") {
      return { Platform: { OS: "ios" } };
    }
    if (request === "expo-constants") {
      return {
        __esModule: true,
        default: mockConstants,
      };
    }
    if (request === "expo-linking") {
      return { createURL: (p: string) => `simpanin://${p.replace(/^\//, "")}` };
    }
    if (request === "expo-web-browser") {
      return { maybeCompleteAuthSession: () => {}, openAuthSessionAsync: async () => ({ type: "cancel" }) };
    }
    if (request.endsWith("/lib/supabase") || request === "../lib/supabase") {
      return {
        get isSupabaseConfigured() {
          return mockState.configured;
        },
        getSupabaseUnavailableMessage: () => "Supabase belum dikonfigurasi.",
        getSupabaseClient: () => (mockState.configured ? makeFakeSupabaseClient() : null),
      };
    }
    return originalLoad.call(this, request, parent, isMain);
  };

  syncModule = require("../supabaseSync") as SupabaseSyncModule;
});

after(() => {
  NodeModule._load = originalLoad;
});

beforeEach(() => {
  mockState.collectionsRows = [];
  mockState.savedItemsRows = [];
  mockState.userSettingsRows = [];
  mockState.upsertedByTable = {};
  mockState.updatedByTable = [];
  mockState.injectedError = null;
  mockState.activeUserId = "user_123";
  mockState.configured = true;
  mockState.codeExchangeCount = 0;
});

const DEFAULT_SETTINGS: AppSettings = {
  darkMode: false,
  homeTitle: ["Simpan sekarang.", "Temukan kapan saja."],
  cloudSyncEnabled: true,
  autoExtractMetadata: true,
  notificationsEnabled: false,
  lastCloudSyncAt: null,
};

describe("supabaseSync", () => {
  it("translates Supabase auth errors to consistent Indonesian copy using kamu", () => {
    assert.equal(
      syncModule.translateAuthError(new Error("Invalid login credentials")),
      "Email atau kata sandi salah."
    );
    assert.equal(
      syncModule.translateAuthError(new Error("Email not confirmed")),
      "Email belum diverifikasi. Silakan masukkan kode OTP yang dikirim ke emailmu."
    );
    assert.equal(
      syncModule.translateAuthError(new Error("User already registered")),
      "Email ini sudah terdaftar. Silakan masuk dengan akunmu."
    );
    assert.equal(
      syncModule.translateAuthError(new Error("Token has expired or is invalid")),
      "Kode OTP salah atau sudah kedaluwarsa. Silakan kirim ulang kode."
    );
    assert.equal(
      syncModule.translateAuthError(new Error("Auth session missing")),
      "Sesi pemulihan tidak ditemukan atau sudah kedaluwarsa. Minta ulang email reset sandi."
    );
    assert.equal(
      syncModule.translateAuthError(new Error("Password should be at least 6 characters")),
      "Kata sandi minimal 6 karakter."
    );
    assert.equal(
      syncModule.translateAuthError(new Error("Unable to validate email address")),
      "Format email tidak valid."
    );
  });

  it("merges local and remote entities, pushes local updates, and syncs settings", async () => {
    const localCol: Collection = {
      id: "col_local",
      name: "Koleksi Lokal",
      color: "#F7CB54",
      icon: "folder",
      parentId: null,
      createdAt: 1000,
      updatedAt: 3000,
      deletedAt: null,
    };
    const localItem: SavedItem = {
      id: "item_local",
      url: "https://simpanin.id/1",
      title: "Catatan Lokal",
      description: "",
      source: "Web",
      collectionId: "col_local",
      isPinned: true,
      isReviewed: false,
      tags: ["kerja"],
      notes: "",
      createdAt: 1000,
      updatedAt: 4000,
      deletedAt: null,
    };

    mockState.collectionsRows = [
      {
        id: "col_remote",
        name: "Dari Cloud",
        color: "#8FC9FF",
        icon: "book",
        is_system: false,
        parent_id: null,
        created_at: 1200,
        updated_at: new Date(5000).toISOString(),
        deleted_at: null,
      },
    ];
    mockState.savedItemsRows = [
      {
        id: "item_remote",
        url: "https://remote.example/post",
        title: "Postingan Cloud",
        description: "Isi cloud",
        source: "Instagram",
        collection_id: "col_remote",
        is_pinned: false,
        is_reviewed: true,
        tags: ["inspirasi"],
        notes: "Penting",
        created_at: 1500,
        updated_at: new Date(5000).toISOString(),
        deleted_at: null,
      },
    ];

    const result = await syncModule.syncAllWithSupabase(
      [localCol],
      [localItem],
      DEFAULT_SETTINGS
    );

    assert.equal(
      result.collections.some((c) => c.id === "col_local") &&
        result.collections.some((c) => c.id === "col_remote"),
      true
    );
    assert.equal(
      result.items.some((i) => i.id === "item_local") &&
        result.items.some((i) => i.id === "item_remote"),
      true
    );
    assert.equal(
      mockState.upsertedByTable.collections?.some(
        (r) => r.id === "col_local" && r.user_id === "user_123"
      ),
      true
    );
    assert.equal(
      mockState.upsertedByTable.saved_items?.some(
        (r) => r.id === "item_local" && r.user_id === "user_123"
      ),
      true
    );
    assert.equal(mockState.upsertedByTable.user_settings?.length, 1);
  });

  it("supports soft-delete updates and maps missing deleted_at schema errors", async () => {
    await syncModule.deleteItemFromSupabase("item_x", 1700000005000);
    assert.equal(mockState.updatedByTable.length, 1);
    assert.equal(mockState.updatedByTable[0]?.table, "saved_items");
    assert.equal(mockState.updatedByTable[0]?.filters.id, "item_x");
    assert.equal(mockState.updatedByTable[0]?.filters.user_id, "user_123");

    mockState.injectedError = {
      table: "collections",
      error: { code: "42703", message: "column deleted_at does not exist" },
    };

    await assert.rejects(
      () =>
        syncModule.pushCollectionToSupabase({
          id: "c1",
          name: "Test",
          color: "#F7CB54",
          icon: "folder",
          createdAt: 1000,
        }),
      /Kolom deleted_at belum ada di tabel Supabase/
    );
  });

  it("rejects sync clearly when unauthenticated", async () => {
    mockState.activeUserId = null;
    await assert.rejects(
      () => syncModule.syncAllWithSupabase([], [], DEFAULT_SETTINGS),
      /Silakan masuk ke akun Supabase terlebih dahulu/
    );
  });

  it("pulls newer remote user_settings and enforces PKCE/implicit token protections", async () => {
    mockState.userSettingsRows = [
      {
        dark_mode: true,
        home_title: ["Judul Cloud", "Sub Cloud"],
        auto_extract_metadata: false,
        notifications_enabled: true,
        updated_at: new Date(9000).toISOString(),
      },
    ];

    const pulled = await syncModule.syncAllWithSupabase([], [], {
      ...DEFAULT_SETTINGS,
      settingsUpdatedAt: 1000,
    });
    assert.equal(pulled.remoteSettings?.darkMode, true);
    assert.deepEqual(pulled.remoteSettings?.homeTitle, ["Judul Cloud", "Sub Cloud"]);
    assert.equal(pulled.remoteSettings?.autoExtractMetadata, false);
    assert.equal(pulled.remoteSettings?.notificationsEnabled, true);
    assert.equal(mockState.upsertedByTable.user_settings, undefined);

    await assert.rejects(
      () =>
        syncModule.completeOAuthSessionFromUrl(
          "simpanin://auth#access_token=evil&refresh_token=evil"
        ),
      /Tautan login tidak valid/
    );

    const [firstUser, secondUser] = await Promise.all([
      syncModule.completeOAuthSessionFromUrl("simpanin://auth?code=pkce_once_123"),
      syncModule.completeOAuthSessionFromUrl("simpanin://auth?code=pkce_once_123"),
    ]);
    assert.equal(mockState.codeExchangeCount, 1);
    assert.equal(firstUser?.id, "user_123");
    assert.equal(secondUser?.id, "user_123");

    // Sequential duplicate call (e.g. Linking completes before openAuthSessionAsync returns)
    const thirdUser = await syncModule.completeOAuthSessionFromUrl(
      "simpanin://auth?code=pkce_once_123"
    );
    assert.equal(mockState.codeExchangeCount, 1);
    assert.equal(thirdUser?.id, "user_123");

    const nonRecovery = await syncModule.applyRecoverySessionFromUrl(
      "simpanin://auth?code=oauth_only"
    );
    assert.equal(nonRecovery, false);
  });

  it("builds exp:// redirect URLs inside Expo Go and simpanin://auth in standalone builds", () => {
    mockConstants.appOwnership = null;
    mockConstants.executionEnvironment = "standalone";
    mockConstants.expoVersion = "58.0.0";
    mockConstants.linkingUri = null;
    mockConstants.expoConfig = { hostUri: "192.168.1.50:8081" };
    assert.equal(syncModule.getAuthRedirectUrl(), "simpanin://auth");

    mockConstants.executionEnvironment = "storeClient";
    mockConstants.appOwnership = "expo";
    mockConstants.linkingUri = "exp://192.168.1.50:8081/--/";
    assert.equal(
      syncModule.getAuthRedirectUrl(),
      "exp://192.168.1.50:8081/--/auth"
    );

    mockConstants.linkingUri = null;
    mockConstants.expoConfig = { hostUri: "192.168.1.50:8081" };
    assert.equal(
      syncModule.getAuthRedirectUrl(),
      "exp://192.168.1.50:8081/--/auth"
    );

    mockConstants.appOwnership = null;
    mockConstants.executionEnvironment = null;
    mockConstants.expoVersion = null;
    mockConstants.expoConfig = null;
  });
});

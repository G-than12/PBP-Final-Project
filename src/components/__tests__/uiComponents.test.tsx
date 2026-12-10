import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import React from "react";

type ModuleLoader = {
  _load: (request: string, parent: NodeModule | null, isMain: boolean) => unknown;
};

type ServerRenderer = {
  renderToStaticMarkup: (element: React.ReactElement) => string;
};

const NodeModule = require("node:module") as ModuleLoader;
const originalLoad = NodeModule._load;
const { renderToStaticMarkup } = require("react-dom/server") as ServerRenderer;

type RNMockProps = Record<string, unknown> & {
  children?: React.ReactNode | ((state: { pressed: boolean }) => React.ReactNode);
  accessibilityLabel?: string;
  accessibilityRole?: string;
  disabled?: boolean;
  style?: unknown;
};

class MockAnimatedValue {
  private value: number;
  constructor(initial: number) {
    this.value = initial;
  }
  setValue(next: number) {
    this.value = next;
  }
  stopAnimation() {}
  interpolate(config: { outputRange?: Array<number | string> }) {
    return config.outputRange?.[0] ?? this.value;
  }
}

let CollectionEmptyStateComp: typeof import("../collection/CollectionEmptyState").CollectionEmptyState;
let CollectionFilterTrayComp: typeof import("../collection/CollectionFilterTray").CollectionFilterTray;
let CollectionBatchActionBarComp: typeof import("../collection/CollectionBatchActionBar").CollectionBatchActionBar;
let CollectionSubfoldersSectionComp: typeof import("../collection/CollectionSubfoldersSection").CollectionSubfoldersSection;
let NeoButtonComp: typeof import("../ui/NeoButton").NeoButton;
let NeoHeaderComp: typeof import("../ui/NeoHeader").NeoHeader;
let ManilaFolderCardComp: typeof import("../ui/ManilaFolderCard").ManilaFolderCard;
let FigmaItemCardComp: typeof import("../ui/FigmaItemCard").FigmaItemCard;
let NeoToastComp: typeof import("../ui/NeoToast").NeoToast;
let TagBadgeComp: typeof import("../ui/TagBadge").TagBadge;
let SettingsSectionComp: typeof import("../settings/SettingsShared").SettingsSection;
let SettingsRowCardComp: typeof import("../settings/SettingsShared").SettingsRowCard;
let SignOutConfirmModalComp: typeof import("../settings/SettingsShared").SignOutConfirmModal;
let SearchEmptyCardComp: typeof import("../search/SearchShared").SearchEmptyCard;
let SearchSectionHeaderComp: typeof import("../search/SearchShared").SearchSectionHeader;
let SearchLibraryStatsCardComp: typeof import("../search/SearchShared").SearchLibraryStatsCard;
let ThemeLightPalette: typeof import("../../constants/theme").THEME_LIGHT;
let useSimpanInStoreRef: typeof import("../../store/useSimpanInStore").useSimpanInStore;
let useToastStoreRef: typeof import("../../store/useToastStore").useToastStore;

function createHostComponent(tagName: string) {
  return function MockComponent(props: RNMockProps) {
    const resolvedChildren =
      typeof props.children === "function"
        ? props.children({ pressed: false })
        : props.children;
    const domProps: Record<string, unknown> = {};
    if (props.accessibilityLabel) {
      domProps["aria-label"] = props.accessibilityLabel;
    }
    if (props.accessibilityRole) {
      domProps["data-role"] = props.accessibilityRole;
    }
    if (typeof props.disabled === "boolean") {
      domProps.disabled = props.disabled;
    }
    if (props.style) {
      const flat = Array.isArray(props.style)
        ? Object.assign({}, ...props.style.filter(Boolean))
        : (props.style as Record<string, unknown>);
      if (flat.top !== undefined) domProps["data-top"] = String(flat.top);
      if (flat.bottom !== undefined) domProps["data-bottom"] = String(flat.bottom);
      if (flat.right !== undefined) domProps["data-right"] = String(flat.right);
      if (flat.flex !== undefined) domProps["data-flex"] = String(flat.flex);
      if (flat.width !== undefined) domProps["data-width"] = String(flat.width);
    }
    return React.createElement(tagName, domProps, resolvedChildren);
  };
}

before(() => {
  NodeModule._load = function patchedLoad(
    request: string,
    parent: NodeModule | null,
    isMain: boolean
  ) {
    if (request === "react-native") {
      const View = createHostComponent("div");
      const Text = createHostComponent("span");
      const TouchableOpacity = createHostComponent("button");
      const Pressable = createHostComponent("button");
      const Image = createHostComponent("img");
      const Modal = createHostComponent("div");
      const TouchableWithoutFeedback = createHostComponent("div");
      return {
        Platform: { OS: "web", select: (opts: Record<string, unknown>) => opts.web ?? opts.default },
        StyleSheet: {
          create: <T extends Record<string, unknown>>(obj: T) => obj,
          absoluteFill: {},
        },
        Animated: {
          Value: MockAnimatedValue,
          View,
          add: (a: unknown, b: unknown) => a ?? b,
          spring: () => ({ start: (cb?: () => void) => cb?.() }),
          timing: () => ({ start: (cb?: () => void) => cb?.() }),
          sequence: () => ({ start: (cb?: () => void) => cb?.() }),
          delay: () => ({ start: (cb?: () => void) => cb?.() }),
          loop: () => ({ start: () => {}, stop: () => {} }),
        },
        Easing: {
          out: (fn: (t: number) => number) => fn,
          inOut: (fn: (t: number) => number) => fn,
          cubic: (t: number) => t,
          ease: (t: number) => t,
        },
        View,
        Text,
        TouchableOpacity,
        Pressable,
        Image,
        Modal,
        TouchableWithoutFeedback,
      };
    }
    if (request === "react-native-safe-area-context") {
      return {
        useSafeAreaInsets: () => ({ top: 20, bottom: 16, left: 0, right: 0 }),
      };
    }
    if (request === "@react-native-async-storage/async-storage") {
      return {
        __esModule: true,
        default: {
          getItem: async () => null,
          setItem: async () => {},
          removeItem: async () => {},
        },
      };
    }
    if (request === "expo-haptics") {
      return {
        ImpactFeedbackStyle: { Light: "light", Medium: "medium" },
        selectionAsync: () => {},
        impactAsync: () => {},
      };
    }
    if (request === "expo-notifications") {
      return {
        AndroidImportance: { HIGH: 4 },
        setNotificationHandler: () => {},
        setNotificationChannelAsync: async () => {},
        getPermissionsAsync: async () => ({ status: "denied" }),
        requestPermissionsAsync: async () => ({ status: "denied" }),
        scheduleNotificationAsync: async () => null,
        cancelScheduledNotificationAsync: async () => {},
        getAllScheduledNotificationsAsync: async () => [],
      };
    }
    if (request === "expo-router") {
      return {
        useIsFocused: () => true,
      };
    }
    if (request === "expo-file-system/legacy") {
      return {
        documentDirectory: null,
        getInfoAsync: async () => ({ exists: false }),
        makeDirectoryAsync: async () => {},
        deleteAsync: async () => {},
      };
    }
    if (request === "lucide-react-native") {
      return new Proxy(
        {},
        {
          get: (_, iconName) =>
            function MockIcon() {
              return React.createElement("svg", {
                "data-icon": String(iconName),
              });
            },
        }
      );
    }
    if (request === "react-native-svg") {
      return new Proxy(
        { __esModule: true, default: createHostComponent("svg") },
        {
          get: (target, key) => {
            if (key in target) return target[key as keyof typeof target];
            return createHostComponent("svg");
          },
        }
      );
    }
    return originalLoad.call(this, request, parent, isMain);
  };

  ({ THEME_LIGHT: ThemeLightPalette } = require("../../constants/theme") as typeof import("../../constants/theme"));
  ({ useSimpanInStore: useSimpanInStoreRef } = require("../../store/useSimpanInStore") as typeof import("../../store/useSimpanInStore"));
  ({ useToastStore: useToastStoreRef } = require("../../store/useToastStore") as typeof import("../../store/useToastStore"));
  ({ CollectionEmptyState: CollectionEmptyStateComp } = require("../collection/CollectionEmptyState") as typeof import("../collection/CollectionEmptyState"));
  ({ CollectionFilterTray: CollectionFilterTrayComp } = require("../collection/CollectionFilterTray") as typeof import("../collection/CollectionFilterTray"));
  ({ CollectionBatchActionBar: CollectionBatchActionBarComp } = require("../collection/CollectionBatchActionBar") as typeof import("../collection/CollectionBatchActionBar"));
  ({ CollectionSubfoldersSection: CollectionSubfoldersSectionComp } = require("../collection/CollectionSubfoldersSection") as typeof import("../collection/CollectionSubfoldersSection"));
  ({ NeoButton: NeoButtonComp } = require("../ui/NeoButton") as typeof import("../ui/NeoButton"));
  ({ NeoHeader: NeoHeaderComp } = require("../ui/NeoHeader") as typeof import("../ui/NeoHeader"));
  ({ ManilaFolderCard: ManilaFolderCardComp } = require("../ui/ManilaFolderCard") as typeof import("../ui/ManilaFolderCard"));
  ({ FigmaItemCard: FigmaItemCardComp } = require("../ui/FigmaItemCard") as typeof import("../ui/FigmaItemCard"));
  ({ NeoToast: NeoToastComp } = require("../ui/NeoToast") as typeof import("../ui/NeoToast"));
  ({ TagBadge: TagBadgeComp } = require("../ui/TagBadge") as typeof import("../ui/TagBadge"));
  ({
    SettingsSection: SettingsSectionComp,
    SettingsRowCard: SettingsRowCardComp,
    SignOutConfirmModal: SignOutConfirmModalComp,
  } = require("../settings/SettingsShared") as typeof import("../settings/SettingsShared"));
  ({
    SearchEmptyCard: SearchEmptyCardComp,
    SearchSectionHeader: SearchSectionHeaderComp,
    SearchLibraryStatsCard: SearchLibraryStatsCardComp,
  } = require("../search/SearchShared") as typeof import("../search/SearchShared"));

  useSimpanInStoreRef.setState((prev) => ({
    ...prev,
    settings: { ...prev.settings, darkMode: false },
  }));
});

after(() => {
  NodeModule._load = originalLoad;
});

describe("UI Components SSR rendering", () => {
  it("CollectionEmptyState omits duplicate Simpan Link CTA when empty and shows reset buttons for search/filter", () => {
    const emptyMarkup = renderToStaticMarkup(
      React.createElement(CollectionEmptyStateComp, {
        searchQuery: "",
        filterType: "all",
        isDark: false,
        onClearSearch: () => {},
        onResetFilter: () => {},
        onOpenGuide: () => {},
      })
    );

    assert.match(emptyMarkup, /Belum ada tautan/);
    assert.match(emptyMarkup, /Panduan Simpan/);
    assert.equal(emptyMarkup.includes("Simpan Link"), false);

    const searchMarkup = renderToStaticMarkup(
      React.createElement(CollectionEmptyStateComp, {
        searchQuery: "kuliner",
        filterType: "all",
        isDark: false,
        onClearSearch: () => {},
        onResetFilter: () => {},
        onOpenGuide: () => {},
      })
    );
    assert.match(searchMarkup, /Tidak ada hasil/);
    assert.match(searchMarkup, /Hapus pencarian/);

    const filterMarkup = renderToStaticMarkup(
      React.createElement(CollectionEmptyStateComp, {
        searchQuery: "",
        filterType: "pinned",
        isDark: false,
        onClearSearch: () => {},
        onResetFilter: () => {},
        onOpenGuide: () => {},
      })
    );
    assert.match(filterMarkup, /Belum ada sematan/);
    assert.match(filterMarkup, /Lihat semua/);
  });

  it("CollectionFilterTray renders sliding segmented tabs matching Search style without numeric clutter or status dots", () => {
    const html = renderToStaticMarkup(
      React.createElement(CollectionFilterTrayComp, {
        tabs: [
          { id: "all", label: "Semua", count: 4 },
          { id: "unreviewed", label: "Baru", count: 1 },
          { id: "pinned", label: "Disematkan", count: 0 },
          { id: "deadline", label: "Tenggat", count: 2, hasUrgent: true },
        ],
        activeFilter: "all",
        onSelectFilter: () => {},
      })
    );

    assert.match(html, />Semua</);
    assert.match(html, />Baru</);
    assert.match(html, />Disematkan</);
    assert.match(html, />Tenggat</);
    assert.equal(html.includes("(4)"), false);
    assert.equal(html.includes("(1)"), false);
    assert.equal(html.includes("(0)"), false);
    assert.equal(html.includes("(2)"), false);
    assert.match(html, /aria-label="Semua, 4 simpanan"/);
    assert.match(html, /aria-label="Baru, 1 simpanan belum ditinjau"/);
    assert.match(html, /aria-label="Disematkan, kosong"/);
    assert.match(html, /aria-label="Tenggat, 2 simpanan"/);
  });

  it("CollectionBatchActionBar displays selection count and action buttons cleanly", () => {
    const mockAnim = new MockAnimatedValue(1) as unknown as import("react-native").Animated.Value;
    const html = renderToStaticMarkup(
      React.createElement(CollectionBatchActionBarComp, {
        visible: true,
        progress: mockAnim,
        bottomInset: 16,
        selectedCount: 3,
        allDisplayedSelected: false,
        isDark: false,
        theme: ThemeLightPalette,
        onToggleSelectAll: () => {},
        onExit: () => {},
        onOpenMove: () => {},
        onOpenTag: () => {},
        onMarkReviewed: () => {},
        onOpenDelete: () => {},
      })
    );

    assert.match(html, /3 dipilih/);
    assert.match(html, /Pilih Semua/);
    assert.match(html, /Pindah/);
    assert.match(html, /Tag/);
    assert.match(html, /Tinjau/);
    assert.match(html, /Hapus/);
  });

  it("CollectionSubfoldersSection renders subcollections with item counts and returns empty for 0 subfolders", () => {
    const emptyHtml = renderToStaticMarkup(
      React.createElement(CollectionSubfoldersSectionComp, {
        subcollections: [],
        items: [],
        isDark: false,
        theme: ThemeLightPalette,
        onPressAddSubcollection: () => {},
        onOpenSubcollection: () => {},
        onLongPressSubcollection: () => {},
      })
    );
    assert.equal(emptyHtml, "");

    const html = renderToStaticMarkup(
      React.createElement(CollectionSubfoldersSectionComp, {
        subcollections: [
          {
            id: "sub_1",
            name: "Sarapan",
            color: "#F7CB54",
            icon: "food",
            parentId: "root_1",
            createdAt: 1000,
          },
          {
            id: "sub_2",
            name: "Dessert",
            color: "#A6E3D1",
            icon: "heart",
            parentId: "root_1",
            createdAt: 2000,
          },
        ],
        items: [
          {
            id: "i1",
            url: "https://a.test",
            title: "Bubur",
            description: "",
            source: "Web",
            collectionId: "sub_1",
            isPinned: false,
            isReviewed: false,
            tags: [],
            notes: "",
            createdAt: 1000,
          },
        ],
        isDark: false,
        theme: ThemeLightPalette,
        onPressAddSubcollection: () => {},
        onOpenSubcollection: () => {},
        onLongPressSubcollection: () => {},
      })
    );

    assert.match(html, /SUBKOLEKSI \(2\)/);
    assert.match(html, /Sarapan/);
    assert.match(html, /Dessert/);
  });

  it("NeoButton and TagBadge render labels, disabled state, layout forwarding, and remove button cleanly", () => {
    const btnHtml = renderToStaticMarkup(
      React.createElement(NeoButtonComp, {
        variant: "yellow",
        disabled: true,
        children: "Simpan Tautan",
      })
    );
    assert.match(btnHtml, /Simpan Tautan/);
    assert.match(btnHtml, /disabled=""/);

    const flexBtnHtml = renderToStaticMarkup(
      React.createElement(NeoButtonComp, {
        variant: "danger",
        style: [{ flex: 1 }, { width: "100%" }],
        children: "Hapus",
      })
    );
    assert.match(flexBtnHtml, /<div[^>]*data-flex="1"[^>]*data-width="100%"[^>]*><button/);
    assert.doesNotMatch(flexBtnHtml, /<button[^>]*data-flex="1"/);
    assert.doesNotMatch(flexBtnHtml, /<button[^>]*data-width="100%"/);
    assert.match(flexBtnHtml, /Hapus/);

    const tagHtml = renderToStaticMarkup(
      React.createElement(TagBadgeComp, {
        name: "resep",
        count: 4,
        onRemove: () => {},
      })
    );
    assert.match(tagHtml, /#resep/);
    assert.match(tagHtml, /aria-label="Hapus tag resep"/);

    const selectedTagHtml = renderToStaticMarkup(
      React.createElement(TagBadgeComp, {
        name: "myskill",
        isSelected: true,
        onPress: () => {},
      })
    );
    assert.match(selectedTagHtml, /#myskill/);
    assert.match(selectedTagHtml, /data-icon="Check"/);
  });

  it("NeoToast docks beside FAB when active and lifts above batch bar without covering top header", () => {
    const reactObj = React as unknown as {
      useSyncExternalStore: (
        sub: () => () => void,
        getSnapshot: () => unknown,
        getServerSnapshot?: () => unknown
      ) => unknown;
    };
    const origUseSyncExternalStore = reactObj.useSyncExternalStore;
    reactObj.useSyncExternalStore = (_sub, getSnapshot) => getSnapshot();

    useToastStoreRef.getState().showToast({
      message: "Tersimpan ke Utama",
      tone: "success",
      actionLabel: "Lihat",
      onAction: () => {},
    });

    try {
      // 1. Default screen without FAB/batchBar -> centered bottom
      const defaultHtml = renderToStaticMarkup(React.createElement(NeoToastComp));
      assert.match(defaultHtml, /Tersimpan ke Utama/);
      assert.match(defaultHtml, /Lihat/);
      assert.match(defaultHtml, /data-bottom="28"/);
      assert.match(defaultHtml, /data-right="16"/);

      // 2. Active '+' FAB -> docks left of FAB on the same bottom baseline
      const unregisterFab = useToastStoreRef.getState().registerBottomDock("fab");
      const fabHtml = renderToStaticMarkup(React.createElement(NeoToastComp));
      assert.match(fabHtml, /data-bottom="24"/);
      assert.match(fabHtml, /data-right="92"/);

      // 3. Active multi-select batch bar -> lifts above the batch bar
      const unregisterBatch = useToastStoreRef
        .getState()
        .registerBottomDock("batchBar");
      const batchHtml = renderToStaticMarkup(React.createElement(NeoToastComp));
      assert.match(batchHtml, /data-bottom="136"/);
      assert.match(batchHtml, /data-right="16"/);

      unregisterBatch();
      unregisterFab();
    } finally {
      reactObj.useSyncExternalStore = origUseSyncExternalStore;
      useToastStoreRef.getState().hideToast();
    }
  });

  it("NeoHeader renders centered title, left-aligned subtitle, and back accessibility label", () => {
    const centeredHtml = renderToStaticMarkup(
      React.createElement(NeoHeaderComp, {
        title: "Pengaturan",
        onBack: () => {},
      })
    );
    assert.match(centeredHtml, /Pengaturan/);
    assert.match(centeredHtml, /aria-label="Kembali"/);

    const leftSubHtml = renderToStaticMarkup(
      React.createElement(NeoHeaderComp, {
        title: "Arsip Simpanan",
        subtitle: "Linimasa postingan",
        alignTitle: "left",
        onBack: () => {},
        rightSlot: React.createElement("span", null, "Hari Ini"),
      })
    );
    assert.match(leftSubHtml, /Arsip Simpanan/);
    assert.match(leftSubHtml, /Linimasa postingan/);
    assert.match(leftSubHtml, /Hari Ini/);
  });

  it("memoized ManilaFolderCard and FigmaItemCard render badges, collection tags, and selection state", () => {
    const folderHtml = renderToStaticMarkup(
      React.createElement(ManilaFolderCardComp, {
        collection: {
          id: "inbox",
          name: "Utama",
          color: "#8FC9FF",
          icon: "archive",
          isSystem: true,
          createdAt: 1000,
        },
        itemCount: 5,
        subcollectionCount: 2,
        freshCount: 3,
        isMain: true,
        onPress: () => {},
      })
    );
    assert.match(folderHtml, /Utama/);
    assert.match(folderHtml, /5 simpanan/);
    assert.match(folderHtml, /2 subkoleksi/);
    assert.match(folderHtml, /3 BARU/);
    assert.match(folderHtml, /UTAMA/);

    const itemHtml = renderToStaticMarkup(
      React.createElement(FigmaItemCardComp, {
        item: {
          id: "it_1",
          url: "https://instagram.com/reel/abc",
          title: "Resep Pasta",
          description: "",
          source: "Instagram",
          collectionId: "col_1",
          isPinned: true,
          isReviewed: false,
          tags: ["resep"],
          notes: "",
          createdAt: Date.now(),
        },
        collection: {
          id: "col_1",
          name: "Kuliner",
          color: "#F7CB54",
          icon: "food",
          createdAt: 1000,
        },
        showCollection: true,
        onPress: () => {},
      })
    );
    assert.match(itemHtml, /Resep Pasta/);
    assert.match(itemHtml, /Instagram/);
    assert.match(itemHtml, /Kuliner/);
    assert.match(itemHtml, /BARU/);
  });

  it("Settings shared components and Search shared components render cleanly", () => {
    const settingsHtml = renderToStaticMarkup(
      React.createElement(SettingsSectionComp, {
        title: "SISTEM & PENYIMPANAN",
        theme: ThemeLightPalette,
        children: React.createElement(
          "div",
          null,
          React.createElement(SettingsRowCardComp, {
            icon: React.createElement("span", null, "C"),
            iconBg: "#8FC9FF",
            title: "Sinkronisasi Cloud",
            subtitle: "Aktif",
            theme: ThemeLightPalette,
            showChevron: true,
            onPress: () => {},
          }),
          React.createElement(SignOutConfirmModalComp, {
            visible: true,
            pendingCount: 2,
            onConfirm: () => {},
            onCancel: () => {},
          })
        ),
      })
    );
    assert.match(settingsHtml, /SISTEM &amp; PENYIMPANAN/);
    assert.match(settingsHtml, /Sinkronisasi Cloud/);
    assert.match(settingsHtml, /2 perubahan yang belum tersinkron ke cloud/);

    const mockAnim = new MockAnimatedValue(0) as unknown as import("react-native").Animated.Value;
    const searchHtml = renderToStaticMarkup(
      React.createElement(
        "div",
        null,
        React.createElement(SearchLibraryStatsCardComp, {
          statTabs: [
            {
              id: "Koleksi",
              icon: (() => React.createElement("svg")) as unknown as import("lucide-react-native").LucideIcon,
              count: 4,
              label: "Koleksi",
              activeFill: "#8FC9FF",
            },
          ],
          activeTab: "Koleksi",
          statsGridWidth: 320,
          indicatorOpacity: mockAnim,
          indicatorX: mockAnim,
          onLayoutGrid: () => {},
          onPressTab: () => {},
        }),
        React.createElement(SearchSectionHeaderComp, {
          icon: React.createElement("svg"),
          label: "SEMUA KOLEKSI (4)",
          textColor: "#000000",
        }),
        React.createElement(SearchEmptyCardComp, {
          title: "Hasil tidak ditemukan",
          subtitle: "Coba kata kunci lain.",
          isDark: false,
          theme: ThemeLightPalette,
        })
      )
    );
    assert.match(searchHtml, /PUSTAKAMU/);
    assert.match(searchHtml, /SEMUA KOLEKSI \(4\)/);
    assert.match(searchHtml, /Hasil tidak ditemukan/);
  });
});

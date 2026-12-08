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
let CollectionBatchActionBarComp: typeof import("../collection/CollectionBatchActionBar").CollectionBatchActionBar;
let CollectionSubfoldersSectionComp: typeof import("../collection/CollectionSubfoldersSection").CollectionSubfoldersSection;
let NeoButtonComp: typeof import("../ui/NeoButton").NeoButton;
let NeoToastComp: typeof import("../ui/NeoToast").NeoToast;
let TagBadgeComp: typeof import("../ui/TagBadge").TagBadge;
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
      return {
        Platform: { OS: "web", select: (opts: Record<string, unknown>) => opts.web ?? opts.default },
        StyleSheet: {
          create: <T extends Record<string, unknown>>(obj: T) => obj,
        },
        Animated: {
          Value: MockAnimatedValue,
          View,
          add: (a: unknown, b: unknown) => a ?? b,
          spring: () => ({ start: (cb?: () => void) => cb?.() }),
          timing: () => ({ start: (cb?: () => void) => cb?.() }),
        },
        Easing: {
          out: (fn: (t: number) => number) => fn,
          cubic: (t: number) => t,
        },
        View,
        Text,
        TouchableOpacity,
        Pressable,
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
  ({ CollectionBatchActionBar: CollectionBatchActionBarComp } = require("../collection/CollectionBatchActionBar") as typeof import("../collection/CollectionBatchActionBar"));
  ({ CollectionSubfoldersSection: CollectionSubfoldersSectionComp } = require("../collection/CollectionSubfoldersSection") as typeof import("../collection/CollectionSubfoldersSection"));
  ({ NeoButton: NeoButtonComp } = require("../ui/NeoButton") as typeof import("../ui/NeoButton"));
  ({ NeoToast: NeoToastComp } = require("../ui/NeoToast") as typeof import("../ui/NeoToast"));
  ({ TagBadge: TagBadgeComp } = require("../ui/TagBadge") as typeof import("../ui/TagBadge"));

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

  it("NeoButton and TagBadge render labels, disabled state, and remove button cleanly", () => {
    const btnHtml = renderToStaticMarkup(
      React.createElement(NeoButtonComp, {
        variant: "yellow",
        disabled: true,
        children: "Simpan Tautan",
      })
    );
    assert.match(btnHtml, /Simpan Tautan/);
    assert.match(btnHtml, /disabled=""/);

    const tagHtml = renderToStaticMarkup(
      React.createElement(TagBadgeComp, {
        name: "resep",
        count: 4,
        onRemove: () => {},
      })
    );
    assert.match(tagHtml, /#resep/);
    assert.match(tagHtml, /aria-label="Hapus tag resep"/);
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
      assert.match(batchHtml, /data-bottom="130"/);
      assert.match(batchHtml, /data-right="16"/);

      unregisterBatch();
      unregisterFab();
    } finally {
      reactObj.useSyncExternalStore = origUseSyncExternalStore;
      useToastStoreRef.getState().hideToast();
    }
  });
});

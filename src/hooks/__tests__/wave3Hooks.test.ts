import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";

type ModuleLoader = {
  _load: (request: string, parent: NodeModule | null, isMain: boolean) => unknown;
};

const NodeModule = require("node:module") as ModuleLoader;
const originalLoad = NodeModule._load;

let createDebouncedNoteController: typeof import("../useDebouncedNoteEditor").createDebouncedNoteController;
let resolveSwipeDeckGesture: typeof import("../useSwipeDeck").resolveSwipeDeckGesture;
let formatLocalDateKey: typeof import("../useCalendarNavigation").formatLocalDateKey;
let stepCalendarMonth: typeof import("../useCalendarNavigation").stepCalendarMonth;
let buildCalendarGrid: typeof import("../useCalendarNavigation").buildCalendarGrid;

before(() => {
  NodeModule._load = function patchedLoad(
    request: string,
    parent: NodeModule | null,
    isMain: boolean
  ) {
    if (request === "react-native") {
      return {
        Platform: { OS: "ios" },
        Animated: { Value: class {} },
        Easing: { out: (f: unknown) => f, cubic: (t: number) => t },
        PanResponder: { create: () => ({ panHandlers: {} }) },
        useWindowDimensions: () => ({ width: 390, height: 844 }),
      };
    }
    if (request === "expo-haptics") {
      return {
        selectionAsync: () => {},
      };
    }
    return originalLoad.call(this, request, parent, isMain);
  };

  ({ createDebouncedNoteController } =
    require("../useDebouncedNoteEditor") as typeof import("../useDebouncedNoteEditor"));
  ({ resolveSwipeDeckGesture } =
    require("../useSwipeDeck") as typeof import("../useSwipeDeck"));
  ({ formatLocalDateKey, stepCalendarMonth, buildCalendarGrid } =
    require("../useCalendarNavigation") as typeof import("../useCalendarNavigation"));
});

after(() => {
  NodeModule._load = originalLoad;
});

describe("Wave 3 hooks", () => {
  describe("createDebouncedNoteController", () => {
    it("coalesces rapid edits into one debounced commit and supports immediate flush", async () => {
      const commits: Array<{ id: string; notes: string }> = [];
      const ctrl = createDebouncedNoteController({
        delayMs: 30,
        onCommit: (id, notes) => commits.push({ id, notes }),
      });

      ctrl.syncFromSource("item_1", "Initial");
      ctrl.changeDraft("Initial A");
      ctrl.changeDraft("Initial AB");
      ctrl.changeDraft("Initial ABC");

      assert.equal(commits.length, 0);
      assert.equal(ctrl.isDirty(), true);

      await new Promise((r) => setTimeout(r, 60));
      assert.deepEqual(commits, [{ id: "item_1", notes: "Initial ABC" }]);
      assert.equal(ctrl.isDirty(), false);

      // Flush immediately before timer expires
      ctrl.changeDraft("Urgent note");
      assert.equal(ctrl.flush(), true);
      assert.deepEqual(commits, [
        { id: "item_1", notes: "Initial ABC" },
        { id: "item_1", notes: "Urgent note" },
      ]);
      // Second flush when clean is a no-op
      assert.equal(ctrl.flush(), false);
    });

    it("flushes previous item notes on item switch and suppresses pending commit after cancel()", async () => {
      const commits: Array<{ id: string; notes: string }> = [];
      const ctrl = createDebouncedNoteController({
        delayMs: 40,
        onCommit: (id, notes) => commits.push({ id, notes }),
      });

      ctrl.syncFromSource("item_1", "Old");
      ctrl.changeDraft("Edited item 1");
      // Switching to item_2 must flush item_1 immediately
      ctrl.syncFromSource("item_2", "Fresh 2");
      assert.deepEqual(commits, [{ id: "item_1", notes: "Edited item 1" }]);
      assert.equal(ctrl.getDraft(), "Fresh 2");

      // Cancel on delete prevents pending commit from running on flush or timeout
      ctrl.changeDraft("Should not save");
      ctrl.cancel();
      assert.equal(ctrl.flush(), false);
      await new Promise((r) => setTimeout(r, 60));
      assert.equal(commits.length, 1);

      // External update syncs when clean, preserves draft when dirty
      ctrl.syncFromSource("item_3", "Remote v1");
      assert.equal(ctrl.getDraft(), "Remote v1");
      ctrl.syncFromSource("item_3", "Remote v2");
      assert.equal(ctrl.getDraft(), "Remote v2");

      ctrl.changeDraft("Local typing");
      ctrl.syncFromSource("item_3", "Remote v3");
      assert.equal(ctrl.getDraft(), "Local typing");
      ctrl.cancel();
    });
  });

  describe("resolveSwipeDeckGesture", () => {
    it("determines next, prev, and boundary snap actions cleanly", () => {
      assert.equal(
        resolveSwipeDeckGesture({ dx: -100, vx: -0.1, currentIndex: 0 }),
        "next"
      );
      assert.equal(
        resolveSwipeDeckGesture({ dx: -20, vx: -0.8, currentIndex: 2 }),
        "next"
      );
      // First card cannot swipe back to prev
      assert.equal(
        resolveSwipeDeckGesture({ dx: 120, vx: 0.9, currentIndex: 0 }),
        "snap"
      );
      assert.equal(
        resolveSwipeDeckGesture({ dx: 120, vx: 0.1, currentIndex: 1 }),
        "prev"
      );
      assert.equal(
        resolveSwipeDeckGesture({ dx: 15, vx: 0.2, currentIndex: 1 }),
        "snap"
      );
    });
  });

  describe("useCalendarNavigation helpers", () => {
    it("steps across December/January year boundaries and formats local date keys", () => {
      assert.deepEqual(stepCalendarMonth(2026, 0, -1), { year: 2025, month: 11 });
      assert.deepEqual(stepCalendarMonth(2026, 11, 1), { year: 2027, month: 0 });
      assert.deepEqual(stepCalendarMonth(2026, 5, 1), { year: 2026, month: 6 });

      const sampleDate = new Date(2026, 1, 9, 14, 30, 0);
      assert.equal(formatLocalDateKey(sampleDate), "2026-02-09");
      assert.equal(formatLocalDateKey(sampleDate.getTime()), "2026-02-09");
    });

    it("builds Monday-first 35- or 42-slot calendar grids including leap years", () => {
      // Feb 2024 had 29 days; Feb 1, 2024 was Thursday -> 3 leading days (Mon-Wed) + 29 = 32 -> 35 slots
      const feb2024 = buildCalendarGrid(2024, 1);
      assert.equal(feb2024.length, 35);
      assert.equal(feb2024[0].dateKey, "2024-01-29");
      assert.equal(feb2024[0].isCurrentMonth, false);
      assert.equal(
        feb2024.filter((c) => c.isCurrentMonth).length,
        29
      );

      // Nov 2026: Nov 1, 2026 is Sunday -> 6 leading days (Mon-Sat) + 30 days = 36 -> 42 slots
      const nov2026 = buildCalendarGrid(2026, 10);
      assert.equal(nov2026.length, 42);
      assert.equal(nov2026[0].isCurrentMonth, false);
      assert.equal(nov2026[6].dateKey, "2026-11-01");
      assert.equal(nov2026[6].isCurrentMonth, true);
    });
  });
});

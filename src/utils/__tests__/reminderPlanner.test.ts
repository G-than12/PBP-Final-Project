import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { SavedItem } from "../../types/models";
import {
  getEffectiveReminderTiming,
  planUpcomingDeadlineReminders,
} from "../reminderPlanner";

function makeItem(overrides: Partial<SavedItem> & { id: string }): SavedItem {
  return {
    url: `https://example.com/${overrides.id}`,
    title: overrides.id,
    description: "",
    source: "Web",
    collectionId: "inbox",
    isPinned: false,
    isReviewed: false,
    tags: [],
    notes: "",
    createdAt: 1000,
    ...overrides,
  };
}

describe("reminderPlanner", () => {
  describe("getEffectiveReminderTiming", () => {
    it("falls back to h1 for missing timing or custom without timestamp", () => {
      assert.equal(getEffectiveReminderTiming(null), "h1");
      assert.equal(getEffectiveReminderTiming(undefined), "h1");
      assert.equal(getEffectiveReminderTiming("custom", null), "h1");
      assert.equal(getEffectiveReminderTiming("custom", 123456), "custom");
      assert.equal(getEffectiveReminderTiming("h3"), "h3");
      assert.equal(getEffectiveReminderTiming("h0"), "h0");
    });
  });

  describe("planUpcomingDeadlineReminders", () => {
    it("schedules upcoming items pulled from cloud without reminderNotificationId and skips past/already scheduled ones", () => {
      const now = new Date(2026, 11, 4, 12, 0, 0).getTime(); // 4 Des 2026
      const futureDeadline = new Date(2026, 11, 15, 23, 59, 59).getTime(); // 15 Des 2026
      const pastDeadline = new Date(2026, 11, 1, 23, 59, 59).getTime(); // 1 Des 2026

      const items: SavedItem[] = [
        // Synced from cloud on a new device (no local reminderNotificationId)
        makeItem({
          id: "cloud_upcoming",
          title: "Internship Batch 12",
          deadline: futureDeadline,
          reminderTiming: "h3",
        }),
        // Already scheduled on this device
        makeItem({
          id: "already_scheduled",
          title: "Scheduled Item",
          deadline: futureDeadline,
          reminderTiming: "h1",
          reminderNotificationId: "local_notif_99",
        }),
        // Expired deadline should not schedule on sync
        makeItem({
          id: "past_deadline",
          title: "Past Item",
          deadline: pastDeadline,
          reminderTiming: "h1",
        }),
        // No deadline
        makeItem({
          id: "no_deadline",
          title: "Regular Bookmark",
        }),
      ];

      const planned = planUpcomingDeadlineReminders(items, now);
      assert.equal(planned.length, 1);
      assert.equal(planned[0].itemId, "cloud_upcoming");
      assert.equal(planned[0].timing, "h3");
      assert.equal(
        planned[0].reminderTimestamp,
        new Date(2026, 11, 12, 9, 0, 0).getTime()
      );
    });

    it("includes already-scheduled items when force is enabled", () => {
      const now = new Date(2026, 11, 4, 12, 0, 0).getTime();
      const futureDeadline = new Date(2026, 11, 15, 23, 59, 59).getTime();

      const items: SavedItem[] = [
        makeItem({
          id: "item_1",
          deadline: futureDeadline,
          reminderTiming: "h0",
          reminderNotificationId: "old_id",
        }),
      ];

      const forced = planUpcomingDeadlineReminders(items, now, { force: true });
      assert.equal(forced.length, 1);
      assert.equal(forced[0].timing, "h0");
    });
  });
});

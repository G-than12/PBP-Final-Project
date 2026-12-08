import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  detectDeadlineFromText,
  formatDeadlineDate,
  formatDeadlineFullDate,
  getDeadlineStatus,
  calculateReminderTimestamp,
  getReminderTimingLabel,
  countUrgentDeadlines,
  getQuickReminderPresets,
} from "../deadlineNumberDetector";

describe("deadlineNumberDetector", () => {
  describe("detectDeadlineFromText", () => {
    it("returns null for empty, short, or non-date text", () => {
      assert.equal(detectDeadlineFromText(""), null);
      assert.equal(detectDeadlineFromText("hi"), null);
      assert.equal(detectDeadlineFromText("Catatan belanja harian"), null);
    });

    it("detects date ranges with high confidence using the end date", () => {
      const res = detectDeadlineFromText("Periode pendaftaran 1 - 25 November 2027");
      assert.ok(res);
      assert.equal(res.confidence, "high");
      assert.equal(res.formattedDate, "25 Nov 2027");
      assert.equal(res.date.getFullYear(), 2027);
      assert.equal(res.date.getMonth(), 10);
      assert.equal(res.date.getDate(), 25);
    });

    it("detects contextual keyword dates with Indonesian month variants", () => {
      const res = detectDeadlineFromText("Batas akhir pengumpulan: 5 Pebruari 2027");
      assert.ok(res);
      assert.equal(res.confidence, "high");
      assert.equal(res.formattedDate, "5 Feb 2027");
    });

    it("detects slash and dash numeric dates with keywords", () => {
      const slash = detectDeadlineFromText("Deadline: 25/11/2027 jam 23.59");
      assert.ok(slash);
      assert.equal(slash.confidence, "high");
      assert.equal(slash.formattedDate, "25 Nov 2027");

      const twoDigitYear = detectDeadlineFromText("Batas: 05-03-27");
      assert.ok(twoDigitYear);
      assert.equal(twoDigitYear.formattedDate, "5 Mar 2027");
    });

    it("detects general date patterns with medium confidence", () => {
      const res = detectDeadlineFromText("Seminar dilaksanakan tanggal 18 Agustus 2027 di aula");
      assert.ok(res);
      assert.equal(res.confidence, "medium");
      assert.equal(res.formattedDate, "18 Agu 2027");
    });

    it("rolls year forward when omitted and date already passed", (t) => {
      t.mock.timers.enable({ apis: ["Date"], now: new Date(2027, 9, 15, 10, 0, 0) }); // 15 Okt 2027
      const res = detectDeadlineFromText("Deadline: 10 Januari");
      assert.ok(res);
      assert.equal(res.formattedDate, "10 Jan 2028");
    });

    it("ignores invalid calendar days", () => {
      assert.equal(detectDeadlineFromText("Deadline: 45 November 2027"), null);
      assert.equal(detectDeadlineFromText("Deadline: 31 Februari 2027"), null);
    });

    it("detects dual-month date ranges even after non-date numbers in caption", () => {
      const caption =
        "🚀 OPEN RECRUITMENT – INTERNSHIP RAPIER BATCH 12\n" +
        "Kesempatan terbaik buat kamu!\n\n" +
        "🗓️ Recruitment Period:\n01 Desember- 15 Desember 2026";
      const res = detectDeadlineFromText(caption);
      assert.ok(res);
      assert.equal(res.confidence, "high");
      assert.equal(res.formattedDate, "15 Des 2026");
      assert.equal(res.date.getDate(), 15);
      assert.equal(res.date.getMonth(), 11);
      assert.equal(res.date.getFullYear(), 2026);
    });

    it("scans past false numeric word matches to find valid general date later in text", () => {
      const text = "Batch 12 Kesempatan emas tersedia!\nClosing date: 20 Januari 2027";
      const res = detectDeadlineFromText(text);
      assert.ok(res);
      assert.equal(res.formattedDate, "20 Jan 2027");
    });

    it("supports English month-first dates and ISO keyword dates", () => {
      const en = detectDeadlineFromText("Application Deadline:\nDecember 15, 2026");
      assert.ok(en);
      assert.equal(en.confidence, "high");
      assert.equal(en.formattedDate, "15 Des 2026");

      const iso = detectDeadlineFromText("Deadline: 2027-02-14");
      assert.ok(iso);
      assert.equal(iso.formattedDate, "14 Feb 2027");
    });
  });

  describe("formatDeadlineDate & formatDeadlineFullDate", () => {
    // 25 November 2027 is Thursday (Kamis)
    const ts = new Date(2027, 10, 25, 14, 30, 0).getTime();

    it("formats short date with and without year/day", () => {
      assert.equal(formatDeadlineDate(ts), "25 Nov 2027");
      assert.equal(formatDeadlineDate(ts, { withYear: false }), "25 Nov");
      assert.equal(formatDeadlineDate(ts, { withDay: true }), "Kamis, 25 Nov 2027");
    });

    it("formats full Indonesian date string", () => {
      assert.equal(formatDeadlineFullDate(ts), "Kamis, 25 November 2027");
    });
  });

  describe("getDeadlineStatus", () => {
    it("computes passed, today, H-1, warning, and normal statuses accurately", (t) => {
      t.mock.timers.enable({ apis: ["Date"], now: new Date(2027, 4, 10, 12, 0, 0) }); // 10 Mei 2027

      const passed = getDeadlineStatus(new Date(2027, 4, 8, 23, 59, 0).getTime());
      assert.equal(passed.urgency, "passed");
      assert.equal(passed.daysRemaining, -2);
      assert.equal(passed.badgeLabel, "Lewat 2 hr");

      const today = getDeadlineStatus(new Date(2027, 4, 10, 23, 59, 0).getTime());
      assert.equal(today.urgency, "urgent");
      assert.equal(today.daysRemaining, 0);
      assert.equal(today.badgeLabel, "Hari Ini");

      const tomorrow = getDeadlineStatus(new Date(2027, 4, 11, 23, 59, 0).getTime());
      assert.equal(tomorrow.urgency, "urgent");
      assert.equal(tomorrow.daysRemaining, 1);
      assert.equal(tomorrow.badgeLabel, "Besok (H-1)");

      const warning = getDeadlineStatus(new Date(2027, 4, 13, 23, 59, 0).getTime());
      assert.equal(warning.urgency, "warning");
      assert.equal(warning.daysRemaining, 3);
      assert.equal(warning.badgeLabel, "Sisa 3 hr");

      const normal = getDeadlineStatus(new Date(2027, 4, 20, 23, 59, 0).getTime());
      assert.equal(normal.urgency, "normal");
      assert.equal(normal.daysRemaining, 10);
      assert.equal(normal.badgeLabel, "20 Mei");
    });
  });

  describe("calculateReminderTimestamp & getReminderTimingLabel", () => {
    const deadlineTs = new Date(2027, 10, 25, 23, 59, 59).getTime();

    it("computes h3, h1, h0, and custom timestamps", () => {
      const h3 = new Date(calculateReminderTimestamp(deadlineTs, "h3"));
      assert.equal(h3.getDate(), 22);
      assert.equal(h3.getHours(), 9);
      assert.equal(h3.getMinutes(), 0);

      const h1 = new Date(calculateReminderTimestamp(deadlineTs, "h1"));
      assert.equal(h1.getDate(), 24);
      assert.equal(h1.getHours(), 9);

      const h0 = new Date(calculateReminderTimestamp(deadlineTs, "h0"));
      assert.equal(h0.getDate(), 25);
      assert.equal(h0.getHours(), 8);

      const customTs = new Date(2027, 10, 23, 15, 30, 0).getTime();
      assert.equal(calculateReminderTimestamp(deadlineTs, "custom", customTs), customTs);
    });

    it("returns readable Indonesian labels for reminder timings", () => {
      assert.equal(getReminderTimingLabel("h3"), "H-3 (09:00 WIB)");
      assert.equal(getReminderTimingLabel("h1"), "H-1 (09:00 WIB)");
      assert.equal(getReminderTimingLabel("h0"), "Hari H (08:00 WIB)");
      assert.equal(getReminderTimingLabel("custom"), "Waktu Kustom");
      assert.equal(getReminderTimingLabel(null), "Belum diatur");
      assert.equal(getReminderTimingLabel(undefined), "Belum diatur");
    });
  });

  describe("countUrgentDeadlines & getQuickReminderPresets", () => {
    it("counts overdue and <= 3 day deadlines and skips items without deadlines", () => {
      const now = new Date(2026, 11, 8, 10, 0, 0).getTime();
      const twoDays = now + 2 * 86400000;
      const fiveDays = now + 5 * 86400000;
      const overdue = now - 86400000;

      assert.equal(
        countUrgentDeadlines(
          [{ deadline: null }, { deadline: twoDays }, { deadline: fiveDays }, { deadline: overdue }],
          now
        ),
        2
      );
    });

    it("computes tomorrow, upcoming weekend, and 3-day presets at end of day", () => {
      // Tuesday Dec 8, 2026 -> tomorrow=Dec 9, weekend(Sat)=Dec 12, +3d=Dec 11
      const tuesday = new Date(2026, 11, 8, 10, 0, 0).getTime();
      const presets = getQuickReminderPresets(tuesday);
      assert.deepEqual(
        presets.map((p) => [p.id, new Date(p.timestamp).getDate()]),
        [
          ["tomorrow", 9],
          ["weekend", 12],
          ["three_days", 11],
        ]
      );
    });
  });
});

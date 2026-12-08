/**
 * Utility to parse and detect deadline dates from text/captions
 * and compute reminder schedules.
 */

const ID_MONTHS: Record<string, number> = {
  januari: 0,
  january: 0,
  jan: 0,
  februari: 1,
  february: 1,
  pebruari: 1,
  feb: 1,
  maret: 2,
  march: 2,
  mar: 2,
  april: 3,
  apr: 3,
  mei: 4,
  may: 4,
  juni: 5,
  june: 5,
  jun: 5,
  juli: 6,
  july: 6,
  jul: 6,
  agustus: 7,
  august: 7,
  agu: 7,
  ags: 7,
  aug: 7,
  september: 8,
  sep: 8,
  sept: 8,
  oktober: 9,
  october: 9,
  okt: 9,
  oct: 9,
  november: 10,
  nopember: 10,
  nov: 10,
  desember: 11,
  december: 11,
  des: 11,
  dec: 11,
};

const MONTH_NAMES_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des"
];

const MONTH_NAMES_FULL = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

const DAY_NAMES_ID = [
  "Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"
];

export interface DetectedDeadline {
  date: Date;
  dateTimestamp: number;
  detectedSnippet: string;
  formattedDate: string;
  confidence: "high" | "medium";
}

function buildValidatedDeadline(params: {
  day: number;
  monthIdx: number;
  explicitYear?: number;
  snippet: string;
  confidence: "high" | "medium";
  now: Date;
}): DetectedDeadline | null {
  const { day, monthIdx, explicitYear, snippet, confidence, now } = params;
  if (!Number.isInteger(monthIdx) || monthIdx < 0 || monthIdx > 11) return null;
  if (!Number.isInteger(day) || day < 1 || day > 31) return null;

  let year = explicitYear ?? now.getFullYear();
  if (explicitYear === undefined) {
    const candidate = new Date(year, monthIdx, day, 23, 59, 59);
    if (
      candidate.getMonth() === monthIdx &&
      candidate.getDate() === day &&
      candidate.getTime() < now.getTime() - 24 * 3600 * 1000
    ) {
      year += 1;
    }
  }

  const targetDate = new Date(year, monthIdx, day, 23, 59, 59);
  if (
    targetDate.getFullYear() !== year ||
    targetDate.getMonth() !== monthIdx ||
    targetDate.getDate() !== day
  ) {
    return null;
  }

  return {
    date: targetDate,
    dateTimestamp: targetDate.getTime(),
    detectedSnippet: snippet.trim(),
    formattedDate: `${day} ${MONTH_NAMES_SHORT[monthIdx]} ${year}`,
    confidence,
  };
}

/**
 * Detect deadline or event date from text (captions, notes, titles).
 */
export function detectDeadlineFromText(text: string): DetectedDeadline | null {
  if (!text || typeof text !== "string") return null;

  const cleanText = text.trim();
  if (cleanText.length < 3) return null;

  const now = new Date();

  // Pattern 1A: Date ranges with month on both sides (e.g. "01 Desember- 15 Desember 2026")
  const dualMonthRangeRegex =
    /\b(\d{1,2})\s+([a-zA-Z]{3,12})(?:,?\s+\d{4})?\s*(?:-|–|—|s\.?d\.?|sampai(?:\s+dengan)?|hingga|to)\s*(\d{1,2})\s+([a-zA-Z]{3,12})(?:,?\s*(\d{4}))?\b/gi;
  for (const match of cleanText.matchAll(dualMonthRangeRegex)) {
    const startMonthIdx = ID_MONTHS[match[2].toLowerCase()];
    const endMonthIdx = ID_MONTHS[match[4].toLowerCase()];
    if (startMonthIdx === undefined || endMonthIdx === undefined) continue;

    const startDay = parseInt(match[1], 10);
    const endDay = parseInt(match[3], 10);
    if (startDay < 1 || startDay > 31) continue;

    const explicitYear = match[5] ? parseInt(match[5], 10) : undefined;
    const built = buildValidatedDeadline({
      day: endDay,
      monthIdx: endMonthIdx,
      explicitYear,
      snippet: match[0],
      confidence: "high",
      now,
    });
    if (built) return built;
  }

  // Pattern 1B: Date ranges sharing ending month ("1 - 25 November 2026", "10 s.d. 25 Des")
  const singleMonthRangeRegex =
    /\b(\d{1,2})\s*(?:-|–|—|s\.?d\.?|sampai(?:\s+dengan)?|hingga|to)\s*(\d{1,2})\s+([a-zA-Z]{3,12})(?:,?\s*(\d{4}))?\b/gi;
  for (const match of cleanText.matchAll(singleMonthRangeRegex)) {
    const startDay = parseInt(match[1], 10);
    const endDay = parseInt(match[2], 10);
    const monthIdx = ID_MONTHS[match[3].toLowerCase()];
    if (monthIdx === undefined || startDay < 1 || startDay > 31) continue;

    const explicitYear = match[4] ? parseInt(match[4], 10) : undefined;
    const built = buildValidatedDeadline({
      day: endDay,
      monthIdx,
      explicitYear,
      snippet: match[0],
      confidence: "high",
      now,
    });
    if (built) return built;
  }

  // Pattern 1C: English month-first date range ("December 1 - 15, 2026" or "Dec 1 - Dec 15, 2026")
  const englishRangeRegex =
    /\b([a-zA-Z]{3,12})\s+(\d{1,2})(?:,?\s*\d{4})?\s*(?:-|–|—|s\.?d\.?|sampai(?:\s+dengan)?|hingga|to)\s*(?:([a-zA-Z]{3,12})\s+)?(\d{1,2})(?:,?\s*(\d{4}))?\b/gi;
  for (const match of cleanText.matchAll(englishRangeRegex)) {
    const startMonthIdx = ID_MONTHS[match[1].toLowerCase()];
    const endMonthIdx = match[3]
      ? ID_MONTHS[match[3].toLowerCase()]
      : startMonthIdx;
    if (startMonthIdx === undefined || endMonthIdx === undefined) continue;

    const startDay = parseInt(match[2], 10);
    const endDay = parseInt(match[4], 10);
    if (startDay < 1 || startDay > 31) continue;

    const explicitYear = match[5] ? parseInt(match[5], 10) : undefined;
    const built = buildValidatedDeadline({
      day: endDay,
      monthIdx: endMonthIdx,
      explicitYear,
      snippet: match[0],
      confidence: "high",
      now,
    });
    if (built) return built;
  }

  // Pattern 1D: Numeric slash/dash ranges ("01/12/2026 - 15/12/2026")
  const numericRangeRegex =
    /\b\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?\s*(?:-|–|—|s\.?d\.?|sampai(?:\s+dengan)?|hingga|to)\s*(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})\b/gi;
  for (const match of cleanText.matchAll(numericRangeRegex)) {
    const day = parseInt(match[1], 10);
    const monthIdx = parseInt(match[2], 10) - 1;
    let year = parseInt(match[3], 10);
    if (year < 100) year += 2000;

    const built = buildValidatedDeadline({
      day,
      monthIdx,
      explicitYear: year,
      snippet: match[0],
      confidence: "high",
      now,
    });
    if (built) return built;
  }

  // Pattern 2A: Contextual deadline keywords + Day Month [Year]
  const keywordPrefix =
    "(?:application\\s+deadline|deadline|tenggat(?:\\s+waktu)?|batas(?:\\s+(?:akhir|pendaftaran|pengumpulan|registrasi|submit)){0,2}|ditutup(?:\\s+(?:pada|tanggal))?|close[ds]?(?:\\s+on)?|due(?:\\s*date)?|terakhir(?:\\s+(?:daftar|pendaftaran|submit|pengumpulan))?|recruitment\\s+period|registration\\s+period|periode(?:\\s+pendaftaran)?|s\\.?d\\.?|sampai|hingga)";
  const keywordDateRegex = new RegExp(
    `${keywordPrefix}(?:\\s*[:\\-]\\s*|\\s+)(\\d{1,2})\\s+([a-zA-Z]{3,12})(?:,?\\s*(\\d{4}))?\\b`,
    "gi"
  );
  for (const match of cleanText.matchAll(keywordDateRegex)) {
    const day = parseInt(match[1], 10);
    const monthIdx = ID_MONTHS[match[2].toLowerCase()];
    if (monthIdx === undefined) continue;

    const explicitYear = match[3] ? parseInt(match[3], 10) : undefined;
    const built = buildValidatedDeadline({
      day,
      monthIdx,
      explicitYear,
      snippet: match[0],
      confidence: "high",
      now,
    });
    if (built) return built;
  }

  // Pattern 2B: Contextual deadline keywords + Month Day, [Year] (e.g. "Application Deadline: December 15, 2026")
  const keywordMonthFirstRegex = new RegExp(
    `${keywordPrefix}(?:\\s*[:\\-]\\s*|\\s+)([a-zA-Z]{3,12})\\s+(\\d{1,2})(?:,?\\s*(\\d{4}))?\\b`,
    "gi"
  );
  for (const match of cleanText.matchAll(keywordMonthFirstRegex)) {
    const monthIdx = ID_MONTHS[match[1].toLowerCase()];
    const day = parseInt(match[2], 10);
    if (monthIdx === undefined) continue;

    const explicitYear = match[3] ? parseInt(match[3], 10) : undefined;
    const built = buildValidatedDeadline({
      day,
      monthIdx,
      explicitYear,
      snippet: match[0],
      confidence: "high",
      now,
    });
    if (built) return built;
  }

  // Pattern 3: Slash, dash, or ISO formats with keywords ("Deadline: 25/11/2026", "Batas: 05-03-27", "Deadline: 2026-12-15")
  const kwIsoRegex = new RegExp(
    `${keywordPrefix}(?:\\s*[:\\-]\\s*|\\s+)(\\d{4})-(\\d{1,2})-(\\d{1,2})\\b`,
    "gi"
  );
  for (const match of cleanText.matchAll(kwIsoRegex)) {
    const year = parseInt(match[1], 10);
    const monthIdx = parseInt(match[2], 10) - 1;
    const day = parseInt(match[3], 10);
    const built = buildValidatedDeadline({
      day,
      monthIdx,
      explicitYear: year,
      snippet: match[0],
      confidence: "high",
      now,
    });
    if (built) return built;
  }

  const kwSlashRegex =
    /(?:deadline|tenggat|batas|ditutup|due|close[ds]?)(?:\s*[:\-]\s*|\s+)(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?\b/gi;
  for (const match of cleanText.matchAll(kwSlashRegex)) {
    const day = parseInt(match[1], 10);
    const monthIdx = parseInt(match[2], 10) - 1;
    let explicitYear = match[3] ? parseInt(match[3], 10) : undefined;
    if (explicitYear !== undefined && explicitYear < 100) explicitYear += 2000;

    const built = buildValidatedDeadline({
      day,
      monthIdx,
      explicitYear,
      snippet: match[0],
      confidence: "high",
      now,
    });
    if (built) return built;
  }

  // Pattern 4A: General Day Month [Year] scanned globally (skips non-month numbers like "Batch 12 Kesempatan")
  const generalDateRegex = /\b(\d{1,2})\s+([a-zA-Z]{3,12})(?:,?\s*(\d{4}))?\b/gi;
  for (const match of cleanText.matchAll(generalDateRegex)) {
    const day = parseInt(match[1], 10);
    const monthIdx = ID_MONTHS[match[2].toLowerCase()];
    if (monthIdx === undefined) continue;

    const explicitYear = match[3] ? parseInt(match[3], 10) : undefined;
    const built = buildValidatedDeadline({
      day,
      monthIdx,
      explicitYear,
      snippet: match[0],
      confidence: "medium",
      now,
    });
    if (built) return built;
  }

  // Pattern 4B: General Month Day, [Year] (e.g. "December 15, 2026")
  const generalMonthFirstRegex = /\b([a-zA-Z]{3,12})\s+(\d{1,2}),\s*(\d{4})\b/gi;
  for (const match of cleanText.matchAll(generalMonthFirstRegex)) {
    const monthIdx = ID_MONTHS[match[1].toLowerCase()];
    const day = parseInt(match[2], 10);
    const year = parseInt(match[3], 10);
    if (monthIdx === undefined) continue;

    const built = buildValidatedDeadline({
      day,
      monthIdx,
      explicitYear: year,
      snippet: match[0],
      confidence: "medium",
      now,
    });
    if (built) return built;
  }

  return null;
}

/**
 * Format deadline date to Indonesian string
 */
export function formatDeadlineDate(
  timestamp: number,
  options: { withDay?: boolean; withYear?: boolean } = {}
): string {
  const date = new Date(timestamp);
  const dayName = DAY_NAMES_ID[date.getDay()];
  const day = date.getDate();
  const month = MONTH_NAMES_SHORT[date.getMonth()];
  const year = date.getFullYear();

  if (options.withDay) {
    return `${dayName}, ${day} ${month} ${year}`;
  }
  if (options.withYear === false) {
    return `${day} ${month}`;
  }
  return `${day} ${month} ${year}`;
}

export function formatDeadlineFullDate(timestamp: number): string {
  const date = new Date(timestamp);
  const dayName = DAY_NAMES_ID[date.getDay()];
  const day = date.getDate();
  const month = MONTH_NAMES_FULL[date.getMonth()];
  const year = date.getFullYear();
  return `${dayName}, ${day} ${month} ${year}`;
}

export type DeadlineUrgency = "urgent" | "warning" | "normal" | "passed";

export interface DeadlineStatus {
  label: string;
  badgeLabel: string;
  urgency: DeadlineUrgency;
  daysRemaining: number;
}

/**
 * Calculate remaining days and urgency status
 */
export function getDeadlineStatus(deadlineTimestamp: number): DeadlineStatus {
  const now = new Date();
  // Normalize both to start of day for clean day difference
  const nowDate = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const target = new Date(deadlineTimestamp);
  const targetDate = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();

  const diffMs = targetDate - nowDate;
  const days = Math.round(diffMs / (24 * 60 * 60 * 1000));

  if (days < 0) {
    const passedDays = Math.abs(days);
    return {
      label: `Lewat ${passedDays} hari`,
      badgeLabel: `Lewat ${passedDays} hr`,
      urgency: "passed",
      daysRemaining: days,
    };
  }

  if (days === 0) {
    return {
      label: "Hari ini adalah tenggat akhir",
      badgeLabel: "Hari Ini",
      urgency: "urgent",
      daysRemaining: 0,
    };
  }

  if (days === 1) {
    return {
      label: "Besok adalah batas akhir (H-1)",
      badgeLabel: "Besok (H-1)",
      urgency: "urgent",
      daysRemaining: 1,
    };
  }

  if (days <= 3) {
    return {
      label: `Tersisa ${days} hari lagi (H-${days})`,
      badgeLabel: `Sisa ${days} hr`,
      urgency: "warning",
      daysRemaining: days,
    };
  }

  return {
    label: `Tersisa ${days} hari lagi`,
    badgeLabel: `${formatDeadlineDate(deadlineTimestamp, { withYear: false })}`,
    urgency: "normal",
    daysRemaining: days,
  };
}

/**
 * Calculate the exact notification fire timestamp based on timing preset
 */
export function calculateReminderTimestamp(
  deadlineTimestamp: number,
  timing: "h3" | "h1" | "h0" | "custom",
  customTimestamp?: number | null
): number {
  if (timing === "custom" && customTimestamp) {
    return customTimestamp;
  }

  const deadline = new Date(deadlineTimestamp);
  const year = deadline.getFullYear();
  const month = deadline.getMonth();
  const date = deadline.getDate();

  if (timing === "h3") {
    // 3 days before deadline at 09:00 WIB
    const target = new Date(year, month, date - 3, 9, 0, 0);
    return target.getTime();
  }

  if (timing === "h1") {
    // 1 day before deadline at 09:00 WIB
    const target = new Date(year, month, date - 1, 9, 0, 0);
    return target.getTime();
  }

  // "h0" - On the day at 08:00 WIB
  const target = new Date(year, month, date, 8, 0, 0);
  return target.getTime();
}

/**
 * Human readable label for reminder timing
 */
export function getReminderTimingLabel(
  timing: "h3" | "h1" | "h0" | "custom" | null | undefined
): string {
  switch (timing) {
    case "h3":
      return "H-3 (09:00 WIB)";
    case "h1":
      return "H-1 (09:00 WIB)";
    case "h0":
      return "Hari H (08:00 WIB)";
    case "custom":
      return "Waktu Kustom";
    default:
      return "Belum diatur";
  }
}

/**
 * Counts saved items whose deadline is overdue or within the next 3 days.
 */
export function countUrgentDeadlines(
  items: ReadonlyArray<{ deadline?: number | null }>,
  now: number = Date.now()
): number {
  const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
  return items.filter(
    (it) => typeof it.deadline === "number" && it.deadline <= now + threeDaysMs
  ).length;
}

export interface QuickReminderPreset {
  id: "tomorrow" | "weekend" | "three_days";
  label: string;
  timestamp: number;
}

/**
 * Computes natural 1-tap reminder timestamps (end-of-day local time) for quick selection.
 */
export function getQuickReminderPresets(
  now: number = Date.now()
): QuickReminderPreset[] {
  const base = new Date(now);
  const makeEndOfDay = (dayOffset: number) => {
    const d = new Date(
      base.getFullYear(),
      base.getMonth(),
      base.getDate() + dayOffset,
      23,
      59,
      59,
      999
    );
    return d.getTime();
  };

  const dayOfWeek = base.getDay(); // 0=Sun .. 6=Sat
  const weekendOffset =
    dayOfWeek === 6 ? 1 : dayOfWeek === 0 ? 6 : 6 - dayOfWeek;

  return [
    { id: "tomorrow", label: "Besok", timestamp: makeEndOfDay(1) },
    { id: "weekend", label: "Akhir pekan", timestamp: makeEndOfDay(weekendOffset) },
    { id: "three_days", label: "3 hari lagi", timestamp: makeEndOfDay(3) },
  ];
}

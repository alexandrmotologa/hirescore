import { BusyInterval, Interviewer, ScheduledInterview } from "../storage/types";

const FIXED_MD_HOLIDAYS: ReadonlyArray<{ monthDay: string; nameEn: string; nameRo: string }> = [
  { monthDay: "01-01", nameEn: "New Year's Day", nameRo: "Anul Nou" },
  { monthDay: "01-07", nameEn: "Orthodox Christmas", nameRo: "Crăciunul pe stil vechi" },
  { monthDay: "01-08", nameEn: "Orthodox Christmas (Day 2)", nameRo: "A doua zi de Crăciun" },
  { monthDay: "03-08", nameEn: "International Women's Day", nameRo: "Ziua Internațională a Femeii" },
  { monthDay: "05-01", nameEn: "Labour Day", nameRo: "Ziua Muncii" },
  { monthDay: "05-09", nameEn: "Europe / Victory Day", nameRo: "Ziua Europei / Victoriei" },
  { monthDay: "06-01", nameEn: "Children's Day", nameRo: "Ziua Copilului" },
  { monthDay: "08-27", nameEn: "Independence Day", nameRo: "Ziua Independenței" },
  { monthDay: "08-31", nameEn: "Limba Noastră", nameRo: "Sărbătoarea Limba Noastră" },
  { monthDay: "12-25", nameEn: "Christmas Day", nameRo: "Crăciunul pe stil nou" },
];

const MOVABLE_MD_HOLIDAYS: Readonly<Record<string, { nameEn: string; nameRo: string }>> = {
  "2025-04-21": { nameEn: "Orthodox Easter Monday", nameRo: "A doua zi de Paște" },
  "2025-04-28": { nameEn: "Memorial Day (Paștele Blajinilor)", nameRo: "Paștele Blajinilor" },
  "2026-04-13": { nameEn: "Orthodox Easter Monday", nameRo: "A doua zi de Paște" },
  "2026-04-20": { nameEn: "Memorial Day (Paștele Blajinilor)", nameRo: "Paștele Blajinilor" },
  "2027-05-03": { nameEn: "Orthodox Easter Monday", nameRo: "A doua zi de Paște" },
  "2027-05-10": { nameEn: "Memorial Day (Paștele Blajinilor)", nameRo: "Paștele Blajinilor" },
};

export interface AvailableInterviewSlot {
  startIso: string;
  endIso: string;
  dateIso: string;
  durationMinutes: 45 | 60;
  interviewersAvailable: string[];
}

export interface SlotSearchResult {
  slots: AvailableInterviewSlot[];
  scannedBusinessDays: number;
  excludedHolidays: Array<{ date: string; nameEn: string; nameRo: string }>;
  bottleneckInterviewerName: string | null;
}

export function parseIsoDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function formatIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const dt = parseIsoDate(isoDate);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatIsoDate(dt);
}

export function isWeekendIso(isoDate: string): boolean {
  const day = parseIsoDate(isoDate).getUTCDay();
  return day === 0 || day === 6;
}

export function getPublicHoliday(
  isoDate: string
): { date: string; nameEn: string; nameRo: string } | null {
  const movable = MOVABLE_MD_HOLIDAYS[isoDate];
  if (movable) {
    return { date: isoDate, ...movable };
  }
  const monthDay = isoDate.slice(5);
  const fixed = FIXED_MD_HOLIDAYS.find((h) => h.monthDay === monthDay);
  if (fixed) {
    return { date: isoDate, nameEn: fixed.nameEn, nameRo: fixed.nameRo };
  }
  return null;
}

function intervalsOverlap(
  aStartMs: number,
  aEndMs: number,
  bStartMs: number,
  bEndMs: number
): boolean {
  return aStartMs < bEndMs && bStartMs < aEndMs;
}

function getChisinauOffsetHours(dateIso: string): number {
  // Moldova observes EET (UTC+2) in winter and EEST (UTC+3) from last Sunday of March to last Sunday of October
  const month = Number(dateIso.slice(5, 7));
  if (month >= 4 && month <= 9) return 3;
  if (month === 11 || month === 12 || month <= 2) return 2;
  const dt = parseIsoDate(dateIso);
  const year = dt.getUTCFullYear();
  const lastDayOfMonth = new Date(Date.UTC(year, month, 0));
  const lastSunday = lastDayOfMonth.getUTCDate() - lastDayOfMonth.getUTCDay();
  const day = dt.getUTCDate();
  if (month === 3) return day >= lastSunday ? 3 : 2;
  return day < lastSunday ? 3 : 2;
}

function toUtcMsFromLocalChisinau(dateIso: string, minutesFromMidnight: number): number {
  const [y, m, d] = dateIso.split("-").map(Number);
  const offsetHours = getChisinauOffsetHours(dateIso);
  const hours = Math.floor(minutesFromMidnight / 60);
  const mins = minutesFromMidnight % 60;
  return Date.UTC(y, m - 1, d, hours - offsetHours, mins, 0, 0);
}

/**
 * Scans business hours (09:00-17:30 Europe/Chisinau, Mon-Fri, excluding Moldova public holidays)
 * and returns up to `limit` conflict-free interview windows for all selected interviewers
 * while also avoiding double-booking existing scheduled interviews.
 */
export function findConflictFreeSlots(params: {
  interviewers: Interviewer[];
  selectedInterviewerIds: string[];
  existingInterviews: ScheduledInterview[];
  candidateId?: string;
  startDateIso: string;
  durationMinutes: 45 | 60;
  businessDaysWindow?: number;
  limit?: number;
}): SlotSearchResult {
  const {
    interviewers,
    selectedInterviewerIds,
    existingInterviews,
    candidateId,
    startDateIso,
    durationMinutes,
    businessDaysWindow = 10,
    limit = 3,
  } = params;

  const panel = interviewers.filter((m) => selectedInterviewerIds.includes(m.id));
  if (panel.length === 0) {
    return {
      slots: [],
      scannedBusinessDays: 0,
      excludedHolidays: [],
      bottleneckInterviewerName: null,
    };
  }

  // Merge each interviewer's static busy intervals with already-scheduled active interviews
  const busyByInterviewer = new Map<string, Array<{ startMs: number; endMs: number }>>();
  const conflictCounts = new Map<string, number>();

  for (const member of panel) {
    const intervals: Array<{ startMs: number; endMs: number }> = member.busyIntervals.map(
      (b: BusyInterval) => ({
        startMs: new Date(b.startIso).getTime(),
        endMs: new Date(b.endIso).getTime(),
      })
    );

    for (const scheduled of existingInterviews) {
      if (scheduled.status === "cancelled") continue;
      if (scheduled.interviewerIds.includes(member.id)) {
        intervals.push({
          startMs: new Date(scheduled.startIso).getTime(),
          endMs: new Date(scheduled.endIso).getTime(),
        });
      }
    }
    busyByInterviewer.set(member.id, intervals);
    conflictCounts.set(member.id, 0);
  }

  const candidateBusy = existingInterviews
    .filter((s) => s.status !== "cancelled" && candidateId && s.candidateId === candidateId)
    .map((s) => ({
      startMs: new Date(s.startIso).getTime(),
      endMs: new Date(s.endIso).getTime(),
    }));

  const slots: AvailableInterviewSlot[] = [];
  const excludedHolidays: Array<{ date: string; nameEn: string; nameRo: string }> = [];
  let cursorDate = startDateIso;
  let scannedBusinessDays = 0;
  let safetyCounter = 0;

  // Business hours: 09:00 (540) to 17:30 (1050) in 30-min increments
  const workStartMins = 9 * 60;
  const workEndMins = 17 * 60 + 30;

  while (scannedBusinessDays < businessDaysWindow && safetyCounter < 45) {
    safetyCounter += 1;

    if (!isWeekendIso(cursorDate)) {
      const holiday = getPublicHoliday(cursorDate);
      if (holiday) {
        excludedHolidays.push(holiday);
      } else {
        scannedBusinessDays += 1;

        for (
          let startMin = workStartMins;
          startMin + durationMinutes <= workEndMins;
          startMin += 30
        ) {
          const slotStartMs = toUtcMsFromLocalChisinau(cursorDate, startMin);
          const slotEndMs = slotStartMs + durationMinutes * 60_000;

          const candidateConflict = candidateBusy.some((b) =>
            intervalsOverlap(slotStartMs, slotEndMs, b.startMs, b.endMs)
          );
          if (candidateConflict) continue;

          let allFree = true;
          for (const member of panel) {
            const busyList = busyByInterviewer.get(member.id) ?? [];
            const hasConflict = busyList.some((b) =>
              intervalsOverlap(slotStartMs, slotEndMs, b.startMs, b.endMs)
            );
            if (hasConflict) {
              allFree = false;
              conflictCounts.set(member.id, (conflictCounts.get(member.id) ?? 0) + 1);
            }
          }

          if (allFree) {
            slots.push({
              startIso: new Date(slotStartMs).toISOString(),
              endIso: new Date(slotEndMs).toISOString(),
              dateIso: cursorDate,
              durationMinutes,
              interviewersAvailable: panel.map((m) => m.fullName),
            });
            if (slots.length >= limit) {
              return {
                slots,
                scannedBusinessDays,
                excludedHolidays,
                bottleneckInterviewerName: null,
              };
            }
          }
        }
      }
    }

    cursorDate = addDaysIso(cursorDate, 1);
  }

  let bottleneckInterviewerName: string | null = null;
  if (slots.length === 0) {
    let maxConflicts = -1;
    for (const member of panel) {
      const count = conflictCounts.get(member.id) ?? 0;
      if (count > maxConflicts) {
        maxConflicts = count;
        bottleneckInterviewerName = member.fullName;
      }
    }
  }

  return {
    slots,
    scannedBusinessDays,
    excludedHolidays,
    bottleneckInterviewerName,
  };
}

function toIcsUtcStamp(iso: string): string {
  const dt = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${dt.getUTCFullYear()}${pad(dt.getUTCMonth() + 1)}${pad(dt.getUTCDate())}` +
    `T${pad(dt.getUTCHours())}${pad(dt.getUTCMinutes())}${pad(dt.getUTCSeconds())}Z`
  );
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function foldIcsLine(line: string): string {
  if (line.length <= 75) return line;
  const parts: string[] = [];
  let idx = 0;
  parts.push(line.slice(0, 75));
  idx = 75;
  while (idx < line.length) {
    parts.push(` ${line.slice(idx, idx + 74)}`);
    idx += 74;
  }
  return parts.join("\r\n");
}

/**
 * Generates an RFC-5545 compliant .ICS calendar invite with CRLF line endings
 * and 75-octet line folding.
 */
export function buildInterviewIcs(params: {
  uid: string;
  summary: string;
  description: string;
  startIso: string;
  endIso: string;
  organizerEmail?: string;
  attendees: Array<{ name: string; email: string }>;
  location?: string;
}): string {
  const nowStamp = toIcsUtcStamp(new Date().toISOString());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//hirescore//Interview Scheduler//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:REQUEST",
    "BEGIN:VEVENT",
    `UID:${escapeIcsText(params.uid)}@hirescore.app`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${toIcsUtcStamp(params.startIso)}`,
    `DTEND:${toIcsUtcStamp(params.endIso)}`,
    `SUMMARY:${escapeIcsText(params.summary)}`,
    `DESCRIPTION:${escapeIcsText(params.description)}`,
    `LOCATION:${escapeIcsText(params.location || "Video Conference")}`,
    `ORGANIZER;CN=hirescore Recruitment:mailto:${params.organizerEmail || "talent@hirescore.local"}`,
    ...params.attendees
      .filter((a) => a.email)
      .map(
        (a) =>
          `ATTENDEE;CN=${escapeIcsText(a.name)};ROLE=REQ-PARTICIPANT;RSVP=TRUE:mailto:${a.email}`
      ),
    "STATUS:CONFIRMED",
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return lines.map(foldIcsLine).join("\r\n") + "\r\n";
}

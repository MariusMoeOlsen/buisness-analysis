// Small date helpers. All dates are treated as UTC so results are the same on
// every machine. Formats used in the CSV files:
//   date:      "2026-10-14"
//   date-time: "2026-10-14T09:30"

const DAY_MS = 24 * 60 * 60 * 1000;

export function toDate(value: string): Date {
  // "2026-10-14" or "2026-10-14T09:30"
  return new Date(value.length === 10 ? `${value}T00:00Z` : `${value}Z`);
}

export function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function formatDateTime(d: Date): string {
  return d.toISOString().slice(0, 16);
}

export function addDays(date: string, days: number): string {
  return formatDate(new Date(toDate(date).getTime() + days * DAY_MS));
}

export function addHours(dateTime: string, hours: number): string {
  return formatDateTime(new Date(toDate(dateTime).getTime() + hours * 60 * 60 * 1000));
}

export function hoursBetween(from: string, to: string): number {
  return (toDate(to).getTime() - toDate(from).getTime()) / (60 * 60 * 1000);
}

/** Whole days from `from` to `to`, inclusive of both ends. */
export function daysInclusive(from: string, to: string): number {
  return Math.round((toDate(to).getTime() - toDate(from).getTime()) / DAY_MS) + 1;
}

export function monthKey(date: string): string {
  return date.slice(0, 7); // "2026-10"
}

export function lastDayOfMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return formatDate(new Date(Date.UTC(y, m, 0)));
}

/** ISO week key, e.g. "2026-W42". */
export function isoWeekKey(date: string): string {
  const d = toDate(date.slice(0, 10));
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - day + 3); // Thursday of this week
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const week =
    1 +
    Math.round(
      ((d.getTime() - firstThursday.getTime()) / DAY_MS - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7,
    );
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** True when `date` (date or date-time) falls within [from, to], both inclusive days. */
export function inRange(date: string, from: string, to: string): boolean {
  const day = date.slice(0, 10);
  return day >= from && day <= to;
}

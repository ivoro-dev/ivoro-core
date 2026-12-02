import { env } from "./env";

const tz = env.timezone;

function partsIn(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { y: get("year"), m: get("month"), d: get("day"), h: get("hour"), min: get("minute"), s: get("second") };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Today's date (YYYY-MM-DD) in the business timezone. */
export function today(): string {
  const { y, m, d } = partsIn(new Date());
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Adds days to a YYYY-MM-DD date. */
export function addDays(date: string, days: number): string {
  const t = new Date(`${date}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + days);
  return t.toISOString().slice(0, 10);
}

/** Converts a datetime-local value ("2026-11-29T14:30"), read in the business timezone, to ISO UTC. */
export function localInputToIso(local: string): string {
  const guess = new Date(`${local}:00Z`);
  const p = partsIn(guess);
  const offset = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s) - guess.getTime();
  return new Date(guess.getTime() - offset).toISOString();
}

/** ISO timestamp to a datetime-local value in the business timezone. */
export function isoToLocalInput(iso: string): string {
  const p = partsIn(new Date(iso));
  return `${p.y}-${pad(p.m)}-${pad(p.d)}T${pad(p.h)}:${pad(p.min)}`;
}

/** "29 Nov 2026" from a YYYY-MM-DD date. */
export function formatDate(date: string | null | undefined): string {
  if (!date) return "—";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${date.slice(0, 10)}T00:00:00Z`),
  );
}

/** "29 Nov 2026, 14:30" from an ISO timestamp, in the business timezone. */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: tz,
  }).format(new Date(iso));
}

/** YYYY-MM-DD of an ISO timestamp, in the business timezone. */
export function isoToDate(iso: string): string {
  const { y, m, d } = partsIn(new Date(iso));
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Hour of day (0-23) in the business timezone. */
export function currentHour(): number {
  return partsIn(new Date()).h;
}

/** Whole days from today to a YYYY-MM-DD date (negative = in the past). */
export function daysFromToday(date: string): number {
  const ms = new Date(`${date.slice(0, 10)}T00:00:00Z`).getTime() - new Date(`${today()}T00:00:00Z`).getTime();
  return Math.round(ms / 86_400_000);
}

/** "Today", "Tomorrow", "In 3 days", "Yesterday", "4 days late"; falls back to the date past two weeks. */
export function relativeDay(date: string): string {
  const n = daysFromToday(date);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "1 day late";
  if (n < 0) return n >= -14 ? `${-n} days late` : formatDate(date);
  return n <= 14 ? `In ${n} days` : formatDate(date);
}

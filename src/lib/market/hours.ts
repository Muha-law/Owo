const nyParts = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "short",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23", // hour12:false can print "24" at midnight
});

const OPEN_MINUTE = 9 * 60 + 30;
const CLOSE_MINUTE = 16 * 60;
const EARLY_CLOSE_MINUTE = 13 * 60;

/**
 * Official NYSE closures and 1:00 p.m. early closes, from nyse.com/markets/hours-calendars (read 3 Dec 2026).
 * shortcut: covers 2026–2027 only; add each year from the same page (it already lists 2028).
 */
export const NYSE_HOLIDAYS: Record<string, string> = {
  "2026-01-01": "New Year's Day",
  "2026-01-19": "Martin Luther King, Jr. Day",
  "2026-02-16": "Washington's Birthday",
  "2026-04-03": "Good Friday",
  "2026-05-25": "Memorial Day",
  "2026-06-19": "Juneteenth",
  "2026-07-03": "Independence Day (observed)",
  "2026-09-07": "Labor Day",
  "2026-11-26": "Thanksgiving Day",
  "2026-12-25": "Christmas Day",
  "2027-01-01": "New Year's Day",
  "2027-01-18": "Martin Luther King, Jr. Day",
  "2027-02-15": "Washington's Birthday",
  "2027-03-26": "Good Friday",
  "2027-05-31": "Memorial Day",
  "2027-06-18": "Juneteenth (observed)",
  "2027-07-05": "Independence Day (observed)",
  "2027-09-06": "Labor Day",
  "2027-11-25": "Thanksgiving Day",
  "2027-12-24": "Christmas Day (observed)",
};

/** Days the NYSE closes at 1:00 p.m. New York time. 2027 lists only the day after Thanksgiving. */
export const NYSE_EARLY_CLOSES = ["2026-11-27", "2026-12-24", "2027-11-26"];

/** NYSE regular session: 9:30–16:00 New York time (13:00 on early-close days), weekdays except holidays. DST via Intl. */
export function isNyseOpen(date: Date): boolean {
  const parts = nyParts.formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  if (part("weekday") === "Sat" || part("weekday") === "Sun") return false;
  const day = `${part("year")}-${part("month")}-${part("day")}`;
  if (day in NYSE_HOLIDAYS) return false;
  const close = NYSE_EARLY_CLOSES.includes(day) ? EARLY_CLOSE_MINUTE : CLOSE_MINUTE;
  const minute = Number(part("hour")) * 60 + Number(part("minute"));
  return minute >= OPEN_MINUTE && minute < close;
}

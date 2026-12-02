const nyParts = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23", // hour12:false can print "24" at midnight
});

const OPEN_MINUTE = 9 * 60 + 30;
const CLOSE_MINUTE = 16 * 60;

/** NYSE regular session: Mon-Fri 9:30-16:00 New York time (DST handled by Intl). */
// shortcut: ignores exchange holidays and early closes; add a holiday calendar before launch.
export function isNyseOpen(date: Date): boolean {
  const parts = nyParts.formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  if (part("weekday") === "Sat" || part("weekday") === "Sun") return false;
  const minute = Number(part("hour")) * 60 + Number(part("minute"));
  return minute >= OPEN_MINUTE && minute < CLOSE_MINUTE;
}

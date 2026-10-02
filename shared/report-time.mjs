const timeZone = "Asia/Kathmandu";
const calendarDate = new Intl.DateTimeFormat("en-CA", {
  timeZone, year: "numeric", month: "2-digit", day: "2-digit",
});
const fullDate = new Intl.DateTimeFormat("en-GB", {
  timeZone, day: "numeric", month: "short", year: "numeric",
});
const clockTime = new Intl.DateTimeFormat("en-US", {
  timeZone, hour: "numeric", minute: "2-digit", hour12: true,
});

export function formatReportTime(value, now = new Date()) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const day = calendarDate.format(date);
  const today = calendarDate.format(now);
  const yesterday = calendarDate.format(new Date(now.getTime() - 86400000));
  const label = day === today ? "Today" : day === yesterday ? "Yesterday" : fullDate.format(date);
  return `${label}, ${clockTime.format(date)} NPT`;
}

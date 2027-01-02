import { isIsoDate } from "./dates";

export interface CalendarItem {
  id: string;
  title: string;
  institution: string | null;
  deadline: string | null;
  url: string | null;
}

const escapeText = (s: string) =>
  s.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/[,;]/g, "\\$&");

/** Calendar lines are limited to 75 bytes; longer ones continue after a space. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  const out: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > 73) {
      out.push(current);
      current = "";
      size = 0;
    }
    current += char;
    size += bytes;
  }
  out.push(current);
  return out.join("\r\n ");
}

/** An iCalendar file with one all-day event and two reminders per deadline. */
export function buildDeadlineCalendar(items: CalendarItem[], now: Date = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//DoomX Academia//Deadlines//EN"];
  for (const item of items) {
    const day = item.deadline?.slice(0, 10) ?? "";
    if (!isIsoDate(day)) continue;
    const next = new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
    const summary = `Deadline: ${item.title}${item.institution ? ` (${item.institution})` : ""}`;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${item.id.replace(/[^\w.-]/g, "-")}@doomx-academia`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day.replace(/-/g, "")}`,
      `DTEND;VALUE=DATE:${next.replace(/-/g, "")}`,
      `SUMMARY:${escapeText(summary)}`,
      "TRANSP:TRANSPARENT"
    );
    if (item.url && /^https?:\/\/\S+$/.test(item.url)) lines.push(`URL:${item.url}`);
    for (const days of [7, 1]) {
      lines.push(
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        `DESCRIPTION:${escapeText(summary)}`,
        `TRIGGER:-P${days}D`,
        "END:VALARM"
      );
    }
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

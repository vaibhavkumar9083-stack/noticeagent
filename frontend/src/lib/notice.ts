import { ApiError } from "@/lib/api";
import type { Task } from "@/lib/types";

const pad = (n: number) => String(n).padStart(2, "0");

/** Hindi sample: two items on one date + a venue that is "to be announced". Dates are relative to today. */
export function buildHindiSample(): string {
  const d1 = new Date();
  d1.setDate(d1.getDate() + 1);
  const d2 = new Date();
  d2.setDate(d2.getDate() + 6);
  const f = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  return `राजकीय उच्चतर माध्यमिक विद्यालय, लखनऊ
सूचना (Notice)

सभी कक्षा 10 और 12 के छात्रों को सूचित किया जाता है कि बोर्ड परीक्षा फॉर्म जमा करने की अंतिम तिथि ${f(d1)} है। फॉर्म विद्यालय कार्यालय में सुबह 10:00 बजे से दोपहर 1:00 बजे तक जमा किए जाएंगे। Late fee ₹200 लगेगी।

उसी दिन ${f(d1)} को सुबह 11:00 बजे Science Exhibition का आयोजन किया जाएगा। स्थान (venue) की सूचना बाद में दी जाएगी।

अभिभावक-शिक्षक बैठक (PTM) ${f(d2)} को होगी।

नियम:
1. सभी छात्र अपना पहचान पत्र (ID card) साथ लाएँ।
2. Mobile phone लाना मना है।
3. अधूरे फॉर्म स्वीकार नहीं किए जाएंगे।

आज्ञा से,
प्रधानाचार्य`;
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const body = err.body as { detail?: unknown } | null;
    if (typeof body?.detail === "string") return body.detail;
    if (err.status === 422) return "Some input was not accepted. Please check and try again.";
    return `Something went wrong (error ${err.status}). Please try again.`;
  }
  if (err instanceof TypeError) return "Could not reach the server. Check your internet connection and try again.";
  return "Something went wrong. Please try again.";
}

/** Deadline instant in local time; missing time = end of day. */
export function deadlineDate(date: string, time: string | null): Date {
  const [y, m, d] = date.split("-").map(Number);
  if (time) {
    const [h, min] = time.split(":").map(Number);
    return new Date(y, m - 1, d, h, min);
  }
  return new Date(y, m - 1, d, 23, 59, 59);
}

export function formatDate(date: string | null): string {
  if (!date) return "Not mentioned";
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

export function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (!a.date && !b.date) return 0;
    if (!a.date) return 1;
    if (!b.date) return -1;
    return (a.date + (a.time ?? "99:99")).localeCompare(b.date + (b.time ?? "99:99"));
  });
}

const icsEscape = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

export function buildIcs(title: string, tasks: Task[]): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const events = tasks
    .filter((t) => t.date)
    .map((t) => {
      const ymd = t.date!.replace(/-/g, "");
      let when: string[];
      if (t.time) {
        const start = deadlineDate(t.date!, t.time);
        const end = new Date(start.getTime() + 60 * 60 * 1000);
        const fmt = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
        when = [`DTSTART:${fmt(start)}`, `DTEND:${fmt(end)}`];
      } else {
        const next = deadlineDate(t.date!, "00:00");
        next.setDate(next.getDate() + 1);
        when = [`DTSTART;VALUE=DATE:${ymd}`, `DTEND;VALUE=DATE:${next.getFullYear()}${pad(next.getMonth() + 1)}${pad(next.getDate())}`];
      }
      return [
        "BEGIN:VEVENT",
        `UID:${t.id}@noticeagent`,
        `DTSTAMP:${stamp}`,
        ...when,
        `SUMMARY:${icsEscape(t.title)}`,
        `DESCRIPTION:${icsEscape(`${t.notes ? t.notes + "\n" : ""}From notice: ${title}`)}`,
        "END:VEVENT",
      ].join("\r\n");
    });
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//NoticeAgent//EN", "CALSCALE:GREGORIAN", ...events, "END:VCALENDAR"].join("\r\n");
}

export function buildWhatsAppText(title: string, summary: string, tasks: Task[]): string {
  const lines = tasks.map((t) => `• ${t.title} — ${t.date ? formatDate(t.date) : "Date not mentioned"}${t.time ? ` ${t.time}` : ""}`);
  return `*${title}*\n\n${summary}\n\n*Task plan:*\n${lines.join("\n")}\n\n— via NoticeAgent`;
}

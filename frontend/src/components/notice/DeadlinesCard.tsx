import { useEffect, useState } from "react";
import { CalendarClock, Clock, MapPin } from "lucide-react";
import { deadlineDate, formatDate } from "@/lib/notice";
import type { Deadline } from "@/lib/types";
import { cn } from "@/lib/utils";
import Section, { NotMentioned } from "./Section";

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function Countdown({ date, time, now }: { date: string | null; time: string | null; now: number }) {
  if (!date) return <NotMentioned testId="deadline-countdown-ticker" />;
  const diff = deadlineDate(date, time).getTime() - now;
  if (diff <= 0) {
    return <span data-testid="deadline-countdown-ticker" data-urgent="false" className="rounded-md bg-slate-200 px-2 py-1 font-mono text-xs font-semibold text-slate-700">Passed</span>;
  }
  const s = Math.floor(diff / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const urgent = diff < 24 * 3600 * 1000;
  const label = `${d > 0 ? `${d}d ` : ""}${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m ${String(sec).padStart(2, "0")}s`;
  return (
    <span
      data-testid="deadline-countdown-ticker"
      data-urgent={urgent ? "true" : "false"}
      className={cn(
        "rounded-md border px-2 py-1 font-mono text-xs font-semibold tabular-nums",
        urgent ? "animate-urgent-pulse border-red-300 bg-red-50 text-red-700" : "border-sky-200 bg-sky-50 text-sky-800",
      )}
    >
      {label}
    </span>
  );
}

export default function DeadlinesCard({ deadlines }: { deadlines: Deadline[] }) {
  const now = useNow();
  return (
    <Section title="Deadlines" icon={<CalendarClock className="size-4" />} testId="deadlines-card">
      {deadlines.length === 0 ? (
        <p data-testid="deadlines-empty" className="text-sm text-muted-foreground">No dates or deadlines — Not mentioned in the notice.</p>
      ) : (
        <ul className="space-y-3">
          {deadlines.map((d, i) => {
            const urgent = d.date ? deadlineDate(d.date, d.time).getTime() - now < 24 * 3600 * 1000 && deadlineDate(d.date, d.time).getTime() > now : false;
            return (
              <li key={i} data-testid="deadline-item"
                className={cn("rounded-xl border p-3 transition-colors", urgent ? "border-red-200 bg-red-50/60" : "border-border bg-secondary/40")}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-semibold leading-snug">{d.title}</p>
                  <Countdown date={d.date} time={d.time} now={now} />
                </div>
                <div className="mt-2 grid gap-1 text-sm text-muted-foreground sm:grid-cols-2">
                  <span className="flex items-center gap-1.5"><CalendarClock className="size-3.5" />
                    {d.date ? formatDate(d.date) : <NotMentioned />}
                  </span>
                  <span className="flex items-center gap-1.5"><Clock className="size-3.5" />
                    {d.time ? d.time : <NotMentioned />}
                  </span>
                  <span data-testid="deadline-venue" className="flex items-center gap-1.5 sm:col-span-2"><MapPin className="size-3.5" />
                    {d.venue === "Not mentioned" ? <NotMentioned /> : d.venue}
                  </span>
                </div>
                {d.details !== "Not mentioned" && <p className="mt-2 text-sm">{d.details}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

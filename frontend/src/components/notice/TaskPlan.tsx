import { CalendarPlus, CheckCircle2, ClipboardList, Plus, Share2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { buildIcs, buildWhatsAppText } from "@/lib/notice";
import type { PlanState, Task } from "@/lib/types";
import { cn } from "@/lib/utils";
import Section from "./Section";
import SendToGithub from "./SendToGithub";

interface Props {
  title: string;
  summary: string;
  plan: PlanState;
  onChange: (plan: PlanState) => void;
}

export default function TaskPlan({ title, summary, plan, onChange }: Props) {
  const { tasks, approved } = plan;
  const done: Record<string, boolean> = Object.fromEntries(plan.done_ids.map((id) => [id, true]));
  const setTasks = (next: Task[]) => onChange({ ...plan, tasks: next });
  const toggleDone = (id: string, value: boolean) =>
    onChange({ ...plan, done_ids: value ? [...plan.done_ids.filter((d) => d !== id), id] : plan.done_ids.filter((d) => d !== id) });
  const setApproved = (value: boolean) => onChange({ ...plan, approved: value });

  const completed = tasks.filter((t) => done[t.id]).length;
  const pct = tasks.length ? Math.round((completed / tasks.length) * 100) : 0;

  const update = (id: string, patch: Partial<Task>) => setTasks(tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  const remove = (id: string) => onChange({ ...plan, tasks: tasks.filter((t) => t.id !== id), done_ids: plan.done_ids.filter((d) => d !== id) });
  const add = () => setTasks([...tasks, { id: crypto.randomUUID(), title: "New task", date: null, time: null, notes: "" }]);

  const downloadIcs = () => {
    const blob = new Blob([buildIcs(title, tasks)], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "notice"}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(buildWhatsAppText(title, summary, tasks))}`;

  return (
    <Section title="Task plan" icon={<ClipboardList className="size-4" />} testId="task-plan-card">
      <div className="mb-4">
        <div className="mb-1.5 flex justify-between text-xs font-medium text-muted-foreground">
          <span data-testid="task-progress-label">{completed} of {tasks.length} done</span>
          <span className="font-mono">{pct}%</span>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-secondary" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} data-testid="task-progress-bar">
          <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </div>
      </div>

      {tasks.length === 0 && <p className="mb-3 text-sm text-muted-foreground">No tasks found in the notice. Add your own below.</p>}

      <ul className="space-y-2.5">
        {tasks.map((t) => (
          <li key={t.id} data-testid="task-item"
            className={cn("rounded-xl border border-border p-3 transition-colors", done[t.id] ? "bg-emerald-50/70" : "bg-secondary/40")}>
            <div className="flex items-start gap-3">
              <Checkbox
                className="mt-2.5"
                data-testid="task-item-checkbox"
                aria-label={`Mark "${t.title}" done`}
                checked={!!done[t.id]}
                onCheckedChange={(c) => toggleDone(t.id, !!c)}
              />
              <div className="min-w-0 flex-1 space-y-2">
                <Input
                  data-testid="task-edit-input"
                  value={t.title}
                  onChange={(e) => update(t.id, { title: e.target.value })}
                  className={cn("h-9 bg-card font-medium", done[t.id] && "text-muted-foreground line-through")}
                  aria-label="Task title"
                />
                <div className="flex flex-wrap gap-2">
                  <Input type="date" data-testid="task-date-input" value={t.date ?? ""} aria-label="Task date"
                    onChange={(e) => update(t.id, { date: e.target.value || null })} className="h-8 w-auto bg-card text-sm" />
                  <Input type="time" data-testid="task-time-input" value={t.time ?? ""} aria-label="Task time"
                    onChange={(e) => update(t.id, { time: e.target.value || null })} className="h-8 w-auto bg-card text-sm" />
                  {!t.date && <span className="self-center font-mono text-xs text-slate-500">Date: Not mentioned</span>}
                </div>
                {t.notes && <p className="text-xs text-muted-foreground">{t.notes}</p>}
              </div>
              <Button variant="ghost" size="icon-sm" aria-label="Delete task" data-testid="task-delete-btn" onClick={() => remove(t.id)}>
                <Trash2 className="size-4" />
              </Button>
            </div>
          </li>
        ))}
      </ul>

      <Button variant="outline" size="sm" className="mt-3" onClick={add} data-testid="add-task-btn">
        <Plus className="size-4" /> Add task
      </Button>

      <div className="mt-6 border-t border-border pt-5">
        {!approved ? (
          <Button data-testid="approve-plan-btn" className="h-11 w-full bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => setApproved(true)}>
            <CheckCircle2 className="size-4" /> Approve
          </Button>
        ) : (
          <div data-testid="approved-actions" className="animate-fade-up space-y-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
              <CheckCircle2 className="size-4" /> Plan approved
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Button data-testid="download-ics-btn" className="h-11" onClick={downloadIcs}>
                <CalendarPlus className="size-4" /> Download calendar (.ics)
              </Button>
              <a data-testid="share-whatsapp-btn" href={whatsappHref} target="_blank" rel="noopener noreferrer"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 text-sm font-semibold text-[#0b3b1f] transition-colors hover:bg-[#1fbd5a]">
                <Share2 className="size-4" /> Share on WhatsApp
              </a>
              <SendToGithub noticeTitle={title} tasks={tasks} />
            </div>
            {tasks.some((t) => !t.date) && (
              <p className="text-xs text-muted-foreground">Tasks without a date are not added to the calendar.</p>
            )}
          </div>
        )}
      </div>
    </Section>
  );
}

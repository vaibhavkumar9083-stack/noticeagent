import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface Props {
  title: string;
  icon: ReactNode;
  testId: string;
  className?: string;
  action?: ReactNode;
  children: ReactNode;
}

export default function Section({ title, icon, testId, className, action, children }: Props) {
  return (
    <section
      data-testid={testId}
      className={cn("animate-fade-up rounded-2xl border border-border bg-card p-4 shadow-[0_1px_2px_rgb(16_24_40/0.04)] sm:p-6", className)}
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-heading text-lg font-bold tracking-tight sm:text-xl">
          <span className="grid size-8 place-items-center rounded-lg bg-secondary text-foreground">{icon}</span>
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function NotMentioned({ testId }: { testId?: string }) {
  return (
    <span data-testid={testId} className="inline-flex items-center gap-1 rounded-md border border-dashed border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono text-xs text-slate-600">
      ⊘ Not mentioned
    </span>
  );
}

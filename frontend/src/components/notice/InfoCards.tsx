import { AlertTriangle, HelpCircle, ListChecks } from "lucide-react";
import { formatDate } from "@/lib/notice";
import type { Clash } from "@/lib/types";
import Section from "./Section";

export function ClashesCard({ clashes }: { clashes: Clash[] }) {
  return (
    <Section title="Clashes" icon={<AlertTriangle className="size-4" />} testId="clashes-container"
      className={clashes.length ? "border-amber-300 bg-amber-50" : undefined}>
      {clashes.length === 0 ? (
        <p data-testid="clashes-empty" className="text-sm text-muted-foreground">No two items share the same date or time.</p>
      ) : (
        <ul className="space-y-3">
          {clashes.map((c, i) => (
            <li key={i} data-testid="clash-item" className="rounded-xl border border-amber-200 bg-white/70 p-3 text-amber-950">
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-amber-800">
                {c.note} · {formatDate(c.date)}{c.time ? ` · ${c.time}` : ""}
              </p>
              <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm">
                {c.items.map((it, j) => <li key={j}>{it}</li>)}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

export function UnclearCard({ points }: { points: string[] }) {
  return (
    <Section title="Unclear points" icon={<HelpCircle className="size-4" />} testId="unclear-points-container"
      className={points.length ? "border-violet-200 bg-violet-50/70" : undefined}>
      {points.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing unclear was found.</p>
      ) : (
        <ul className="space-y-2">
          {points.map((p, i) => (
            <li key={i} data-testid="unclear-point-item" className="flex gap-2 text-sm leading-relaxed text-violet-950">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-violet-500" />{p}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

export function RulesCard({ rules }: { rules: string[] }) {
  return (
    <Section title="Rules" icon={<ListChecks className="size-4" />} testId="rules-list-container">
      {rules.length === 0 ? (
        <p className="text-sm text-muted-foreground">No rules — Not mentioned in the notice.</p>
      ) : (
        <ol className="space-y-2">
          {rules.map((r, i) => (
            <li key={i} data-testid="rule-item" className="flex gap-3 text-sm leading-relaxed">
              <span className="font-mono text-xs font-semibold text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>{r}
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}

export function TranslationCard({ translation, original }: { translation: string; original: string }) {
  return (
    <Section title="Full translation" icon={<span className="font-heading text-sm font-bold">अ</span>} testId="full-translation-accordion">
      <p data-testid="full-translation-text" className="whitespace-pre-line text-[15px] leading-relaxed">{translation}</p>
      <details className="group mt-4 rounded-xl border border-border bg-secondary/50 p-3">
        <summary data-testid="original-text-toggle" className="cursor-pointer text-sm font-semibold text-muted-foreground">
          Show original text
        </summary>
        <p data-testid="original-text" className="mt-3 whitespace-pre-line text-sm leading-relaxed">{original}</p>
      </details>
    </Section>
  );
}

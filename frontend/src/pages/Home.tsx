import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Loader2, ScrollText } from "lucide-react";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { apiGet, apiPostForm, apiPut } from "@/lib/api";
import { errorMessage, sortTasks } from "@/lib/notice";
import type { Analysis, ChatMessage, NoticeDetail, PlanState } from "@/lib/types";
import NoticeInput from "@/components/notice/NoticeInput";
import SummaryCard from "@/components/notice/SummaryCard";
import DeadlinesCard from "@/components/notice/DeadlinesCard";
import { ClashesCard, RulesCard, TranslationCard, UnclearCard } from "@/components/notice/InfoCards";
import TaskPlan from "@/components/notice/TaskPlan";
import AskNotice from "@/components/notice/AskNotice";
import NoticeHistory from "@/components/notice/NoticeHistory";

interface Current {
  analysis: Analysis;
  plan: PlanState;
  messages: ChatMessage[];
}

export default function Home() {
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState<Current | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scrollToResults = () => setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);

  const analyse = useMutation({
    mutationFn: ({ text, files }: { text: string; files: File[] }) => {
      const form = new FormData();
      form.append("text", text);
      files.forEach((f) => form.append("files", f));
      return apiPostForm<Analysis>("/analyse", form);
    },
    onMutate: () => setError(null),
    onSuccess: (res) => {
      setCurrent({ analysis: res, plan: { tasks: sortTasks(res.tasks), done_ids: [], approved: false }, messages: [] });
      qc.invalidateQueries({ queryKey: ["notices"] });
      scrollToResults();
    },
    onError: (err) => setError(errorMessage(err)),
  });

  const openNotice = useMutation({
    mutationFn: (id: string) => apiGet<NoticeDetail>(`/notices/${id}`),
    onMutate: () => setError(null),
    onSuccess: (d) => {
      setCurrent({ analysis: d.analysis, plan: { ...d.plan, tasks: sortTasks(d.plan.tasks) }, messages: d.messages });
      scrollToResults();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const savePlan = useMutation({
    mutationFn: ({ id, plan }: { id: string; plan: PlanState }) => apiPut<PlanState>(`/notices/${id}/plan`, plan),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notices"] }),
    onError: () => toast.error("Could not save your task plan. Your latest changes may be lost on reload."),
  });

  const updatePlan = (plan: PlanState) => {
    if (!current) return;
    const next = { ...plan, tasks: sortTasks(plan.tasks) };
    const id = current.analysis.notice_id;
    setCurrent({ ...current, plan: next });
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => savePlan.mutate({ id, plan: next }), 600);
  };

  const busy = analyse.isPending || openNotice.isPending;
  const result = current?.analysis;

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-border bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center gap-3 px-4 py-3 sm:px-6">
          <span className="grid size-9 place-items-center rounded-xl bg-slate-900 text-white"><ScrollText className="size-4.5" /></span>
          <div>
            <p data-testid="app-name" className="font-heading text-lg font-bold leading-none tracking-tight">NoticeAgent</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Hindi · English · Mixed notices, decoded</p>
          </div>
          <NoticeHistory
            currentId={result?.notice_id ?? null}
            opening={openNotice.isPending}
            onOpen={(id) => openNotice.mutate(id)}
            onDeleted={(id) => { if (current?.analysis.notice_id === id) setCurrent(null); }}
          />
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 md:py-10">
        <div className="mb-6 max-w-2xl">
          <h1 className="font-heading text-[28px] font-bold leading-tight tracking-tight sm:text-4xl">
            Understand any notice.<br /><span className="text-sky-700">Never miss a date.</span>
          </h1>
          <p className="mt-2 text-[15px] text-muted-foreground">
            Paste it, upload it or snap a photo. You get an English translation, deadlines, rules, clashes and a task plan — nothing invented.
          </p>
        </div>

        <NoticeInput loading={analyse.isPending} onAnalyse={(text, files) => analyse.mutate({ text, files })} onInvalid={setError} />

        {error && (
          <div role="alert" data-testid="analysis-error" className="animate-fade-up mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800">
            <AlertCircle className="mt-0.5 size-4 shrink-0" /> {error}
          </div>
        )}

        {busy && (
          <div data-testid="analysis-loading-indicator" className="mt-6 space-y-3">
            <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              {analyse.isPending ? "Reading, translating and checking dates… this can take up to a minute." : "Opening saved notice…"}
            </p>
            {[0, 1, 2].map((i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-secondary" />)}
          </div>
        )}

        {current && result && !busy && (
          <div ref={resultsRef} key={result.notice_id} data-testid="analysis-results" className="mt-8 scroll-mt-20 space-y-4">
            <SummaryCard title={result.title} summary={result.summary} language={result.detected_language} />
            <div className="grid gap-4 md:grid-cols-5">
              <div className="md:col-span-3"><DeadlinesCard deadlines={result.deadlines} /></div>
              <div className="space-y-4 md:col-span-2">
                <ClashesCard clashes={result.clashes} />
                <UnclearCard points={result.unclear_points} />
              </div>
            </div>
            <TaskPlan title={result.title} summary={result.summary} plan={current.plan} onChange={updatePlan} />
            <RulesCard rules={result.rules} />
            <AskNotice noticeId={result.notice_id} initialMessages={current.messages} />
            <TranslationCard translation={result.translation} original={result.original_text} />
          </div>
        )}
      </main>
      <Toaster richColors />
    </div>
  );
}

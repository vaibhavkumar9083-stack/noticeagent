import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, History, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { apiDelete, apiGet } from "@/lib/api";
import { errorMessage, formatDate } from "@/lib/notice";
import type { NoticeSummary } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Props {
  currentId: string | null;
  opening: boolean;
  onOpen: (id: string) => void;
  onDeleted: (id: string) => void;
}

export default function NoticeHistory({ currentId, opening, onOpen, onDeleted }: Props) {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["notices"], queryFn: () => apiGet<NoticeSummary[]>("/notices") });

  const remove = useMutation({
    mutationFn: (id: string) => apiDelete<void>(`/notices/${id}`),
    onSuccess: (_, id) => {
      qc.invalidateQueries({ queryKey: ["notices"] });
      onDeleted(id);
      toast.success("Notice removed from history");
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const items = list.isError ? [] : list.data ?? [];

  return (
    <>
      <Button variant="outline" size="sm" data-testid="open-history-btn" onClick={() => setOpen(true)} className="ml-auto">
        <History className="size-4" /> History
        {items.length > 0 && <span className="rounded-full bg-secondary px-1.5 font-mono text-[11px]">{items.length}</span>}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" data-testid="history-sheet" className="w-full gap-0 sm:max-w-md">
          <SheetHeader className="border-b border-border">
            <SheetTitle className="font-heading text-lg">Past notices</SheetTitle>
            <SheetDescription>Reopen any analysis and pick up its task plan where you left off.</SheetDescription>
          </SheetHeader>
          <div className="flex-1 space-y-2 overflow-y-auto p-4">
            {list.isPending && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading…</p>}
            {list.isError && <p data-testid="history-error" className="text-sm text-red-700">Could not load history. Please try again.</p>}
            {!list.isPending && !list.isError && items.length === 0 && (
              <p data-testid="history-empty" className="text-sm text-muted-foreground">No saved notices yet. Analysed notices appear here automatically.</p>
            )}
            {items.map((n) => {
              const pct = n.task_count ? Math.round((n.done_count / n.task_count) * 100) : 0;
              return (
                <div key={n.notice_id} data-testid="history-item"
                  className={cn("group rounded-xl border p-3 transition-colors", n.notice_id === currentId ? "border-sky-300 bg-sky-50" : "border-border hover:bg-secondary/60")}>
                  <button type="button" className="block w-full text-left" data-testid="history-open-btn" disabled={opening}
                    onClick={() => { onOpen(n.notice_id); setOpen(false); }}>
                    <p className="line-clamp-2 font-semibold leading-snug">{n.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Saved {new Date(n.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                      {n.approved && <span className="ml-2 font-semibold text-emerald-700">· Approved</span>}
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
                        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
                      </div>
                      <span data-testid="history-progress" className="font-mono text-[11px] text-muted-foreground">{n.done_count}/{n.task_count}</span>
                    </div>
                    {n.next_date && (
                      <p className="mt-1.5 flex items-center gap-1 text-xs text-sky-800"><CalendarClock className="size-3" /> Next: {formatDate(n.next_date)}</p>
                    )}
                  </button>
                  <div className="mt-2 flex justify-end">
                    <Button variant="ghost" size="xs" data-testid="history-delete-btn" disabled={remove.isPending}
                      onClick={() => remove.mutate(n.notice_id)} className="text-muted-foreground hover:text-red-700">
                      <Trash2 className="size-3.5" /> Remove
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

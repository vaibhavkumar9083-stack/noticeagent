import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, ExternalLink, Github, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiGet, apiPost } from "@/lib/api";
import { errorMessage } from "@/lib/notice";
import type { GithubIssuesRequest, GithubIssuesResponse, GithubStatus, Task } from "@/lib/types";

export default function SendToGithub({ noticeTitle, tasks }: { noticeTitle: string; tasks: Task[] }) {
  const [open, setOpen] = useState(false);
  const [passcode, setPasscode] = useState("");
  const status = useQuery({ queryKey: ["github-status"], queryFn: () => apiGet<GithubStatus>("/github/status") });

  const send = useMutation({
    mutationFn: (body: GithubIssuesRequest) => apiPost<GithubIssuesResponse>("/github/issues", body),
  });

  if (status.isError || !status.data?.configured) return null;
  const result = send.data;

  return (
    <>
      <Button
        variant="outline"
        data-testid="send-to-github-btn"
        className="h-11 w-full sm:col-span-2"
        onClick={() => setOpen(true)}
        disabled={!!result}
      >
        {result ? <CheckCircle2 className="size-4 text-emerald-600" /> : <Github className="size-4" />}
        {result ? `${result.created.length} issues created on GitHub` : "Send tasks to GitHub issues"}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent data-testid="github-dialog">
          <DialogHeader>
            <DialogTitle>Send tasks to GitHub</DialogTitle>
            <DialogDescription>
              Each task becomes an issue in <span className="font-mono">{status.data.repo}</span> with its date and notes. Tasks due within a day get an "urgent" label, within 7 days "this week".
            </DialogDescription>
          </DialogHeader>

          {result ? (
            <div data-testid="github-result" className="space-y-2">
              {result.created.map((i) => (
                <a key={i.number} href={i.url} target="_blank" rel="noopener noreferrer" data-testid="github-issue-link"
                  className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm transition-colors hover:bg-secondary">
                  <span className="truncate">#{i.number} {i.title}</span>
                  {i.label && (
                    <span data-testid="github-issue-label"
                      className={i.label === "urgent" ? "shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800" : "shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900"}>
                      {i.label}
                    </span>
                  )}
                  <ExternalLink className="size-3.5 shrink-0" />
                </a>
              ))}
              {result.failed.length > 0 && (
                <p data-testid="github-failed" className="text-sm text-red-700">Not sent: {result.failed.join(", ")}</p>
              )}
            </div>
          ) : (
            <form
              id="github-form"
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!passcode.trim()) return;
                send.mutate({
                  passcode,
                  notice_title: noticeTitle,
                  tasks: tasks.map(({ title, date, time, notes }) => ({ title, date, time, notes })),
                });
              }}
            >
              <Label htmlFor="gh-passcode">Owner passcode</Label>
              <Input id="gh-passcode" type="password" data-testid="github-passcode-input" value={passcode}
                onChange={(e) => setPasscode(e.target.value)} placeholder="Enter your passcode" autoComplete="off" />
              <p className="text-xs text-muted-foreground">{tasks.length} task{tasks.length === 1 ? "" : "s"} will be sent.</p>
              {send.isError && <p data-testid="github-error" className="text-sm font-medium text-red-700">{errorMessage(send.error)}</p>}
            </form>
          )}

          <DialogFooter>
            {result ? (
              <Button data-testid="github-done-btn" onClick={() => setOpen(false)}>Done</Button>
            ) : (
              <Button type="submit" form="github-form" data-testid="github-submit-btn" disabled={send.isPending || !passcode.trim() || tasks.length === 0}>
                {send.isPending ? <><Loader2 className="size-4 animate-spin" /> Sending…</> : "Create issues"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

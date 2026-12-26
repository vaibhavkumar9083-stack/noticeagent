import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2, MessageSquareText, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiPost } from "@/lib/api";
import { errorMessage } from "@/lib/notice";
import type { AskRequest, AskResponse, ChatMessage } from "@/lib/types";
import { cn } from "@/lib/utils";
import Section from "./Section";

const SUGGESTIONS = ["Where is the venue?", "What is the last date?", "Is there any fee or penalty?"];

export default function AskNotice({ noticeId, initialMessages = [] }: { noticeId: string; initialMessages?: ChatMessage[] }) {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [error, setError] = useState<string | null>(null);

  const ask = useMutation({
    mutationFn: (body: AskRequest) => apiPost<AskResponse>("/ask", body),
    onMutate: (body) => {
      setError(null);
      setMessages((m) => [...m, { role: "user", content: body.question }]);
      setQuestion("");
    },
    onSuccess: (res) => setMessages(res.messages),
    onError: (err, body) => {
      setMessages((m) => m.slice(0, -1));
      setQuestion(body.question);
      setError(errorMessage(err));
    },
  });

  const send = (q: string) => {
    if (!q.trim() || ask.isPending) return;
    ask.mutate({ notice_id: noticeId, question: q.trim() });
  };

  return (
    <Section title="Ask the Notice" icon={<MessageSquareText className="size-4" />} testId="ask-notice-card">
      <p className="mb-3 text-sm text-muted-foreground">Answers come only from this notice. If it isn't there, you'll see "Not mentioned".</p>
      <div data-testid="ask-notice-chat-messages" className="mb-3 max-h-80 space-y-2 overflow-y-auto">
        {messages.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" data-testid="ask-suggestion-chip" onClick={() => send(s)}
                className="rounded-full border border-border bg-secondary px-3 py-1.5 text-xs font-medium transition-colors hover:bg-accent hover:text-accent-foreground">
                {s}
              </button>
            ))}
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} data-testid={m.role === "user" ? "chat-user-message" : "chat-assistant-message"}
            className={cn("animate-fade-up max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed",
              m.role === "user" ? "ml-auto rounded-br-sm bg-slate-900 text-white" : "rounded-bl-sm bg-secondary")}>
            {m.content}
          </div>
        ))}
        {ask.isPending && (
          <div data-testid="ask-loading" className="flex w-fit items-center gap-2 rounded-2xl bg-secondary px-3.5 py-2 text-sm text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" /> Reading the notice…
          </div>
        )}
      </div>
      {error && <p data-testid="ask-error" className="mb-2 text-sm font-medium text-red-700">{error}</p>}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send(question); }}>
        <Input data-testid="ask-notice-input" value={question} onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about this notice…" className="h-11" disabled={ask.isPending} />
        <Button type="submit" size="icon-lg" className="size-11 shrink-0" data-testid="ask-notice-submit-btn"
          disabled={ask.isPending || !question.trim()} aria-label="Send question">
          <Send className="size-4" />
        </Button>
      </form>
    </Section>
  );
}

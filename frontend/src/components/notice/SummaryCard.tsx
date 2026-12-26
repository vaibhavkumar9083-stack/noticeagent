import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { FileText, Loader2, Pause, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { apiPost } from "@/lib/api";
import { errorMessage } from "@/lib/notice";
import type { TtsRequest, TtsResponse } from "@/lib/types";
import Section from "./Section";

export default function SummaryCard({ title, summary, language }: { title: string; summary: string; language: string }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => () => audioRef.current?.pause(), []);

  const tts = useMutation({
    mutationFn: (body: TtsRequest) => apiPost<TtsResponse>("/tts", body),
    onSuccess: (res) => {
      const audio = new Audio(`data:${res.content_type};base64,${res.audio_base64}`);
      audio.onended = () => setPlaying(false);
      audioRef.current = audio;
      audio.play().then(() => setPlaying(true)).catch(() => toast.error("Tap Listen again to play the audio."));
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const onListen = () => {
    const audio = audioRef.current;
    if (audio) {
      if (playing) {
        audio.pause();
        setPlaying(false);
      } else {
        audio.play().then(() => setPlaying(true)).catch(() => undefined);
      }
      return;
    }
    tts.mutate({ text: summary });
  };

  return (
    <Section
      title="Summary"
      icon={<FileText className="size-4" />}
      testId="summary-card"
      className="border-slate-900 bg-slate-900 text-slate-50 [&_h2>span]:bg-white/10 [&_h2>span]:text-white"
      action={
        <Button
          size="sm"
          data-testid="summary-listen-audio-btn"
          onClick={onListen}
          disabled={tts.isPending}
          className="bg-sky-500 text-white transition-colors hover:bg-sky-400"
        >
          {tts.isPending ? <Loader2 className="size-4 animate-spin" /> : playing ? <Pause className="size-4" /> : <Volume2 className="size-4" />}
          {tts.isPending ? "Preparing…" : playing ? "Pause" : "Listen"}
        </Button>
      }
    >
      <p data-testid="notice-title" className="font-heading text-xl font-bold leading-snug sm:text-2xl">{title}</p>
      <p data-testid="summary-text-container" className="mt-3 text-[15px] leading-relaxed text-slate-200">{summary}</p>
      <p data-testid="detected-language" className="mt-4 font-mono text-xs uppercase tracking-wider text-slate-400">
        Original language: {language}
      </p>
    </Section>
  );
}

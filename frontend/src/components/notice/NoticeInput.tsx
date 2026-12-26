import { useEffect, useRef, useState } from "react";
import { Camera, FileText, ImageUp, Loader2, Sparkles, Type, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { buildHindiSample } from "@/lib/notice";
import { cn } from "@/lib/utils";

const ACCEPT = "image/jpeg,image/png,application/pdf,text/plain,.jpg,.jpeg,.png,.pdf,.txt";
const ALLOWED = ["image/jpeg", "image/png", "application/pdf", "text/plain"];
const MAX_BYTES = 15 * 1024 * 1024;
const MAX_TOTAL = 30 * 1024 * 1024;
export const MAX_FILES = 10;

interface Picked {
  id: string;
  file: File;
  url: string | null; // object URL for image previews
}

interface Props {
  loading: boolean;
  onAnalyse: (text: string, files: File[]) => void;
  onInvalid: (message: string) => void;
}

export default function NoticeInput({ loading, onAnalyse, onInvalid }: Props) {
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<Picked[]>([]);
  const uploadRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const pickedRef = useRef<Picked[]>([]);
  pickedRef.current = picked;

  // Revoke preview URLs on unmount.
  useEffect(() => () => pickedRef.current.forEach((p) => p.url && URL.revokeObjectURL(p.url)), []);

  const addFiles = (list: FileList | null) => {
    const incoming = Array.from(list ?? []);
    if (uploadRef.current) uploadRef.current.value = "";
    if (cameraRef.current) cameraRef.current.value = "";
    if (!incoming.length) return;
    if (picked.length + incoming.length > MAX_FILES) return onInvalid(`You can add up to ${MAX_FILES} files at once.`);
    for (const f of incoming) {
      const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
      if (!(ALLOWED.includes(f.type) || ["jpg", "jpeg", "png", "pdf", "txt"].includes(ext)))
        return onInvalid(`"${f.name}" is not supported. Please choose JPG, PNG, PDF or .txt files.`);
      if (f.size > MAX_BYTES) return onInvalid(`"${f.name}" is too large (max 15 MB per file).`);
    }
    const total = [...picked.map((p) => p.file), ...incoming].reduce((n, f) => n + f.size, 0);
    if (total > MAX_TOTAL) return onInvalid("The files are too large together (max 30 MB in total).");
    setPicked((prev) => [
      ...prev,
      ...incoming.map((file) => ({
        id: crypto.randomUUID(),
        file,
        url: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
      })),
    ]);
  };

  const removeOne = (id: string) =>
    setPicked((prev) => {
      const gone = prev.find((p) => p.id === id);
      if (gone?.url) URL.revokeObjectURL(gone.url);
      return prev.filter((p) => p.id !== id);
    });

  const clearAll = () => {
    picked.forEach((p) => p.url && URL.revokeObjectURL(p.url));
    setPicked([]);
  };

  const submit = () => {
    if (!text.trim() && picked.length === 0) return onInvalid("Please paste the notice text or add a photo, PDF or text file first.");
    onAnalyse(text, picked.map((p) => p.file));
  };

  const sources = picked.length + (text.trim() ? 1 : 0);

  return (
    <section data-testid="notice-input-deck" className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="notice-text" className="flex items-center gap-2 font-heading text-base font-semibold">
          <Type className="size-4" /> Paste the notice
        </label>
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-testid="load-hindi-sample-btn"
          disabled={loading}
          onClick={() => {
            setText(buildHindiSample());
            clearAll();
          }}
          className="border-amber-300 bg-amber-50 text-amber-900 transition-colors hover:bg-amber-100"
        >
          <Sparkles className="size-3.5" /> Load Hindi sample
        </Button>
      </div>

      <Textarea
        id="notice-text"
        data-testid="notice-text-textarea"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Paste notice text here — Hindi, English or mixed…"
        className="min-h-36 resize-y text-[15px] leading-relaxed"
        disabled={loading}
      />

      <div className="my-4 flex items-center gap-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
        <span className="h-px flex-1 bg-border" /> and / or add files <span className="h-px flex-1 bg-border" />
      </div>

      <div className="grid grid-cols-2 gap-2 sm:flex">
        <input ref={uploadRef} type="file" multiple accept={ACCEPT} className="hidden" data-testid="notice-file-input"
          onChange={(e) => addFiles(e.target.files)} />
        <input ref={cameraRef} type="file" accept="image/jpeg,image/png" capture="environment" className="hidden"
          data-testid="notice-camera-input" onChange={(e) => addFiles(e.target.files)} />
        <Button type="button" variant="secondary" disabled={loading || picked.length >= MAX_FILES} data-testid="upload-file-btn"
          onClick={() => uploadRef.current?.click()} className="h-11">
          <ImageUp className="size-4" /> {picked.length ? "Add more files" : "Upload files"}
        </Button>
        <Button type="button" variant="secondary" disabled={loading || picked.length >= MAX_FILES} data-testid="take-photo-btn"
          onClick={() => cameraRef.current?.click()} className="h-11">
          <Camera className="size-4" /> {picked.length ? "Take another photo" : "Take photo"}
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Add up to {MAX_FILES} files together: JPG, PNG, PDF (scanned is fine) or .txt · 15 MB each, 30 MB total
      </p>

      {picked.length > 0 && (
        <div data-testid="file-preview" className="animate-fade-up mt-4">
          <div className="mb-2 flex items-center justify-between">
            <p data-testid="file-count" className="text-sm font-semibold">{picked.length} file{picked.length === 1 ? "" : "s"} added</p>
            <Button type="button" variant="ghost" size="xs" data-testid="clear-files-btn" onClick={clearAll} disabled={loading}>
              Clear all
            </Button>
          </div>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {picked.map((p) => {
              const isPdf = p.file.type === "application/pdf" || p.file.name.toLowerCase().endsWith(".pdf");
              return (
                <li key={p.id} data-testid="file-preview-item" className="relative overflow-hidden rounded-xl border border-border bg-secondary/60">
                  {p.url ? (
                    <img src={p.url} alt={p.file.name} data-testid="image-preview" className="h-32 w-full bg-white object-contain" />
                  ) : (
                    <div className="grid h-32 place-items-center bg-card">
                      <FileText className={cn("size-8", isPdf ? "text-red-600" : "text-sky-700")} />
                    </div>
                  )}
                  <div className="border-t border-border px-2 py-1.5">
                    <p data-testid="file-preview-name" className="truncate text-xs font-semibold">{p.file.name}</p>
                    <p className="text-[11px] text-muted-foreground">{(p.file.size / 1024).toFixed(0)} KB</p>
                  </div>
                  <Button type="button" variant="secondary" size="icon-xs" aria-label={`Remove ${p.file.name}`} data-testid="remove-file-btn"
                    onClick={() => removeOne(p.id)} disabled={loading} className="absolute top-1.5 right-1.5 shadow-sm">
                    <X className="size-3.5" />
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <Button
        type="button"
        data-testid="analyse-notice-btn"
        onClick={submit}
        disabled={loading}
        className="mt-5 h-12 w-full text-base font-semibold transition-transform active:scale-[0.99]"
      >
        {loading ? (
          <><Loader2 className="size-4 animate-spin" /> Analysing {sources > 1 ? `${sources} items` : "notice"}…</>
        ) : sources > 1 ? (
          `Analyse ${sources} items together`
        ) : (
          "Analyse notice"
        )}
      </Button>
    </section>
  );
}

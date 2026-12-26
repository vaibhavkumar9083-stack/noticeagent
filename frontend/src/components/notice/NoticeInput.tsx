import { useEffect, useRef, useState } from "react";
import { Camera, FileText, ImageUp, Loader2, Sparkles, Type, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { buildHindiSample } from "@/lib/notice";
import { cn } from "@/lib/utils";

const ACCEPT = "image/jpeg,image/png,application/pdf,text/plain,.jpg,.jpeg,.png,.pdf,.txt";
const ALLOWED = ["image/jpeg", "image/png", "application/pdf", "text/plain"];
const MAX_BYTES = 15 * 1024 * 1024;

interface Props {
  loading: boolean;
  onAnalyse: (text: string, file: File | null) => void;
  onInvalid: (message: string) => void;
}

export default function NoticeInput({ loading, onAnalyse, onInvalid }: Props) {
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!file || !file.type.startsWith("image/")) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const pickFile = (f: File | undefined) => {
    if (!f) return;
    const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
    const typeOk = ALLOWED.includes(f.type) || ["jpg", "jpeg", "png", "pdf", "txt"].includes(ext);
    if (!typeOk) return onInvalid("Unsupported file type. Please choose a JPG, PNG, PDF or .txt file.");
    if (f.size > MAX_BYTES) return onInvalid("The file is too large (max 15 MB).");
    setFile(f);
  };

  const clearFile = () => {
    setFile(null);
    if (uploadRef.current) uploadRef.current.value = "";
    if (cameraRef.current) cameraRef.current.value = "";
  };

  const submit = () => {
    if (!text.trim() && !file) return onInvalid("Please paste the notice text or add a photo, PDF or text file first.");
    onAnalyse(text, file);
  };

  const isPdf = file && (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"));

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
            clearFile();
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
        <span className="h-px flex-1 bg-border" /> or add a file <span className="h-px flex-1 bg-border" />
      </div>

      <div className="grid grid-cols-2 gap-2 sm:flex">
        <input ref={uploadRef} type="file" accept={ACCEPT} className="hidden" data-testid="notice-file-input"
          onChange={(e) => pickFile(e.target.files?.[0])} />
        <input ref={cameraRef} type="file" accept="image/jpeg,image/png" capture="environment" className="hidden"
          data-testid="notice-camera-input" onChange={(e) => pickFile(e.target.files?.[0])} />
        <Button type="button" variant="secondary" disabled={loading} data-testid="upload-file-btn"
          onClick={() => uploadRef.current?.click()} className="h-11">
          <ImageUp className="size-4" /> Upload file
        </Button>
        <Button type="button" variant="secondary" disabled={loading} data-testid="take-photo-btn"
          onClick={() => cameraRef.current?.click()} className="h-11">
          <Camera className="size-4" /> Take photo
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">JPG, PNG, PDF (scanned is fine) or .txt · up to 15 MB</p>

      {file && (
        <div data-testid="file-preview" className="animate-fade-up mt-4 flex items-start gap-3 rounded-xl border border-border bg-secondary/60 p-3">
          {previewUrl ? (
            <img src={previewUrl} alt="Notice preview" data-testid="image-preview"
              className="max-h-64 w-auto max-w-[70%] rounded-lg border border-border object-contain" />
          ) : (
            <div className="grid size-14 place-items-center rounded-lg bg-card">
              <FileText className={cn("size-6", isPdf ? "text-red-600" : "text-sky-700")} />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p data-testid="file-preview-name" className="truncate text-sm font-semibold">{file.name}</p>
            <p className="text-xs text-muted-foreground">{(file.size / 1024).toFixed(0)} KB</p>
          </div>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove file" data-testid="remove-file-btn"
            onClick={clearFile} disabled={loading}>
            <X className="size-4" />
          </Button>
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
          <><Loader2 className="size-4 animate-spin" /> Analysing notice…</>
        ) : (
          "Analyse notice"
        )}
      </Button>
    </section>
  );
}

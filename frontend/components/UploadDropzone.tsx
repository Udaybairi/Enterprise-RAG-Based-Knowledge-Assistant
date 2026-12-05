"use client";

import clsx from "clsx";
import { AlertCircle, CheckCircle2, UploadCloud, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { api, formatBytes } from "@/services/api";
import type { Collection } from "@/types";
import { EASE_OUT } from "./motion";
import { FileTypeIcon, Spinner } from "./ui";

const ACCEPT = ".pdf,.docx,.txt,.csv,.xlsx,.pptx,.md,.markdown";

type QueueItem = { name: string; size: number; state: "queued" | "uploading" | "done" | "error"; note?: string };

export function UploadDropzone({
  collections, defaultCollectionId, onUploaded,
}: { collections: Collection[]; defaultCollectionId?: string; onUploaded: (msg: string, error?: boolean) => void }) {
  const writable = collections.filter((c) => c.can_write);
  const [collectionId, setCollectionId] = useState(defaultCollectionId || writable[0]?.id || "");
  const [strategy, setStrategy] = useState("");
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [maxMb, setMaxMb] = useState(50);
  const input = useRef<HTMLInputElement>(null);

  // the server decides the limit (e.g. 4 MB on Vercel, where request bodies are capped at 4.5 MB)
  useEffect(() => {
    api.settings().then((s) => setMaxMb(s.upload.max_size_mb)).catch(() => undefined);
  }, []);

  const setItem = (i: number, patch: Partial<QueueItem>) => setQueue((q) => q.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const upload = async (list: FileList | File[]) => {
    const files = Array.from(list);
    if (!files.length) return;
    const allowed = ACCEPT.split(",");
    const isInvalid = (f: File) => !allowed.includes(`.${f.name.split(".").pop()?.toLowerCase()}`) || f.size > maxMb * 1024 * 1024;
    const invalid = files.filter(isInvalid);
    const ok = files.filter((f) => !invalid.includes(f));
    setQueue([
      ...ok.map((f) => ({ name: f.name, size: f.size, state: "queued" as const })),
      ...invalid.map((f) => ({ name: f.name, size: f.size, state: "error" as const, note: `Unsupported type or larger than ${maxMb} MB` })),
    ]);
    if (!ok.length) {
      onUploaded(`Unsupported file type or larger than ${maxMb} MB: ${invalid.map((f) => f.name).join(", ")}`, true);
      return;
    }
    setBusy(true);
    // One request per file: keeps each request under platform body-size limits and, on serverless
    // deployments where documents are processed during the upload request, within the time limit.
    let accepted = 0;
    const rejected = invalid.map((f) => `${f.name} (unsupported or larger than ${maxMb} MB)`);
    try {
      for (const [i, f] of ok.entries()) {
        setItem(i, { state: "uploading" });
        try {
          const res = await api.upload([f], collectionId || undefined, strategy || undefined);
          accepted += res.documents.length;
          rejected.push(...res.rejected.map((r) => `${r.filename}: ${r.reason}`));
          setItem(i, res.documents.length ? { state: "done", note: "Queued for indexing" } : { state: "error", note: res.rejected[0]?.reason ?? "Rejected" });
        } catch (e) {
          rejected.push(`${f.name}: ${(e as Error).message}`);
          setItem(i, { state: "error", note: (e as Error).message });
        }
        onUploaded(`${accepted} of ${ok.length} uploaded…`);
      }
      const msg = `${accepted} document(s) uploaded for processing.` +
        (rejected.length ? ` Rejected: ${rejected.join("; ")}` : "");
      onUploaded(msg, accepted === 0);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    void upload(e.dataTransfer.files);
  };

  const done = queue.filter((q) => q.state === "done" || q.state === "error").length;

  return (
    <div className="card overflow-hidden">
      <div className="grid gap-0 md:grid-cols-[1fr_280px]">
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={onDrop}
          onClick={() => input.current?.click()}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
          role="button"
          tabIndex={0}
          aria-label="Upload documents"
          className={clsx(
            "relative m-3 flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[var(--radius-control)] border border-dashed px-6 py-9 text-center transition-[border-color,background-color] duration-200 focus-visible:outline-2 focus-visible:outline-brand-500",
            drag ? "border-brand-500 bg-brand-500/[0.06]" : "border-line-strong hover:border-faint hover:bg-surface-2/50",
          )}>
          <div aria-hidden className={clsx("pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgb(106_102_242/0.16),transparent_65%)] transition-opacity duration-300", drag ? "opacity-100" : "opacity-0")} />
          <motion.div className="relative flex h-10 w-10 items-center justify-center rounded-lg border border-line-strong bg-surface-2 text-fg-2 shadow-[var(--shadow-xs)]"
            animate={drag ? { y: -4, scale: 1.06 } : { y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 400, damping: 24 }}>
            {busy ? <Spinner className="h-5 w-5" /> : <UploadCloud className="h-5 w-5" />}
          </motion.div>
          <p className="relative mt-3 text-[13px] font-medium text-fg">
            {busy ? `Uploading… ${done} of ${queue.length} complete` : drag ? "Release to upload" : <>Drop files here or <span className="text-brand-500 dark:text-brand-300">browse</span></>}
          </p>
          <p className="relative mt-1 text-xs text-muted">PDF, DOCX, PPTX, XLSX, CSV, TXT, Markdown · up to {maxMb} MB each</p>
          <input ref={input} type="file" multiple accept={ACCEPT} className="hidden"
            onChange={(e) => e.target.files && upload(e.target.files)} />
        </div>
        <div className="space-y-3 border-t border-line p-4 md:border-t-0 md:border-l">
          <div>
            <label className="label" htmlFor="up-col">Collection</label>
            <select id="up-col" className="input" value={collectionId} onChange={(e) => setCollectionId(e.target.value)}>
              {writable.length === 0 && <option value="">My Documents (default)</option>}
              {writable.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="up-strat">Chunking strategy</label>
            <select id="up-strat" className="input" value={strategy} onChange={(e) => setStrategy(e.target.value)}>
              <option value="">Default (server setting)</option>
              <option value="structure">Structure-aware</option>
              <option value="semantic">Semantic</option>
              <option value="recursive">Recursive character</option>
              <option value="token">Token-based</option>
            </select>
          </div>
          <p className="text-[11px] leading-relaxed text-faint">
            Extracted text is sent to Google Gemini to index and answer questions. Don&apos;t upload confidential or
            personal data unless your deployment uses a paid Gemini key.{" "}
            <a className="text-muted underline underline-offset-2 hover:text-fg" href="https://github.com/Udaybairi/Enterprise-RAG-Based-Knowledge-Assistant/blob/HEAD/docs/DATA_GOVERNANCE.md"
              target="_blank" rel="noopener noreferrer">Data governance</a>
          </p>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {queue.length > 0 && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: EASE_OUT }} className="overflow-hidden border-t border-line">
            <div className="flex items-center justify-between px-4 pt-3 text-xs">
              <span className="font-medium text-fg">Upload queue <span className="font-mono text-muted">{done}/{queue.length}</span></span>
              {!busy && <button className="btn-icon h-6 w-6" onClick={() => setQueue([])} aria-label="Clear upload queue"><X className="h-3.5 w-3.5" /></button>}
            </div>
            <ul className="divide-y divide-line px-4 pb-2">
              {queue.map((q) => (
                <li key={q.name} className="flex items-center gap-3 py-2">
                  <FileTypeIcon type={q.name.split(".").pop()?.toLowerCase() ?? "txt"} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] text-fg">{q.name}</div>
                    {q.state === "uploading" ? (
                      <div className="relative mt-1.5 h-1 overflow-hidden rounded-full bg-surface-3">
                        <span className="absolute inset-y-0 w-1/3 rounded-full bg-brand-500 animate-scan" />
                      </div>
                    ) : (
                      <div className={clsx("truncate text-[11px]", q.state === "error" ? "text-rose-500" : "text-muted")}>
                        {formatBytes(q.size)}{q.note ? ` · ${q.note}` : q.state === "queued" ? " · Waiting" : ""}
                      </div>
                    )}
                  </div>
                  {q.state === "done" && <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-label="Uploaded" />}
                  {q.state === "error" && <AlertCircle className="h-4 w-4 text-rose-500" aria-label="Failed" />}
                  {q.state === "uploading" && <Spinner className="h-4 w-4 text-muted" />}
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

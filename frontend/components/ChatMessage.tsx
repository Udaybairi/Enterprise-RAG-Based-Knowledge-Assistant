"use client";

import clsx from "clsx";
import {
  AlertTriangle, Check, ChevronDown, Copy, CornerDownRight, ExternalLink, RefreshCw, ShieldCheck, ShieldOff, ThumbsDown, ThumbsUp,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ChatMessage as Msg, Citation } from "@/types";
import { CodeBlock } from "./CodeBlock";
import { Logo } from "./Logo";
import { EASE_OUT } from "./motion";
import { FileTypeIcon } from "./ui";

/** Turn [n] markers into links handled by the custom anchor renderer (skip real markdown links). */
function linkCitations(text: string): string {
  return text.replace(/\[(\d{1,3})\](?!\()/g, "[$1](#cite-$1)");
}

function pageLabel(c: Citation) {
  if (c.page_number == null) return null;
  return c.page_end && c.page_end !== c.page_number ? `pp. ${c.page_number}–${c.page_end}` : `p. ${c.page_number}`;
}

const fileType = (c: Citation) => c.file_type || c.document_name.split(".").pop()?.toLowerCase() || "txt";

/* ------------------------------------------------------------------------------ evidence */

export function CitationCard({ c, onOpen, active }: { c: Citation; onOpen: (c: Citation) => void; active?: boolean }) {
  const [open, setOpen] = useState(false);
  const page = pageLabel(c);
  const long = c.snippet.length > 220;
  return (
    <div id={`citation-${c.chunk_id}`}
      className={clsx("group rounded-[var(--radius-card)] border bg-surface transition-[border-color,box-shadow] duration-200",
        active ? "border-brand-500/60 shadow-[0_0_0_3px_rgb(106_102_242/0.15)]" : "border-line hover:border-line-strong")}>
      <button onClick={() => onOpen(c)} className="flex w-full items-start gap-3 p-3 pb-2 text-left" title="Open the source with this passage highlighted">
        <span className="mt-0.5 flex h-5 min-w-5 items-center justify-center rounded-md border border-brand-500/30 bg-brand-500/10 px-1 font-mono text-[11px] font-semibold text-brand-600 dark:text-brand-200">{c.index}</span>
        <FileTypeIcon type={fileType(c)} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-[13px] font-medium text-fg">
            <span className="truncate">{c.document_name}</span>
            <ExternalLink className="h-3 w-3 shrink-0 text-faint opacity-0 transition-opacity group-hover:opacity-100" />
          </span>
          <span className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-muted">
            {page && <span>{page}</span>}
            {page && c.section && <span className="text-faint">·</span>}
            {c.section && <span className="truncate">§ {c.section}</span>}
          </span>
        </span>
      </button>
      <div className="px-3 pb-3">
        <motion.div initial={false} animate={{ height: open || !long ? "auto" : 64 }} transition={{ duration: 0.3, ease: EASE_OUT }}
          className="relative overflow-hidden border-l-2 border-line-strong pl-3">
          <p className="text-xs leading-relaxed text-fg-2">“{c.snippet}”</p>
          {long && !open && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-surface to-transparent" />}
        </motion.div>
        <div className="mt-2.5 flex items-center justify-between gap-2">
          {c.vector_score != null ? (
            <span className="flex items-center gap-2 text-[11px] text-muted"
              title="Cosine similarity between the question and this passage's embedding. It indicates closeness in meaning, not a calibrated probability that the passage is correct.">
              Similarity
              <span className="relative h-1 w-14 overflow-hidden rounded-full bg-surface-3">
                <motion.span className="absolute inset-y-0 left-0 rounded-full bg-series-1"
                  initial={{ width: 0 }} animate={{ width: `${Math.min(100, Math.max(4, c.vector_score * 100))}%` }}
                  transition={{ duration: 0.8, ease: EASE_OUT, delay: 0.15 }} />
              </span>
              <span className="font-mono text-fg-2 tabular-nums">{c.vector_score.toFixed(2)}</span>
            </span>
          ) : <span />}
          {long && (
            <button onClick={() => setOpen((v) => !v)} aria-expanded={open}
              className="flex items-center gap-0.5 text-[11px] font-medium text-muted transition-colors hover:text-fg">
              {open ? "Show less" : "Full passage"}<ChevronDown className={clsx("h-3 w-3 transition-transform", open && "rotate-180")} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Retrieval metadata recorded with the answer: strategy, queries used and per-stage timings. */
function RetrievalDetails({ meta }: { meta: Msg["meta"] }) {
  const [open, setOpen] = useState(false);
  const r = meta?.retrieval as {
    strategy?: string; reranker?: string; top_k?: number; retrieved?: number; queries?: string[];
    timings?: { query_ms?: number; retrieval_ms?: number; generation_ms?: number };
  } | undefined;
  if (!r?.strategy) return null;
  const t = r.timings ?? {};
  const stages = [
    { label: "Query planning", ms: t.query_ms, color: "var(--faint)" },
    { label: "Retrieval", ms: t.retrieval_ms, color: "var(--series-1)" },
    { label: "Generation", ms: t.generation_ms, color: "var(--series-3)" },
  ].filter((s) => s.ms != null) as { label: string; ms: number; color: string }[];
  const total = stages.reduce((a, s) => a + s.ms, 0);
  return (
    <div>
      <button onClick={() => setOpen((v) => !v)} aria-expanded={open}
        className="flex items-center gap-1 text-[11px] font-medium text-muted transition-colors hover:text-fg">
        <ChevronDown className={clsx("h-3 w-3 transition-transform", open ? "rotate-0" : "-rotate-90")} />
        Retrieval: {r.strategy}{r.reranker && r.reranker !== "none" ? ` + ${r.reranker} rerank` : ""} · {r.retrieved ?? 0} passages
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: EASE_OUT }} className="overflow-hidden">
            <div className="mt-2 space-y-3 rounded-[var(--radius-control)] border border-line bg-surface-2/50 p-3 text-xs">
              {total > 0 && (
                <div>
                  <div className="mb-1.5 flex justify-between text-muted"><span>Pipeline timing</span><span className="font-mono text-fg tabular-nums">{Math.round(total)} ms</span></div>
                  <div className="flex h-1.5 gap-[2px] overflow-hidden rounded-full">
                    {stages.map((s) => <span key={s.label} style={{ width: `${(100 * s.ms) / total}%`, background: s.color }} title={`${s.label}: ${Math.round(s.ms)} ms`} />)}
                  </div>
                  <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted">
                    {stages.map((s) => (
                      <li key={s.label} className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-[2px]" style={{ background: s.color }} />
                        {s.label} <span className="font-mono text-fg-2">{Math.round(s.ms)} ms</span></li>
                    ))}
                  </ul>
                </div>
              )}
              {!!r.queries?.length && (
                <div>
                  <div className="mb-1 text-muted">Search queries</div>
                  <ul className="space-y-1">
                    {r.queries.map((q) => <li key={q} className="flex gap-1.5 text-fg-2"><CornerDownRight className="mt-0.5 h-3 w-3 shrink-0 text-faint" />{q}</li>)}
                  </ul>
                </div>
              )}
              <div className="font-mono text-[11px] text-muted">top_k={r.top_k ?? "—"} · strategy={r.strategy} · reranker={r.reranker ?? "none"}</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ------------------------------------------------------------------------------ thinking */

const STAGES = [
  { key: "query", label: "Understanding the question" },
  { key: "retrieval", label: "Searching the knowledge base" },
  { key: "generation", label: "Reading sources and writing" },
];

/** Live pipeline driven by the server's SSE status events. */
function ThinkingSteps({ stages, status }: { stages: string[]; status?: string }) {
  const current = stages.length ? STAGES.findIndex((s) => s.key === stages.at(-1)) : 0;
  return (
    <ol className="space-y-2" aria-live="polite">
      {STAGES.map((s, i) => {
        const state = i < current ? "done" : i === current ? "active" : "todo";
        return (
          <motion.li key={s.key} className="flex items-center gap-2.5 text-[13px]"
            initial={{ opacity: 0, x: -4 }} animate={{ opacity: state === "todo" ? 0.4 : 1, x: 0 }} transition={{ delay: i * 0.05 }}>
            <span className={clsx("flex h-4 w-4 items-center justify-center rounded-full border",
              state === "done" ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-500" : state === "active" ? "border-brand-400" : "border-line-strong")}>
              {state === "done" ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : state === "active" ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand-400" /> : null}
            </span>
            {state === "active" ? (
              <span className="bg-[linear-gradient(90deg,var(--muted)_0%,var(--fg)_50%,var(--muted)_100%)] bg-[length:200%_100%] bg-clip-text text-transparent animate-shimmer">
                {i === current && status ? status : s.label}
              </span>
            ) : <span className={state === "done" ? "text-muted" : "text-faint"}>{s.label}</span>}
          </motion.li>
        );
      })}
    </ol>
  );
}

/* ------------------------------------------------------------------------------ message */

export function ChatMessageView({
  m, onOpenCitation, onRegenerate, onFeedback, isLast,
}: {
  m: Msg;
  onOpenCitation: (c: Citation) => void;
  onRegenerate?: () => void;
  onFeedback?: (rating: number) => void;
  isLast?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  const byIndex = useMemo(() => new Map(m.citations.map((c) => [c.index, c])), [m.citations]);
  const content = useMemo(() => linkCitations(m.content), [m.content]);

  // Stable renderers: recreating them on every render would remount the citation chips (e.g. on hover),
  // swallowing clicks that land mid-render.
  const pending = !!m.pending;
  const mdComponents = useMemo<Components>(() => ({
                pre: ({ children }) => <>{children}</>,
                code: ({ className, children }) => {
                  const text = String(children ?? "");
                  const lang = /language-([\w-]+)/.exec(className ?? "")?.[1];
                  if (lang || text.includes("\n")) return <CodeBlock code={text} language={lang} />;
                  return <code>{children}</code>;
                },
                a: ({ href, children }) => {
                  const match = href?.match(/^#cite-(\d+)$/);
                  if (match) {
                    const c = byIndex.get(Number(match[1]));
                    if (!c) return pending ? <sup className="text-[10px] text-faint">[{match[1]}]</sup> : null;
                    return (
                      <button onClick={() => onOpenCitation(c)} title={`${c.document_name}${pageLabel(c) ? `, ${pageLabel(c)}` : ""}`}
                        onMouseEnter={() => setHovered(c.index)} onMouseLeave={() => setHovered(null)}
                        onFocus={() => setHovered(c.index)} onBlur={() => setHovered(null)}
                        className="mx-0.5 inline-flex h-[18px] min-w-[18px] -translate-y-[2px] items-center justify-center rounded-[5px] border border-brand-500/30 bg-brand-500/10 px-1 align-middle font-mono text-[10px] font-semibold text-brand-600 no-underline transition-colors hover:border-brand-500 hover:bg-brand-500 hover:text-white dark:text-brand-200">
                        {match[1]}
                      </button>
                    );
                  }
                  return <a href={href} target="_blank" rel="noopener noreferrer">{children as ReactNode}</a>;
                },
  }), [byIndex, pending, onOpenCitation]);

  if (m.role === "user") {
    return (
      <motion.div className="flex justify-end" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: EASE_OUT }}>
        <div className="max-w-[85%] rounded-2xl rounded-br-md border border-line bg-surface-3 px-4 py-2.5 text-[0.94rem] leading-relaxed whitespace-pre-wrap text-fg">{m.content}</div>
      </motion.div>
    );
  }

  const copy = async () => {
    await navigator.clipboard.writeText(m.content.replace(/\n\n> ⚠️.*$/s, ""));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const grounded = m.meta?.grounded;
  const thinking = m.pending && !m.content;
  return (
    <motion.div className="flex gap-3.5" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: EASE_OUT }}>
      <div className="mt-0.5 shrink-0"><Logo size="sm" /></div>
      <div className="min-w-0 flex-1">
        <div className="mb-1.5 flex items-center gap-2 text-xs">
          <span className="font-medium text-fg">Assistant</span>
          {m.pending && !thinking && <span className="text-faint">writing…</span>}
        </div>
        {thinking && !m.error && <div className="py-1"><ThinkingSteps stages={m.stages ?? []} status={m.status?.replace(/…$/, "")} /></div>}
        {m.error ? (
          <div className="flex items-start gap-2 rounded-[var(--radius-control)] border border-rose-500/25 bg-rose-500/[0.07] px-3 py-2.5 text-[13px] text-rose-700 dark:text-rose-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{m.error}
          </div>
        ) : (!thinking || m.content) && (
          <div className={clsx("prose-chat", m.pending && m.content && "caret")}>
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponents}>
              {content}
            </ReactMarkdown>
          </div>
        )}

        {!m.pending && !m.error && (
          <>
            {m.citations.length > 0 && (
              <div className="mt-5">
                <div className="mb-2 flex items-center gap-2">
                  <span className="eyebrow">Sources</span>
                  <span className="rounded bg-surface-3 px-1.5 font-mono text-[10px] text-muted">{m.citations.length}</span>
                  <span className="h-px flex-1 bg-line" />
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {m.citations.map((c, i) => (
                    <motion.div key={`${c.index}-${c.chunk_id}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.35, ease: EASE_OUT, delay: 0.05 + i * 0.05 }}>
                      <CitationCard c={c} onOpen={onOpenCitation} active={hovered === c.index} />
                    </motion.div>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-x-1 gap-y-2 text-muted">
              <button className="btn-icon h-7 w-7" onClick={copy} title="Copy answer" aria-label="Copy answer">
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
              {isLast && onRegenerate && (
                <button className="btn-icon h-7 w-7" onClick={onRegenerate} title="Regenerate" aria-label="Regenerate answer">
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              )}
              {onFeedback && (
                <>
                  <button className={clsx("btn-icon h-7 w-7", m.feedback === 1 && "!text-emerald-500")} title="Helpful" aria-pressed={m.feedback === 1}
                    onClick={() => onFeedback(m.feedback === 1 ? 0 : 1)}><ThumbsUp className="h-3.5 w-3.5" /></button>
                  <button className={clsx("btn-icon h-7 w-7", m.feedback === -1 && "!text-rose-500")} title="Not helpful" aria-pressed={m.feedback === -1}
                    onClick={() => onFeedback(m.feedback === -1 ? 0 : -1)}><ThumbsDown className="h-3.5 w-3.5" /></button>
                </>
              )}
              <span className="mx-1 h-4 w-px bg-line" />
              {grounded !== undefined && (
                <span className={clsx("inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium",
                  grounded ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "border-line-strong bg-surface-2 text-muted")}>
                  {grounded ? <ShieldCheck className="h-3 w-3" /> : <ShieldOff className="h-3 w-3" />}
                  {grounded ? `Grounded in ${m.citations.length} source${m.citations.length === 1 ? "" : "s"}` : "No supporting sources"}
                </span>
              )}
              {m.meta?.latency_ms != null && <span className="ml-1 font-mono text-[11px] text-faint">{(m.meta.latency_ms / 1000).toFixed(1)}s</span>}
              {m.meta?.rewritten_query && (
                <span className="ml-1 max-w-full truncate text-[11px] text-muted" title="Follow-up resolved to this standalone query">
                  ↳ searched: “{m.meta.rewritten_query}”
                </span>
              )}
            </div>
            <div className="mt-2"><RetrievalDetails meta={m.meta} /></div>
          </>
        )}
      </div>
    </motion.div>
  );
}

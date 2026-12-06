"use client";

import clsx from "clsx";
import { BookOpen, Check, ChevronDown, FlaskConical, Play, Trophy } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { axis, ChartTooltip, Legend, SERIES } from "@/components/charts";
import { EASE_OUT, FadeIn } from "@/components/motion";
import { EmptyState, ErrorBanner, InfoTip, PageHeader, Panel, Skeleton, Spinner, StatCard, StatusBadge, Toast } from "@/components/ui";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/hooks/useAuth";
import { api, formatDate, timeAgo } from "@/services/api";
import type { EvalConfigResult, EvalMetrics, EvaluationRun } from "@/types";

const CHUNKING = ["recursive", "token", "structure", "semantic"];
const RETRIEVAL = ["semantic", "hybrid", "mmr", "keyword"];
const METRICS: { key: keyof EvalMetrics; label: string; short: string; invert?: boolean; help: string }[] = [
  { key: "precision", label: "Precision@k", short: "P@k", help: "Share of retrieved passages that come from a gold source document." },
  { key: "recall", label: "Recall@k", short: "R@k", help: "Share of gold source documents found in the top-k results." },
  { key: "mrr", label: "MRR", short: "MRR", help: "Mean reciprocal rank of the first relevant passage (1.0 = always ranked first)." },
  { key: "context_relevance", label: "Context relevance", short: "Ctx rel.", help: "How relevant the retrieved passages are to the question." },
  { key: "answer_relevance", label: "Answer relevance", short: "Ans rel.", help: "How directly the generated answer addresses the question." },
  { key: "faithfulness", label: "Faithfulness", short: "Faithful", help: "Share of answer statements supported by the retrieved passages." },
  { key: "citation_accuracy", label: "Citation accuracy", short: "Cite acc.", help: "Share of citations that point to a passage supporting the claim." },
  { key: "answer_correctness", label: "Answer F1", short: "F1", help: "Token-overlap F1 between the answer and the gold answer." },
  { key: "hallucination_rate", label: "Hallucination rate", short: "Halluc.", invert: true, help: "Share of answers containing unsupported claims. Lower is better." },
  { key: "refusal_accuracy", label: "Refusal accuracy", short: "Refusal", help: "Share of unanswerable questions correctly declined." },
];

const fmt = (v: number | null | undefined, d = 3) => (v == null ? "—" : v.toFixed(d));
const label = (c: EvalConfigResult) => `${c.chunking} + ${c.retrieval}`;

export default function EvaluationPage() {
  const { user } = useAuth();
  const runs = useAsync(() => api.evaluationRuns());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const running = runs.data?.some((r) => r.status === "running");
  const reloadRuns = runs.reload;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => reloadRuns(true), 3000);
    return () => clearInterval(t);
  }, [running, reloadRuns]);

  const run = runs.data?.find((r) => r.id === selectedId) ?? runs.data?.find((r) => r.status === "completed") ?? runs.data?.[0];

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
      <PageHeader eyebrow="Quality" title="RAG evaluation"
        description="Benchmark chunking and retrieval strategies against a gold question → answer → source dataset. All numbers come from stored evaluation runs." />
      {runs.error && <ErrorBanner message={runs.error} onRetry={() => runs.reload()} />}

      {user?.role === "admin" && (
        <RunForm running={!!running} onStarted={(r) => { setSelectedId(r.id); void runs.reload(true); setToast("Evaluation started"); }} onError={setToast} />
      )}

      {runs.loading && !runs.data ? (
        <div className="grid gap-3 lg:grid-cols-[260px_1fr]"><Skeleton className="h-72 rounded-xl" /><Skeleton className="h-72 rounded-xl" /></div>
      ) : !run ? (
        <div className="card"><EmptyState icon={<FlaskConical />} title="No evaluation runs yet"
          description={user?.role === "admin" ? "Start a run above to benchmark strategies." : "An administrator can start an evaluation run."} /></div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start">
          <RunHistory runs={runs.data ?? []} activeId={run.id} onSelect={setSelectedId} />
          <RunDetail run={run} />
        </div>
      )}
      {toast && <Toast message={toast} onClose={() => setToast(null)} />}
    </div>
  );
}

function RunForm({ running, onStarted, onError }: { running: boolean; onStarted: (r: EvaluationRun) => void; onError: (m: string) => void }) {
  const [chunking, setChunking] = useState(["recursive", "structure", "semantic"]);
  const [retrieval, setRetrieval] = useState(["semantic", "hybrid", "mmr"]);
  const [topK, setTopK] = useState(4);
  const [generation, setGeneration] = useState(true);
  const start = async () => {
    try {
      onStarted(await api.runEvaluation({ chunking_strategies: chunking, retrieval_strategies: retrieval, top_k: topK, evaluate_generation: generation }));
    } catch (e) {
      onError((e as Error).message);
    }
  };
  return (
    <div className="card mb-3 grid gap-4 p-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
      <StrategyGroup title="Chunking strategies" all={CHUNKING} list={chunking} set={setChunking} />
      <StrategyGroup title="Retrieval strategies" all={RETRIEVAL} list={retrieval} set={setRetrieval} />
      <div className="flex flex-wrap items-end gap-3">
        <div><label className="label" htmlFor="ev-k">Top-k</label>
          <input id="ev-k" type="number" min={1} max={20} className="input w-20" value={topK} onChange={(e) => setTopK(+e.target.value)} /></div>
        <label className="mb-2 flex items-center gap-2 text-[13px] text-fg-2"><input type="checkbox" className="checkbox" checked={generation} onChange={(e) => setGeneration(e.target.checked)} />Evaluate answers</label>
        <button className="btn-primary" onClick={start} disabled={running || !chunking.length || !retrieval.length}>
          {running ? <Spinner /> : <Play className="h-3.5 w-3.5" />}{running ? "Running…" : "Run evaluation"}
        </button>
      </div>
      <p className="text-[11px] text-faint md:col-span-3">{chunking.length * retrieval.length} configurations · {generation ? "retrieval and answer quality" : "retrieval quality only"}</p>
    </div>
  );
}

function StrategyGroup({ title, all, list, set }: { title: string; all: string[]; list: string[]; set: (v: string[]) => void }) {
  const toggle = (v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  return (
    <div>
      <span className="label">{title}</span>
      <div className="flex flex-wrap gap-1.5">
        {all.map((s) => (
          <button key={s} type="button" aria-pressed={list.includes(s)} onClick={() => toggle(s)}
            className={clsx("chip", list.includes(s) ? "border-brand-500/40 bg-brand-500/10 text-brand-700 dark:text-brand-200" : "border-line-strong text-muted hover:text-fg-2")}>
            {list.includes(s) && <Check className="h-3 w-3" />}{s}
          </button>
        ))}
      </div>
    </div>
  );
}

function RunHistory({ runs, activeId, onSelect }: { runs: EvaluationRun[]; activeId: string; onSelect: (id: string) => void }) {
  return (
    <Panel title="Run history" description={`${runs.length} run${runs.length === 1 ? "" : "s"}`} bodyClassName="p-2">
      <ul className="max-h-[32rem] space-y-0.5 overflow-y-auto">
        {runs.map((r) => (
          <li key={r.id} className="relative">
            {r.id === activeId && <motion.span layoutId="run-active" className="absolute inset-0 rounded-[var(--radius-control)] border border-line bg-surface-3" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
            <button onClick={() => onSelect(r.id)} aria-current={r.id === activeId}
              className={clsx("relative w-full rounded-[var(--radius-control)] px-3 py-2.5 text-left", r.id !== activeId && "hover:bg-surface-2")}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-fg">{timeAgo(r.created_at)}</span>
                <StatusBadge status={r.status} />
              </div>
              <div className="mt-1 truncate text-[11px] text-muted">
                {r.results?.best ? <>Best: {r.results.best.chunking} + {r.results.best.retrieval} · <span className="font-mono text-fg-2">{r.results.best.score.toFixed(3)}</span></>
                  : r.status === "failed" ? "Failed" : `${(r.config?.chunking_strategies as string[] | undefined)?.length ?? "?"} × ${(r.config?.retrieval_strategies as string[] | undefined)?.length ?? "?"} configurations`}
              </div>
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function RunDetail({ run }: { run: EvaluationRun }) {
  const configs: EvalConfigResult[] = useMemo(() => run.results?.configs ?? [], [run]);
  const best = run.results?.best;
  const bestCfg = configs.find((c) => best && c.chunking === best.chunking && c.retrieval === best.retrieval);
  const hasGen = configs.some((c) => c.metrics.faithfulness != null);
  const cols = METRICS.filter((m) => configs.some((c) => c.metrics[m.key] != null));
  const [glossary, setGlossary] = useState(false);

  // best value per metric column (min for "lower is better")
  const bestBy = useMemo(() => Object.fromEntries(cols.map((m) => {
    const vals = configs.map((c) => c.metrics[m.key] as number | null).filter((v): v is number => v != null);
    return [m.key, vals.length ? (m.invert ? Math.min(...vals) : Math.max(...vals)) : null];
  })), [cols, configs]);

  const sorted = useMemo(() => [...configs].sort((a, b) => (b.metrics.mrr ?? 0) - (a.metrics.mrr ?? 0)), [configs]);

  return (
    <FadeIn key={run.id} className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        <span className="text-[13px] font-medium text-fg">{formatDate(run.created_at)}</span>
        <StatusBadge status={run.status} />
        {run.results?.dataset_size != null && (
          <span className="font-mono">{run.results.dataset_size} questions · {run.results.provider} · {run.results.embedding_model} · {run.results.duration_s}s</span>
        )}
      </div>
      {run.status === "failed" && <ErrorBanner message={run.error_message ?? "Evaluation failed"} />}
      {run.status === "running" && (
        <div className="card flex flex-col items-center justify-center gap-3 py-16 text-sm text-muted">
          <Spinner className="h-5 w-5" />Evaluating configurations…
          <div className="relative h-0.5 w-40 overflow-hidden rounded-full bg-surface-3"><span className="absolute inset-y-0 w-1/3 rounded-full bg-brand-500 animate-scan" /></div>
        </div>
      )}
      {configs.length > 0 && (
        <>
          {best && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
              className="card flex flex-wrap items-center gap-3 border-emerald-500/25 bg-emerald-500/[0.05] px-4 py-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"><Trophy className="h-4 w-4" /></span>
              <div className="text-[13px] text-fg-2">
                <span className="font-semibold text-fg">Best configuration:</span> {best.chunking} chunking + {best.retrieval} retrieval
                <span className="text-muted"> (composite score <span className="font-mono">{best.score.toFixed(3)}</span>)</span>
              </div>
            </motion.div>
          )}

          {bestCfg && (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
              {[
                ["Recall@k", bestCfg.metrics.recall], ["MRR", bestCfg.metrics.mrr], ["Precision@k", bestCfg.metrics.precision],
                ...(hasGen ? [["Faithfulness", bestCfg.metrics.faithfulness], ["Citation accuracy", bestCfg.metrics.citation_accuracy], ["Hallucination rate", bestCfg.metrics.hallucination_rate]] : [["Context relevance", bestCfg.metrics.context_relevance]]),
              ].map(([k, v]) => (
                <StatCard key={k as string} label={k as string} icon={<Trophy />} tone="green"
                  value={<span className="font-mono">{fmt(v as number | null, 2)}</span>} hint={k === "Hallucination rate" ? "Best config · lower is better" : "Best config"} />
              ))}
            </div>
          )}

          <Panel title="Retrieval quality by configuration" description="Sorted by MRR · scores range 0 to 1"
            actions={<Legend items={[{ label: "Recall@k", color: SERIES[0] }, { label: "MRR", color: SERIES[1] }, { label: "Precision@k", color: SERIES[2] }]} />}>
            <div style={{ height: Math.max(220, sorted.length * 46 + 40) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart layout="vertical" data={sorted.map((c) => ({ name: label(c), recall: c.metrics.recall, mrr: c.metrics.mrr, precision: c.metrics.precision }))}
                  margin={{ left: 8, right: 16 }} barGap={2} barCategoryGap="22%">
                  <CartesianGrid stroke="var(--line)" horizontal={false} />
                  <XAxis type="number" domain={[0, 1]} {...axis} tickCount={6} />
                  <YAxis type="category" dataKey="name" width={150} {...axis} tick={{ fill: "var(--fg-2)", fontSize: 11 }} />
                  <Tooltip content={<ChartTooltip valueFormatter={(v) => v.toFixed(3)} />} cursor={{ fill: "var(--surface-2)" }} />
                  <Bar dataKey="recall" name="Recall@k" fill={SERIES[0]} radius={[0, 3, 3, 0]} maxBarSize={9} animationDuration={800} />
                  <Bar dataKey="mrr" name="MRR" fill={SERIES[1]} radius={[0, 3, 3, 0]} maxBarSize={9} animationDuration={800} />
                  <Bar dataKey="precision" name="Precision@k" fill={SERIES[2]} radius={[0, 3, 3, 0]} maxBarSize={9} animationDuration={800} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <Panel title="Strategy comparison matrix" bodyClassName="pb-2"
            description="Every metric for every configuration. Darker cells are better; the best value in each column is outlined."
            actions={<button className="btn-ghost px-2 py-1 text-xs" onClick={() => setGlossary((v) => !v)} aria-expanded={glossary}>
              <BookOpen className="h-3.5 w-3.5" />Metric guide<ChevronDown className={clsx("h-3 w-3 transition-transform", glossary && "rotate-180")} /></button>}>
            <AnimatePresence initial={false}>
              {glossary && (
                <motion.dl initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.25, ease: EASE_OUT }} className="mx-5 mt-3 grid gap-x-6 gap-y-2 overflow-hidden text-xs sm:grid-cols-2">
                  {cols.map((m) => <div key={m.key}><dt className="font-medium text-fg">{m.label}</dt><dd className="text-muted">{m.help}</dd></div>)}
                </motion.dl>
              )}
            </AnimatePresence>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-separate border-spacing-[3px] text-xs">
                <thead>
                  <tr className="text-left text-muted">
                    <th className="sticky left-0 z-10 bg-surface px-2 py-2 font-medium">Configuration</th>
                    <th className="px-2 py-2 text-right font-medium">Chunks</th>
                    {cols.map((m) => (
                      <th key={m.key} className="px-2 py-2 text-center font-medium whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">{m.label}{m.invert && <span className="text-faint">↓</span>}<InfoTip text={m.help} /></span>
                      </th>
                    ))}
                    <th className="px-2 py-2 text-right font-medium">Latency</th>
                  </tr>
                </thead>
                <tbody>
                  {configs.map((c) => {
                    const isBest = best?.chunking === c.chunking && best?.retrieval === c.retrieval;
                    return (
                      <tr key={label(c)}>
                        <td className="sticky left-0 z-10 bg-surface px-2 py-1.5 font-medium whitespace-nowrap text-fg">
                          <span className="flex items-center gap-1.5">{isBest && <Trophy className="h-3 w-3 text-emerald-500" aria-label="Best configuration" />}{label(c)}</span>
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono text-muted">{c.chunks}</td>
                        {cols.map((m) => {
                          const v = c.metrics[m.key] as number | null;
                          const good = v == null ? 0 : m.invert ? 1 - v : v;
                          const top = v != null && v === bestBy[m.key];
                          return (
                            <td key={m.key} className={clsx("min-w-16 rounded-[4px] px-2 py-1.5 text-center font-mono tabular-nums", top ? "font-semibold text-fg ring-1 ring-fg/40" : "text-fg-2")}
                              style={{ background: v == null ? "transparent" : `rgb(57 135 229 / ${(0.06 + good * 0.5).toFixed(3)})` }}
                              title={`${m.label}: ${fmt(v)}`}>
                              {fmt(v)}
                            </td>
                          );
                        })}
                        <td className="px-2 py-1.5 text-right font-mono whitespace-nowrap text-muted">
                          {c.metrics.latency_ms != null ? `${Math.round(c.metrics.latency_ms)} ms` : `${Math.round(c.metrics.retrieval_latency_ms ?? 0)} ms`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="mt-2 mb-1 flex items-center gap-2 px-1 text-[11px] text-faint">
              <span>Worse</span>
              <span className="h-2 w-24 rounded-sm bg-[linear-gradient(90deg,rgb(57_135_229/0.06),rgb(57_135_229/0.56))]" />
              <span>Better</span>
              <span className="ml-3">↓ lower is better (shading is inverted)</span>
            </div>
          </Panel>
        </>
      )}
    </FadeIn>
  );
}

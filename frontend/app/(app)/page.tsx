"use client";

import clsx from "clsx";
import {
  ArrowRight, ArrowUpRight, CheckCircle2, Database, FileText, FlaskConical, FolderKanban, Gauge, HardDrive, Layers,
  MessageSquare, MessagesSquare, Search, ShieldCheck, Upload,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { motion } from "motion/react";
import { axis, ChartTooltip, grid, Legend, SERIES, shortDate } from "@/components/charts";
import { FadeIn, Stagger, StaggerItem } from "@/components/motion";
import { ErrorBanner, FileTypeIcon, PageHeader, Panel, Skeleton, StatCard, StatusBadge } from "@/components/ui";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/hooks/useAuth";
import { HEALTH_LABEL, useHealth } from "@/hooks/useHealth";
import { api, formatBytes, timeAgo } from "@/services/api";
import type { DashboardStats } from "@/types";

const pct = (n: number, d: number) => (d ? Math.round((100 * n) / d) : 0);
const ms = (v: number | null | undefined) => (v == null ? "—" : v < 1000 ? `${Math.round(v)} ms` : `${(v / 1000).toFixed(1)} s`);

export default function DashboardPage() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useAsync(() => api.stats());
  const runs = useAsync(() => api.evaluationRuns().catch(() => []));

  // keep counters live while documents are being processed
  useEffect(() => {
    if (!data?.pending_documents) return;
    const t = setInterval(() => reload(true), 4000);
    return () => clearInterval(t);
  }, [data?.pending_documents, reload]);

  const today = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const firstName = user?.full_name?.split(" ")[0];

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
      <PageHeader eyebrow={today}
        title={<>Welcome back{firstName ? <>, <span className="text-muted">{firstName}</span></> : ""}</>}
        description="Your knowledge base, question volume and answer quality at a glance."
        actions={<>
          <Link href="/documents" className="btn-secondary"><Upload className="h-3.5 w-3.5" />Upload</Link>
          <Link href="/chat" className="btn-primary"><MessageSquare className="h-3.5 w-3.5" />Ask a question</Link>
        </>} />
      {error && <ErrorBanner message={error} onRetry={() => reload()} />}
      {loading && !data ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Loading">
          {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-[112px] rounded-xl" />)}
          <Skeleton className="col-span-2 h-80 rounded-xl lg:col-span-3" />
          <Skeleton className="col-span-2 h-80 rounded-xl lg:col-span-1" />
        </div>
      ) : data && <Dashboard data={data} runs={runs.data ?? []} />}
    </div>
  );
}

function Dashboard({ data, runs }: { data: DashboardStats; runs: Awaited<ReturnType<typeof api.evaluationRuns>> }) {
  const u = data.usage;
  const daily = u?.daily ?? [];
  const latestEval = runs.find((r) => r.status === "completed" && r.results?.best);
  const bestCfg = latestEval?.results.configs?.find((c) => c.chunking === latestEval.results.best?.chunking && c.retrieval === latestEval.results.best?.retrieval);
  const fb = data.feedback;
  const rated = fb.positive + fb.negative;

  const kpis = [
    <StatCard key="docs" label="Documents" value={data.total_documents} icon={<FileText />} tone="brand"
      hint={data.pending_documents ? `${data.pending_documents} in progress` : `${data.total_collections} collection${data.total_collections === 1 ? "" : "s"}`}
      trend={data.activity.map((a) => a.uploaded)} trendLabel="Uploads per day, last 14 days" />,
    <StatCard key="indexed" label="Indexed" value={data.processed_documents} icon={<CheckCircle2 />} tone="green"
      hint={data.total_documents ? `${pct(data.processed_documents, data.total_documents)}% success${data.failed_documents ? ` · ${data.failed_documents} failed` : ""}` : "Nothing uploaded yet"} />,
    <StatCard key="chunks" label="Indexed chunks" value={data.total_chunks} icon={<Layers />}
      hint={data.processed_documents ? `≈ ${Math.round(data.total_chunks / data.processed_documents)} per document` : "Searchable passages"} />,
    <StatCard key="storage" label="Storage" value={data.storage_bytes} format={formatBytes} icon={<HardDrive />} hint="Original files" />,
    <StatCard key="convs" label="Conversations" value={data.conversations} icon={<MessagesSquare />} hint="Your chat threads" />,
    <StatCard key="queries" label="Queries processed" value={u?.queries ?? 0} icon={<Search />} tone="brand"
      hint={`${daily.reduce((s, d) => s + d.queries, 0)} in the last 14 days`}
      trend={daily.map((d) => d.queries)} trendLabel="Questions per day, last 14 days" />,
    <StatCard key="grounded" label="Grounded answers" icon={<ShieldCheck />} tone="green"
      value={u?.answers ? `${pct(u.grounded_answers, u.answers)}%` : "—"}
      hint={u?.answers ? `${u.grounded_answers} of ${u.answers} answers cited sources` : "No answers yet"} />,
    <StatCard key="latency" label="Median answer time" icon={<Gauge />} tone="amber"
      value={ms(u?.latency_p50_ms)} hint={u?.latency_p95_ms != null ? `p95 ${ms(u.latency_p95_ms)}` : "Measured end-to-end"} />,
  ];

  return (
    <>
      <Stagger className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((k) => <StaggerItem key={k.key} className="h-full">{k}</StaggerItem>)}
      </Stagger>

      <FadeIn delay={0.15} className="mt-3 grid gap-3 lg:grid-cols-3">
        <Panel className="lg:col-span-2" title="Usage" description="Questions you asked and answers grounded in sources, last 14 days"
          bodyClassName="flex flex-col p-5"
          actions={<Legend items={[{ label: "Questions", color: SERIES[0] }, { label: "Grounded answers", color: SERIES[2] }]} />}>
          {daily.some((d) => d.queries) ? (
            <div className="min-h-60 flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={daily} margin={{ left: -24, right: 4, top: 8 }}>
                  <defs>
                    <linearGradient id="gQ" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={SERIES[0]} stopOpacity={0.28} /><stop offset="100%" stopColor={SERIES[0]} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid {...grid} />
                  <XAxis dataKey="date" tickFormatter={shortDate} {...axis} minTickGap={24} />
                  <YAxis allowDecimals={false} {...axis} />
                  <Tooltip content={<ChartTooltip labelFormatter={shortDate} />} cursor={{ stroke: "var(--line-strong)" }} />
                  <Area type="monotoneX" dataKey="queries" name="Questions" stroke={SERIES[0]} fill="url(#gQ)" strokeWidth={2} animationDuration={900} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--surface)" }} />
                  <Area type="monotoneX" dataKey="grounded" name="Grounded answers" stroke={SERIES[2]} fill="transparent" strokeWidth={2} animationDuration={900} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--surface)" }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyChart icon={<MessageSquare className="h-4 w-4" />} text="No questions in the last 14 days."
              action={<Link href="/chat" className="btn-secondary mt-3">Ask your first question</Link>} />
          )}
        </Panel>

        <Panel title="Retrieval performance" description="From your answers and the latest evaluation run">
          <dl className="space-y-4">
            <div>
              <dt className="flex items-center justify-between text-xs text-muted">
                <span>Answers grounded in sources</span>
                <span className="font-mono text-fg tabular-nums">{u?.answers ? `${u.grounded_answers}/${u.answers}` : "—"}</span>
              </dt>
              <dd className="mt-2"><SplitBar parts={[
                { value: u?.grounded_answers ?? 0, color: SERIES[2], label: "Grounded" },
                { value: (u?.answers ?? 0) - (u?.grounded_answers ?? 0), color: "var(--surface-3)", label: "Declined (no supporting source)" },
              ]} /></dd>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Metric label="p50 latency" value={ms(u?.latency_p50_ms)} />
              <Metric label="p95 latency" value={ms(u?.latency_p95_ms)} />
              <Metric label="Rated helpful" value={rated ? `${pct(fb.positive, rated)}%` : "—"} sub={rated ? `${rated} rated` : "No ratings"} />
              <Metric label="Unrated answers" value={fb.none.toLocaleString()} />
            </div>
            <div className="border-t border-line pt-4">
              <div className="flex items-center gap-1.5 text-xs text-muted"><FlaskConical className="h-3.5 w-3.5" />Best evaluated configuration</div>
              {latestEval?.results.best ? (
                <Link href="/evaluation" className="group mt-2 block rounded-[var(--radius-control)] border border-line bg-surface-2/60 p-3 transition-colors hover:border-line-strong">
                  <div className="flex items-center justify-between text-[13px] font-medium text-fg">
                    {latestEval.results.best.chunking} + {latestEval.results.best.retrieval}
                    <ArrowUpRight className="h-3.5 w-3.5 text-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </div>
                  {bestCfg && (
                    <div className="mt-2 grid grid-cols-3 gap-2 font-mono text-[11px] text-muted">
                      <span>R@k <b className="font-medium text-fg">{bestCfg.metrics.recall?.toFixed(2) ?? "—"}</b></span>
                      <span>MRR <b className="font-medium text-fg">{bestCfg.metrics.mrr?.toFixed(2) ?? "—"}</b></span>
                      <span>P@k <b className="font-medium text-fg">{bestCfg.metrics.precision?.toFixed(2) ?? "—"}</b></span>
                    </div>
                  )}
                  <div className="mt-1.5 text-[11px] text-faint">{latestEval.results.provider} · {timeAgo(latestEval.created_at)}</div>
                </Link>
              ) : (
                <p className="mt-2 text-xs text-muted">No completed evaluation yet. <Link className="text-fg underline underline-offset-2" href="/evaluation">Open evaluation</Link></p>
              )}
            </div>
          </dl>
        </Panel>
      </FadeIn>

      <FadeIn delay={0.25} className="mt-3 grid gap-3 lg:grid-cols-3">
        <Panel className="lg:col-span-2" title="Processing activity" description="Documents uploaded per day and how processing ended"
          actions={<Legend items={[{ label: "Processed", color: SERIES[0] }, { label: "Failed", color: "#e5484d" }, { label: "In progress", color: "var(--faint)" }]} />}>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.activity.map((a) => ({ ...a, other: Math.max(0, a.uploaded - a.completed - a.failed) }))} margin={{ left: -24, right: 4, top: 8 }} barCategoryGap="28%" maxBarSize={22}>
                <CartesianGrid {...grid} />
                <XAxis dataKey="date" tickFormatter={shortDate} {...axis} minTickGap={24} />
                <YAxis allowDecimals={false} {...axis} />
                <Tooltip content={<ChartTooltip labelFormatter={shortDate} />} cursor={{ fill: "var(--surface-2)" }} />
                <Bar dataKey="completed" name="Processed" stackId="a" fill={SERIES[0]} animationDuration={800} />
                <Bar dataKey="failed" name="Failed" stackId="a" fill="#e5484d" animationDuration={800} />
                <Bar dataKey="other" name="In progress" stackId="a" fill="var(--faint)" radius={[3, 3, 0, 0]} animationDuration={800} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Index composition" description="What the knowledge base is made of">
          {data.total_documents === 0 ? (
            <EmptyChart icon={<Database className="h-4 w-4" />} text="No documents indexed yet." />
          ) : (
            <div className="space-y-5">
              <div>
                <div className="mb-2 text-xs text-muted">Processing status</div>
                <SplitBar parts={[
                  { value: data.status_breakdown.completed ?? 0, color: "#30a46c", label: "Ready" },
                  { value: (data.status_breakdown.processing ?? 0) + (data.status_breakdown.pending ?? 0), color: "#3e8ae6", label: "Processing / queued" },
                  { value: data.status_breakdown.failed ?? 0, color: "#e5484d", label: "Failed" },
                ]} showLegend />
              </div>
              <div>
                <div className="mb-2 text-xs text-muted">File types</div>
                <ul className="space-y-2">
                  {[...data.file_types].sort((a, b) => b.count - a.count).map((f) => (
                    <li key={f.file_type} className="flex items-center gap-2.5 text-xs">
                      <span className="w-10 font-mono text-fg-2 uppercase">{f.file_type}</span>
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
                        <motion.span className="block h-full rounded-full bg-series-1" initial={{ width: 0 }}
                          animate={{ width: `${pct(f.count, data.total_documents)}%` }} transition={{ duration: 0.8 }} />
                      </span>
                      <span className="w-6 text-right font-mono text-fg tabular-nums">{f.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="mb-2 text-xs text-muted">Embedding models</div>
                <ul className="space-y-1.5">
                  {data.embedding_status.map((e) => (
                    <li key={e.model} className="flex justify-between gap-3 text-xs">
                      <code className="truncate font-mono text-fg-2">{e.model}</code>
                      <span className="font-mono text-fg tabular-nums">{e.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </Panel>
      </FadeIn>

      <FadeIn delay={0.35} className="mt-3 grid gap-3 lg:grid-cols-3 lg:items-start">
        <Panel className="lg:col-span-2" title="Recent activity" description="Latest uploads across your collections" bodyClassName="px-5 pt-3 pb-2"
          actions={<Link href="/documents" className="btn-ghost px-2 py-1 text-xs">View all<ArrowRight className="h-3 w-3" /></Link>}>
          {data.recent_documents.length === 0 ? (
            <EmptyChart icon={<FileText className="h-4 w-4" />} text="No documents yet. Upload some to get started."
              action={<Link href="/documents" className="btn-secondary mt-3"><Upload className="h-3.5 w-3.5" />Upload documents</Link>} />
          ) : (
            <ul className="-mx-5 divide-y divide-line">
              {data.recent_documents.map((d, i) => (
                <motion.li key={d.id} className="flex items-center gap-3 px-5 py-2.5"
                  initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 + i * 0.04 }}>
                  <FileTypeIcon type={d.file_type} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-medium text-fg">{d.filename}</div>
                    <div className="text-xs text-muted">{formatBytes(d.size_bytes)} · {d.chunk_count} chunks</div>
                  </div>
                  <span className="hidden text-xs text-faint sm:inline">{timeAgo(d.created_at)}</span>
                  <StatusBadge status={d.status} />
                </motion.li>
              ))}
            </ul>
          )}
        </Panel>

        <div className="flex flex-col gap-3">
          <SystemStatus />
          <Panel title="Quick actions" bodyClassName="p-2">
            {[
              { href: "/chat", icon: MessageSquare, label: "Ask the knowledge base", sub: "Cited answers from your documents" },
              { href: "/documents", icon: Upload, label: "Upload documents", sub: "PDF, DOCX, PPTX, XLSX, CSV, TXT, MD" },
              { href: "/collections", icon: FolderKanban, label: "Organise collections", sub: "Separate indexes and permissions" },
              { href: "/evaluation", icon: FlaskConical, label: "Benchmark retrieval", sub: "Compare chunking and search strategies" },
            ].map(({ href, icon: Icon, label, sub }) => (
              <Link key={href} href={href} className="group flex items-center gap-3 rounded-[var(--radius-control)] p-2.5 transition-colors hover:bg-surface-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-surface-2 text-fg-2"><Icon className="h-4 w-4" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium text-fg">{label}</span>
                  <span className="block truncate text-xs text-muted">{sub}</span>
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-fg" />
              </Link>
            ))}
          </Panel>
        </div>
      </FadeIn>
    </>
  );
}

function SystemStatus() {
  const health = useHealth();
  const settings = useAsync(() => api.settings());
  const s = settings.data;
  const modelsOk = (s?.model_status as { ok?: boolean | null } | undefined)?.ok;
  const rows: { label: string; value: string; state: "ok" | "warn" | "bad" | "idle" }[] = [
    { label: "Database & vector store", value: HEALTH_LABEL[health], state: health === "ok" ? "ok" : health === "checking" ? "idle" : health === "degraded" ? "warn" : "bad" },
    { label: "Language models", value: modelsOk === true ? "Verified" : modelsOk === false ? "Unavailable" : "Not verified yet", state: modelsOk === true ? "ok" : modelsOk === false ? "bad" : "idle" },
  ];
  const color = { ok: "bg-emerald-500", warn: "bg-amber-500", bad: "bg-rose-500", idle: "bg-faint" };
  return (
    <Panel title="System status" actions={<Link href="/settings" className="btn-ghost px-2 py-1 text-xs">Details</Link>}>
      <ul className="space-y-2.5">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center justify-between gap-3 text-xs">
            <span className="text-muted">{r.label}</span>
            <span className="flex items-center gap-1.5 text-fg"><span className={clsx("h-1.5 w-1.5 rounded-full", color[r.state])} />{r.value}</span>
          </li>
        ))}
        {s && (
          <li className="flex items-center justify-between gap-3 border-t border-line pt-2.5 text-xs">
            <span className="text-muted">Generation model</span><code className="truncate font-mono text-fg-2">{s.chat_model}</code>
          </li>
        )}
        {s && (
          <li className="flex items-center justify-between gap-3 text-xs">
            <span className="text-muted">Vector store</span><code className="font-mono text-fg-2">{s.vector_store}</code>
          </li>
        )}
      </ul>
    </Panel>
  );
}

function Metric({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-[var(--radius-control)] border border-line bg-surface-2/50 px-3 py-2.5">
      <div className="text-[11px] text-muted">{label}</div>
      <div className="mt-1 font-mono text-[15px] font-medium text-fg tabular-nums">{value}</div>
      {sub && <div className="text-[11px] text-faint">{sub}</div>}
    </div>
  );
}

/** Part-to-whole bar with 2px gaps between segments; legend lists every part with its count. */
function SplitBar({ parts, showLegend }: { parts: { value: number; color: string; label: string }[]; showLegend?: boolean }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  const visible = useMemo(() => parts.filter((p) => p.value > 0), [parts]);
  return (
    <div>
      <div className="flex h-2 gap-[2px] overflow-hidden rounded-full bg-surface-3" role="img"
        aria-label={parts.map((p) => `${p.label}: ${p.value}`).join(", ")}>
        {total > 0 && visible.map((p) => (
          <motion.span key={p.label} className="h-full first:rounded-l-full last:rounded-r-full" style={{ background: p.color }}
            initial={{ width: 0 }} animate={{ width: `${(100 * p.value) / total}%` }} transition={{ duration: 0.8 }} title={`${p.label}: ${p.value}`} />
        ))}
      </div>
      {showLegend && (
        <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted">
          {parts.map((p) => (
            <li key={p.label} className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-[2px]" style={{ background: p.color }} />{p.label}
              <span className="font-mono text-fg tabular-nums">{p.value}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function EmptyChart({ icon, text, action }: { icon: React.ReactNode; text: string; action?: React.ReactNode }) {
  return (
    <div className="flex h-full min-h-40 flex-col items-center justify-center text-center">
      <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface-2 text-muted">{icon}</span>
      <p className="mt-2 text-xs text-muted">{text}</p>
      {action}
    </div>
  );
}

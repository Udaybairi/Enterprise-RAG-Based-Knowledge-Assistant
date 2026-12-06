"use client";

import clsx from "clsx";
import {
  Activity, CheckCircle2, Cpu, Database, KeyRound, Monitor, Moon, RefreshCw, Search, Shield, Sun, UserRound, Users, XCircle,
} from "lucide-react";
import { motion } from "motion/react";
import { useMemo, useState, type ReactNode } from "react";
import { Badge, Callout, ErrorBanner, PageHeader, Panel, Skeleton, Spinner, Tabs, Toast } from "@/components/ui";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/hooks/useAuth";
import { useTheme, type Theme } from "@/hooks/useTheme";
import { api, formatDate, timeAgo } from "@/services/api";

type Tab = "general" | "ai" | "health" | "users" | "security";

function Row({ k, v, hint }: { k: ReactNode; v: ReactNode; hint?: string }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 text-[13px]">
      <span className="text-muted">{k}{hint && <span className="block text-[11px] text-faint">{hint}</span>}</span>
      <span className="text-right font-medium text-fg">{v}</span>
    </div>
  );
}

const Code = ({ children }: { children: ReactNode }) => <code className="rounded border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-xs text-fg-2">{children}</code>;

export default function SettingsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [tab, setTab] = useState<Tab>("general");
  const [toast, setToast] = useState<{ msg: string; tone: "error" | "success" } | null>(null);
  const tabs: { value: Tab; label: ReactNode }[] = [
    { value: "general", label: <><UserRound className="h-3.5 w-3.5" />General</> },
    { value: "ai", label: <><Cpu className="h-3.5 w-3.5" />AI & retrieval</> },
    ...(isAdmin ? [
      { value: "health" as const, label: <><Activity className="h-3.5 w-3.5" />System health</> },
      { value: "users" as const, label: <><Users className="h-3.5 w-3.5" />Users & roles</> },
      { value: "security" as const, label: <><Shield className="h-3.5 w-3.5" />Security & audit</> },
    ] : []),
  ];

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6 lg:px-10 lg:py-10"><div className="max-w-5xl">
      <PageHeader eyebrow="Workspace" title="Settings" description="Appearance, AI configuration and administration." />
      <Tabs id="settings" value={tab} onChange={setTab} tabs={tabs} className="mb-6" />
      <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="space-y-4">
        {tab === "general" && <General />}
        {tab === "ai" && <AiSettings isAdmin={isAdmin} onError={(m) => setToast({ msg: m, tone: "error" })} />}
        {tab === "health" && isAdmin && <Health />}
        {tab === "users" && isAdmin && <UsersPanel onError={(m) => setToast({ msg: m, tone: "error" })} />}
        {tab === "security" && isAdmin && <Security onToast={setToast} />}
      </motion.div>
      {toast && <Toast message={toast.msg} tone={toast.tone} onClose={() => setToast(null)} />}
    </div></div>
  );
}

function General() {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const opts: { v: Theme; label: string; icon: ReactNode; text: string }[] = [
    { v: "dark", label: "Dark", icon: <Moon className="h-4 w-4" />, text: "The default, designed for long sessions" },
    { v: "light", label: "Light", icon: <Sun className="h-4 w-4" />, text: "High-contrast for bright rooms" },
    { v: "system", label: "System", icon: <Monitor className="h-4 w-4" />, text: "Follows your operating system" },
  ];
  return (
    <>
      <Panel title="Appearance" description="Saved in this browser.">
        <div className="grid gap-2 sm:grid-cols-3">
          {opts.map((o) => (
            <button key={o.v} onClick={() => setTheme(o.v)} aria-pressed={theme === o.v} aria-label={o.label} title={o.text}
              className={clsx("rounded-[var(--radius-control)] border p-3 text-left transition-colors",
                theme === o.v ? "border-brand-500/60 bg-brand-500/[0.06]" : "border-line-strong hover:bg-surface-2")}>
              <span className="flex items-center justify-between text-fg">{o.icon}{theme === o.v && <CheckCircle2 className="h-4 w-4 text-brand-500" />}</span>
              <span className="mt-2 block text-[13px] font-medium text-fg">{o.label}</span>
              <span className="block text-xs text-muted">{o.text}</span>
            </button>
          ))}
        </div>
      </Panel>
      {user && (
        <Panel title="Your account">
          <div className="divide-y divide-line">
            <Row k="Name" v={user.full_name || "—"} />
            <Row k="Email" v={user.email} />
            <Row k="Role" v={<Badge tone={user.role === "admin" ? "brand" : "neutral"}>{user.role}</Badge>}
              hint={user.role === "admin" ? "Manage users, all collections and evaluations" : "Read organisation collections, manage your own"} />
            <Row k="Member since" v={formatDate(user.created_at)} />
          </div>
        </Panel>
      )}
    </>
  );
}

function AiSettings({ isAdmin, onError }: { isAdmin: boolean; onError: (m: string) => void }) {
  const settings = useAsync(() => api.settings());
  const [checking, setChecking] = useState(false);
  const s = settings.data;
  const ms = s?.model_status as { ok?: boolean; message?: string; models?: Record<string, { model: string; available: boolean; supports: boolean; will_use?: string | null }> } | undefined;

  const recheck = async () => {
    setChecking(true);
    try {
      await api.checkModels();
      await settings.reload(true);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setChecking(false);
    }
  };

  if (settings.error) return <ErrorBanner message={settings.error} onRetry={() => settings.reload()} />;
  if (!s) return <Skeleton className="h-64 rounded-xl" />;
  return (
    <>
      <Panel title="AI models" description="Configured through environment variables on the server; API keys are never exposed to the browser."
        actions={<button className="btn-secondary px-2.5 py-1 text-xs" onClick={recheck} disabled={checking}>
          {checking ? <Spinner className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />}Verify models</button>}>
        <div className={clsx("mb-3 flex items-center gap-2 rounded-[var(--radius-control)] border px-3 py-2 text-[13px]",
          ms?.ok ? "border-emerald-500/25 bg-emerald-500/[0.06] text-emerald-700 dark:text-emerald-300" : "border-amber-500/25 bg-amber-500/[0.06] text-amber-700 dark:text-amber-300")}>
          {ms?.ok ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
          {ms?.ok ? (ms.message ?? "Models available") : (ms?.message ?? "Model availability not verified yet")}
        </div>
        <div className="divide-y divide-line">
          <Row k="Provider" v={<Code>{s.llm_provider}</Code>} />
          <Row k="Generation model" v={<Code>{s.chat_model}</Code>} hint="Writes the answers" />
          <Row k="Utility model" v={<Code>{s.utility_model}</Code>} hint="Query rewriting and LLM reranking" />
          <Row k="Embedding model" v={<Code>{s.embedding_model}</Code>} hint={`${s.embedding_dimension}-dimensional vectors`} />
          <Row k="Vector store" v={<Code>{s.vector_store}</Code>} />
        </div>
        {isAdmin && ms?.models && (
          <ul className="mt-3 divide-y divide-line rounded-[var(--radius-control)] border border-line text-xs">
            {Object.entries(ms.models).map(([role, m]) => (
              <li key={role} className="flex flex-wrap items-center gap-2 px-3 py-2">
                {m.available && m.supports ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  : m.will_use ? <CheckCircle2 className="h-3.5 w-3.5 text-amber-500" /> : <XCircle className="h-3.5 w-3.5 text-rose-500" />}
                <span className="w-20 text-muted capitalize">{role}</span><Code>{m.model}</Code>
                {!(m.available && m.supports) && m.will_use && (
                  <span className="text-amber-600 dark:text-amber-400">not available → using <Code>{m.will_use}</Code></span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="Ingestion defaults" description="Applied when an upload does not choose a strategy.">
          <div className="divide-y divide-line">
            <Row k="Chunking strategy" v={s.chunking.strategy} />
            <Row k="Chunk size / overlap" v={<span className="font-mono">{s.chunking.chunk_size} / {s.chunking.chunk_overlap}</span>} hint="characters" />
            <Row k="Max upload size" v={`${s.upload.max_size_mb} MB`} />
            <Row k="Allowed types" v={<span className="flex flex-wrap justify-end gap-1">{s.upload.allowed_extensions.map((e) => <Badge key={e}>{e}</Badge>)}</span>} />
          </div>
        </Panel>
        <Panel title="Retrieval defaults" description="Override per question from the chat Retrieval panel.">
          <div className="divide-y divide-line">
            <Row k="Strategy" v={s.retrieval.strategy} />
            <Row k="Top-k" v={<span className="font-mono">{s.retrieval.top_k}</span>} />
            <Row k="Similarity threshold" v={<span className="font-mono">{s.retrieval.similarity_threshold}</span>} hint="Calibrated from measured cosine scores" />
            <Row k="Reranker" v={s.retrieval.reranker} />
            <Row k="Query rewriting" v={s.retrieval.query_rewriting ? <Badge tone="green">On</Badge> : <Badge>Off</Badge>} />
            <Row k="Multi-query expansions" v={<span className="font-mono">{s.retrieval.multi_query_count}</span>} />
          </div>
        </Panel>
      </div>
    </>
  );
}

function Health() {
  const h = useAsync(() => api.healthDetails());
  if (h.error) return <ErrorBanner message={h.error} onRetry={() => h.reload()} />;
  if (!h.data) return <Skeleton className="h-64 rounded-xl" />;
  const d = h.data;
  const checkOk = (v: string) => v === "ok";
  return (
    <>
      <div className={clsx("card flex items-center gap-3 px-4 py-3", d.status === "ok" ? "border-emerald-500/25" : "border-amber-500/25")}>
        <span className={clsx("h-2 w-2 rounded-full", d.status === "ok" ? "bg-emerald-500" : "bg-amber-500")} />
        <span className="text-[13px] font-medium text-fg">{d.status === "ok" ? "All systems operational" : "Service degraded"}</span>
        <button className="btn-ghost ml-auto px-2 py-1 text-xs" onClick={() => h.reload()}><RefreshCw className="h-3.5 w-3.5" />Re-check</button>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="Dependencies" description="Live round-trip checks">
          <div className="divide-y divide-line">
            {Object.entries(d.checks).map(([k, v]) => (
              <Row key={k} k={<span className="flex items-center gap-2 capitalize"><Database className="h-3.5 w-3.5" />{k.replace(/_/g, " ")}</span>}
                v={checkOk(v) ? <Badge tone="green"><CheckCircle2 className="h-3 w-3" />Healthy</Badge> : <Badge tone="red"><XCircle className="h-3 w-3" />{v}</Badge>} />
            ))}
            <Row k={<span className="flex items-center gap-2"><Cpu className="h-3.5 w-3.5" />Language models</span>}
              v={d.models.ok === true ? <Badge tone="green">Verified</Badge> : d.models.ok === false ? <Badge tone="red">Unavailable</Badge> : <Badge>Not checked</Badge>}
              hint={d.models.message ?? undefined} />
          </div>
        </Panel>
        <Panel title="Runtime">
          <div className="divide-y divide-line">
            <Row k="Version" v={<Code>{d.version}</Code>} />
            <Row k="Environment" v={<Code>{d.environment}</Code>} />
            <Row k="LLM provider" v={<Code>{d.llm_provider}</Code>} />
            <Row k="Vector store" v={<Code>{d.vector_store}</Code>} />
            <Row k="File storage" v={<Code>{d.file_storage}</Code>} />
            <Row k="Serverless" v={d.serverless ? <Badge tone="blue">Yes</Badge> : <Badge>No</Badge>} />
          </div>
        </Panel>
      </div>
    </>
  );
}

function UsersPanel({ onError }: { onError: (m: string) => void }) {
  const { user } = useAuth();
  const users = useAsync(() => api.users());
  const [q, setQ] = useState("");
  const list = useMemo(() => (users.data ?? []).filter((u) => `${u.full_name} ${u.email}`.toLowerCase().includes(q.trim().toLowerCase())), [users.data, q]);
  const admins = users.data?.filter((u) => u.role === "admin").length ?? 0;
  const update = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      void users.reload(true);
    } catch (e) {
      onError((e as Error).message);
    }
  };
  return (
    <Panel title="Users & roles" description={users.data ? `${users.data.length} users · ${admins} administrator${admins === 1 ? "" : "s"}` : "Administrators manage all collections, users and evaluations."}
      bodyClassName="p-0"
      actions={<div className="relative"><Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
        <input className="input w-44 py-1 pl-8" placeholder="Search users" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search users" /></div>}>
      <div className="mx-5 mt-3"><Callout><b className="font-medium text-fg">Admin</b>: every collection, user management, evaluations and audit log. <b className="font-medium text-fg">User</b>: organisation collections (read) and their own private collections.</Callout></div>
      {users.loading && !users.data ? <div className="p-5"><Spinner /></div> : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead className="border-y border-line text-left text-xs text-muted">
              <tr><th className="px-5 py-2 font-medium">User</th><th className="px-3 py-2 font-medium">Role</th><th className="px-3 py-2 font-medium">Status</th><th className="hidden px-3 py-2 font-medium sm:table-cell">Joined</th><th className="px-5 py-2"><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {list.map((u) => (
                <tr key={u.id} className="hover:bg-surface-2/50">
                  <td className="px-5 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-3 text-[10px] font-semibold text-fg-2 uppercase ring-1 ring-line-strong">{(u.full_name || u.email).slice(0, 2)}</span>
                      <div className="min-w-0"><div className="truncate font-medium text-fg">{u.full_name || "—"}{u.id === user?.id && <span className="ml-1.5 text-xs font-normal text-muted">(you)</span>}</div><div className="truncate text-xs text-muted">{u.email}</div></div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <select className="input w-auto py-1 sm:text-xs" value={u.role} disabled={u.id === user?.id}
                      onChange={(e) => update(() => api.setRole(u.id, e.target.value))} aria-label={`Role for ${u.email}`}>
                      <option value="user">user</option><option value="admin">admin</option>
                    </select>
                  </td>
                  <td className="px-3 py-2.5">{u.is_active ? <Badge tone="green">Active</Badge> : <Badge tone="red">Disabled</Badge>}</td>
                  <td className="hidden px-3 py-2.5 text-xs text-muted sm:table-cell">{formatDate(u.created_at)}</td>
                  <td className="px-5 py-2.5 text-right">
                    {u.id !== user?.id && (
                      <button className={clsx("btn-ghost px-2 py-1 text-xs", u.is_active && "hover:!text-rose-500")} onClick={() => update(() => api.setActive(u.id, !u.is_active))}>
                        {u.is_active ? "Disable" : "Enable"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {list.length === 0 && <p className="px-5 py-6 text-center text-xs text-muted">No matching users</p>}
        </div>
      )}
    </Panel>
  );
}

function Security({ onToast }: { onToast: (t: { msg: string; tone: "error" | "success" }) => void }) {
  const retention = useAsync(() => api.retention());
  const audit = useAsync(() => api.auditLogs(200));
  const [q, setQ] = useState("");
  const [action, setAction] = useState("");
  const actions = useMemo(() => [...new Set((audit.data ?? []).map((a) => a.action))].sort(), [audit.data]);
  const rows = useMemo(() => (audit.data ?? []).filter((a) => (!action || a.action === action) &&
    `${a.user_email ?? ""} ${a.action} ${a.resource_type ?? ""} ${a.ip_address ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())), [audit.data, q, action]);

  const runRetention = async () => {
    try {
      const r = await api.runRetention();
      onToast({ msg: `Retention run: ${r.audit_logs_deleted} audit logs and ${r.conversations_deleted} conversations deleted`, tone: "success" });
      void retention.reload(true);
      void audit.reload(true);
    } catch (e) {
      onToast({ msg: (e as Error).message, tone: "error" });
    }
  };

  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="Data retention" description="Expired records are deleted daily (see docs/DATA_GOVERNANCE.md)."
          actions={<button className="btn-secondary px-2.5 py-1 text-xs" onClick={runRetention}>Run retention now</button>}>
          {retention.data ? (
            <div className="divide-y divide-line">
              <Row k="Audit logs kept for" v={retention.data.audit_log_retention_days ? `${retention.data.audit_log_retention_days} days` : "forever"} />
              <Row k="Conversations kept for" v={retention.data.conversation_retention_days ? `${retention.data.conversation_retention_days} days` : "forever"} hint="after last activity" />
              <Row k="Daily schedule" v={retention.data.scheduled ? <Badge tone="green">Enabled</Badge> : <Badge tone="amber">Not configured</Badge>} />
              <Row k="Last run" v={formatDate(retention.data.last_run)} />
            </div>
          ) : <Skeleton className="h-32" />}
        </Panel>
        <Panel title="Security controls" description="How this deployment protects data">
          <ul className="space-y-2.5 text-[13px] text-fg-2">
            {[
              [KeyRound, "Passwords hashed with bcrypt; sessions use signed JWTs"],
              [Shield, "Role-based access enforced on every API request"],
              [Database, "Private collections isolated per user (tested)"],
              [Activity, "Security-relevant actions written to the audit log"],
            ].map(([Icon, t]) => {
              const I = Icon as typeof Shield;
              return <li key={t as string} className="flex items-start gap-2.5"><I className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />{t as string}</li>;
            })}
          </ul>
        </Panel>
      </div>
      <Panel title="Audit log" description={`Security-relevant actions across the platform (latest ${audit.data?.length ?? 200}).`} bodyClassName="p-0"
        actions={<>
          <select className="input w-auto py-1 sm:text-xs" value={action} onChange={(e) => setAction(e.target.value)} aria-label="Filter by action">
            <option value="">All actions</option>{actions.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
          <input className="input w-40 py-1" placeholder="Filter…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter audit log" />
        </>}>
        <div className="mt-3 max-h-[28rem] overflow-auto border-t border-line">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-surface text-left text-muted shadow-[0_1px_0_var(--line)]">
              <tr><th className="px-5 py-2 font-medium">Time</th><th className="px-3 py-2 font-medium">User</th><th className="px-3 py-2 font-medium">Action</th><th className="px-3 py-2 font-medium">Resource</th><th className="px-5 py-2 font-medium">IP</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((a) => (
                <tr key={a.id} className="hover:bg-surface-2/50">
                  <td className="px-5 py-2 whitespace-nowrap text-muted" title={formatDate(a.created_at)}>{timeAgo(a.created_at)}</td>
                  <td className="px-3 py-2 text-fg-2">{a.user_email ?? "—"}</td>
                  <td className="px-3 py-2"><Badge tone={/delete|disable|fail/.test(a.action) ? "red" : /login|register/.test(a.action) ? "blue" : "neutral"}>{a.action}</Badge></td>
                  <td className="px-3 py-2 font-mono text-muted">{a.resource_type ? `${a.resource_type}:${a.resource_id?.slice(0, 8) ?? ""}` : "—"}</td>
                  <td className="px-5 py-2 font-mono text-muted">{a.ip_address ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {audit.data && rows.length === 0 && <p className="px-5 py-6 text-center text-xs text-muted">No matching entries</p>}
        </div>
      </Panel>
    </>
  );
}

"use client";

/**
 * Shared UI primitives. Everything renders from the semantic tokens in globals.css
 * (bg-surface, border-line, text-fg / text-muted), so light and dark come from one class list.
 */
import clsx from "clsx";
import { AlertCircle, CheckCircle2, Clock, Info, Loader2, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import type { DocumentStatus } from "@/types";
import { AnimatedNumber, EASE_OUT } from "./motion";

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={clsx("animate-spin", className ?? "h-4 w-4")} aria-label="Loading" />;
}

/* ------------------------------------------------------------------------------ layout */

export function PageHeader({ title, description, actions, eyebrow }:
  { title: ReactNode; description?: ReactNode; actions?: ReactNode; eyebrow?: string }) {
  return (
    <motion.header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
      initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE_OUT }}>
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-2">{eyebrow}</div>}
        <h1 className="text-[1.6rem] leading-tight font-semibold tracking-[-0.02em] text-fg">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </motion.header>
  );
}

/** Card with a titled header row. */
export function Panel({ title, description, actions, children, className, bodyClassName }: {
  title?: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string;
}) {
  return (
    <section className={clsx("card flex flex-col", className)}>
      {(title || actions) && (
        <div className="flex items-start justify-between gap-3 px-5 pt-4">
          <div className="min-w-0">
            {title && <h2 className="section-title">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
        </div>
      )}
      <div className={clsx("flex-1", bodyClassName ?? "p-5")}>{children}</div>
    </section>
  );
}

/* ------------------------------------------------------------------------------ data display */

const TONES = {
  brand: "text-brand-500 dark:text-brand-300",
  green: "text-emerald-600 dark:text-emerald-400",
  red: "text-rose-600 dark:text-rose-400",
  amber: "text-amber-600 dark:text-amber-400",
  slate: "text-muted",
};

/** KPI tile: label, big number (counts up), hint and an optional sparkline of real daily values. */
export function StatCard({
  label, value, icon, hint, tone = "slate", format, trend, trendLabel,
}: {
  label: string; value: ReactNode | number; icon: ReactNode; hint?: ReactNode; tone?: keyof typeof TONES;
  format?: (n: number) => string; trend?: number[]; trendLabel?: string;
}) {
  return (
    <div className="card group relative flex h-full flex-col overflow-hidden p-4">
      <div className="flex items-center gap-2 text-xs font-medium text-muted">
        <span className={clsx("[&>svg]:h-3.5 [&>svg]:w-3.5", TONES[tone])}>{icon}</span>
        {label}
      </div>
      <div className="mt-3 flex items-end justify-between gap-3">
        <div className="text-[1.75rem] leading-none font-semibold tracking-[-0.02em] text-fg tabular-nums">
          {typeof value === "number" ? <AnimatedNumber value={value} format={format} /> : value}
        </div>
        {trend && trend.some((v) => v > 0) && <Sparkline values={trend} label={trendLabel ?? `${label}, last ${trend.length} days`} />}
      </div>
      {hint && <div className="mt-2 text-xs text-muted">{hint}</div>}
    </div>
  );
}

/** Tiny inline trend line (no axes). Values are real per-day counts supplied by the caller. */
export function Sparkline({ values, label }: { values: number[]; label: string }) {
  const id = useId().replace(/:/g, "");
  const w = 84, h = 28, max = Math.max(1, ...values);
  const pts = values.map((v, i) => [(i / Math.max(1, values.length - 1)) * w, h - 2 - (v / max) * (h - 6)] as const);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} className="shrink-0 overflow-visible text-series-1">
      <defs>
        <linearGradient id={`sp-${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.25" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L${w},${h} L0,${h} Z`} fill={`url(#sp-${id})`} />
      <motion.path d={d} fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1, ease: EASE_OUT }} />
      <circle cx={pts.at(-1)![0]} cy={pts.at(-1)![1]} r={2.5} fill="currentColor" />
    </svg>
  );
}

/** Horizontal 0..1 score bar with the value printed beside it (text never relies on colour alone). */
export function Meter({ value, label, className, digits = 2 }: { value: number | null | undefined; label?: string; className?: string; digits?: number }) {
  if (value == null) return <span className="text-xs text-faint">—</span>;
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <span className={clsx("inline-flex items-center gap-2", className)} title={label}>
      <span className="relative h-1.5 w-16 overflow-hidden rounded-full bg-surface-3">
        <motion.span className="absolute inset-y-0 left-0 rounded-full bg-series-1"
          initial={{ width: 0 }} animate={{ width: `${Math.max(3, pct)}%` }} transition={{ duration: 0.7, ease: EASE_OUT }} />
      </span>
      <span className="font-mono text-[11px] text-fg-2 tabular-nums">{value.toFixed(digits)}</span>
    </span>
  );
}

export function Badge({ children, tone = "neutral", className }: { children: ReactNode; tone?: "neutral" | "brand" | "green" | "amber" | "red" | "blue"; className?: string }) {
  const tones = {
    neutral: "border-line-strong bg-surface-2 text-fg-2",
    brand: "border-brand-500/25 bg-brand-500/10 text-brand-600 dark:text-brand-300",
    green: "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    amber: "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    red: "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    blue: "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  };
  return (
    <span className={clsx("inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap", tones[tone], className)}>
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: DocumentStatus | string }) {
  const map: Record<string, { tone: "green" | "blue" | "amber" | "red"; icon: ReactNode; label: string }> = {
    completed: { tone: "green", icon: <CheckCircle2 className="h-3 w-3" />, label: "Ready" },
    processing: { tone: "blue", icon: <LiveDot className="bg-sky-500" />, label: "Processing" },
    pending: { tone: "amber", icon: <Clock className="h-3 w-3" />, label: "Queued" },
    failed: { tone: "red", icon: <AlertCircle className="h-3 w-3" />, label: "Failed" },
    running: { tone: "blue", icon: <LiveDot className="bg-sky-500" />, label: "Running" },
  };
  const s = map[status] ?? map.pending;
  return <Badge tone={s.tone}>{s.icon}{s.label}</Badge>;
}

export function LiveDot({ className }: { className?: string }) {
  return (
    <span className="relative inline-flex h-1.5 w-1.5">
      <span className={clsx("absolute inset-0 rounded-full animate-pulse-ring", className)} />
      <span className={clsx("relative inline-flex h-1.5 w-1.5 rounded-full", className)} />
    </span>
  );
}

const FILE_COLORS: Record<string, string> = {
  pdf: "text-rose-500 dark:text-rose-400",
  docx: "text-sky-600 dark:text-sky-400",
  pptx: "text-orange-500 dark:text-orange-400",
  xlsx: "text-emerald-600 dark:text-emerald-400",
  csv: "text-teal-600 dark:text-teal-400",
  md: "text-violet-500 dark:text-violet-400",
  markdown: "text-violet-500 dark:text-violet-400",
  txt: "text-muted",
};

/** File-type tile: a folded page with the extension printed on it (colour is secondary to the label). */
export function FileTypeIcon({ type, size = "md" }: { type: string; size?: "sm" | "md" }) {
  const box = size === "sm" ? "h-7 w-6 text-[7px]" : "h-9 w-8 text-[8px]";
  return (
    <span className={clsx("relative inline-flex shrink-0 items-end justify-center rounded-[5px] border border-line-strong bg-surface-2 pb-1 font-mono font-bold tracking-wide uppercase", box, FILE_COLORS[type] ?? FILE_COLORS.txt)}>
      <span className="absolute top-[-1px] right-[-1px] h-2 w-2 rounded-bl-[3px] border-b border-l border-line-strong bg-bg" />
      {type.slice(0, 4)}
    </span>
  );
}

/* ------------------------------------------------------------------------------ navigation */

/** Underlined tabs with a sliding indicator. Fully keyboard accessible (arrow keys move focus). */
export function Tabs<T extends string>({ tabs, value, onChange, id, className }: {
  tabs: { value: T; label: ReactNode; count?: number }[]; value: T; onChange: (v: T) => void; id: string; className?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  return (
    <div role="tablist" className={clsx("flex gap-1 overflow-x-auto border-b border-line", className)}
      onKeyDown={(e) => {
        const i = tabs.findIndex((t) => t.value === value);
        const next = e.key === "ArrowRight" ? (i + 1) % tabs.length : e.key === "ArrowLeft" ? (i - 1 + tabs.length) % tabs.length : -1;
        if (next >= 0) { onChange(tabs[next].value); refs.current[next]?.focus(); }
      }}>
      {tabs.map((t, i) => (
        <button key={t.value} ref={(el) => { refs.current[i] = el; }} role="tab" aria-selected={value === t.value}
          tabIndex={value === t.value ? 0 : -1} onClick={() => onChange(t.value)}
          className={clsx("relative flex items-center gap-1.5 px-3 pt-2 pb-2.5 text-[13px] font-medium whitespace-nowrap transition-colors",
            value === t.value ? "text-fg" : "text-muted hover:text-fg-2")}>
          {t.label}
          {t.count != null && <span className="rounded bg-surface-3 px-1.5 font-mono text-[10px] text-muted tabular-nums">{t.count}</span>}
          {value === t.value && (
            <motion.span layoutId={`tab-${id}`} className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-fg"
              transition={{ type: "spring", stiffness: 500, damping: 40 }} />
          )}
        </button>
      ))}
    </div>
  );
}

/** Pill segmented control (single choice). */
export function Segmented<T extends string>({ options, value, onChange, id, label }: {
  options: { value: T; label: ReactNode; title?: string }[]; value: T; onChange: (v: T) => void; id: string; label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-[var(--radius-control)] border border-line bg-surface-2 p-0.5">
      {options.map((o) => (
        <button key={o.value} role="radio" aria-checked={value === o.value} title={o.title} onClick={() => onChange(o.value)}
          className={clsx("relative rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors",
            value === o.value ? "text-fg" : "text-muted hover:text-fg-2")}>
          {value === o.value && (
            <motion.span layoutId={`seg-${id}`} className="absolute inset-0 rounded-[6px] border border-line-strong bg-surface shadow-[var(--shadow-xs)]"
              transition={{ type: "spring", stiffness: 500, damping: 40 }} />
          )}
          <span className="relative flex items-center gap-1.5">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------------------ overlays */

export function Modal({
  open, onClose, title, children, size = "md", footer, description,
}: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; size?: "md" | "lg" | "xl"; footer?: ReactNode; description?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  const widths = { md: "max-w-lg", lg: "max-w-3xl", xl: "max-w-6xl" };
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true">
          <motion.div className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" onClick={onClose}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} />
          <motion.div className={clsx("relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-[var(--radius-overlay)] bg-surface shadow-[var(--shadow-overlay)] sm:rounded-[var(--radius-overlay)]", widths[size])}
            initial={{ opacity: 0, y: 12, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.99 }} transition={{ duration: 0.22, ease: EASE_OUT }}>
            <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-3.5">
              <div className="min-w-0">
                <h2 className="truncate text-[15px] font-semibold tracking-tight text-fg">{title}</h2>
                {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
              </div>
              <button className="btn-icon -mr-2" onClick={onClose} aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
            {footer && <div className="flex justify-end gap-2 border-t border-line bg-surface-2/50 px-5 py-3">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/** Right-hand slide-over panel for detail views. */
export function Drawer({ open, onClose, title, description, children, footer }: {
  open: boolean; onClose: () => void; title: ReactNode; description?: ReactNode; children: ReactNode; footer?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true">
          <motion.div className="absolute inset-0 bg-black/45" onClick={onClose}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} />
          <motion.aside className="absolute inset-y-0 right-0 flex w-full max-w-xl flex-col border-l border-line bg-surface shadow-[var(--shadow-overlay)]"
            initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ duration: 0.3, ease: EASE_OUT }}>
            <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
              <div className="min-w-0">
                <h2 className="truncate text-[15px] font-semibold tracking-tight">{title}</h2>
                {description && <div className="mt-0.5 text-xs text-muted">{description}</div>}
              </div>
              <button className="btn-icon -mr-2" onClick={onClose} aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
            {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

export function EmptyState({ icon, title, description, action }: { icon: ReactNode; title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <motion.div className="flex flex-col items-center justify-center px-6 py-14 text-center"
      initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE_OUT }}>
      <div className="relative mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-line-strong bg-surface-2 text-muted shadow-[var(--shadow-xs)] [&>svg]:h-5 [&>svg]:w-5">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-fg">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-[13px] text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </motion.div>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} role="alert"
      className="mb-4 flex items-start gap-3 rounded-[var(--radius-control)] border border-rose-500/25 bg-rose-500/[0.07] px-3.5 py-2.5 text-[13px] text-rose-700 dark:text-rose-300">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="flex-1">{message}</span>
      {onRetry && <button className="font-medium underline underline-offset-2" onClick={onRetry}>Retry</button>}
    </motion.div>
  );
}

export function Callout({ children, tone = "info", icon }: { children: ReactNode; tone?: "info" | "warning"; icon?: ReactNode }) {
  return (
    <div className={clsx("flex items-start gap-2.5 rounded-[var(--radius-control)] border px-3.5 py-2.5 text-[13px]",
      tone === "warning" ? "border-amber-500/25 bg-amber-500/[0.07] text-amber-800 dark:text-amber-200" : "border-line bg-surface-2 text-fg-2")}>
      <span className="mt-0.5 shrink-0 [&>svg]:h-4 [&>svg]:w-4">{icon ?? <Info />}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function Toast({ message, tone = "info", onClose }: { message: string; tone?: "info" | "error" | "success"; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, 4500);
    return () => clearTimeout(t);
  }, [onClose]);
  return (
    <motion.div className="fixed right-4 bottom-4 left-4 z-[60] flex items-start gap-2.5 rounded-[var(--radius-card)] border border-line-strong bg-surface px-4 py-3 text-[13px] text-fg shadow-[var(--shadow-pop)] sm:left-auto sm:max-w-sm"
      role="status" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE_OUT }}>
      {tone === "success" && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />}
      {tone === "error" && <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />}
      {tone === "info" && <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-400" />}
      <span className="flex-1">{message}</span>
      <button className="-mr-1 text-muted hover:text-fg" onClick={onClose} aria-label="Dismiss"><X className="h-3.5 w-3.5" /></button>
    </motion.div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx("skeleton", className)} />;
}

export function ConfirmDialog({
  open, title, message, confirmLabel = "Delete", onConfirm, onCancel, busy,
}: { open: boolean; title: string; message: string; confirmLabel?: string; onConfirm: () => void; onCancel: () => void; busy?: boolean }) {
  return (
    <Modal open={open} onClose={onCancel} title={title}
      footer={<>
        <button className="btn-secondary" onClick={onCancel}>Cancel</button>
        <button className="btn-danger" onClick={onConfirm} disabled={busy}>{busy && <Spinner />}{confirmLabel}</button>
      </>}>
      <p className="text-sm text-fg-2">{message}</p>
    </Modal>
  );
}

/** Small "(i)" with an explanation in the native tooltip and for screen readers. */
export function InfoTip({ text }: { text: string }) {
  return (
    <span className="inline-flex cursor-help text-faint hover:text-muted" title={text} aria-label={text} role="img">
      <Info className="h-3.5 w-3.5" />
    </span>
  );
}

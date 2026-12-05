"use client";

/**
 * Chart conventions shared by every Recharts chart.
 *
 * Series colours are categorical slots 1-3 of a palette validated for colour-vision deficiency on
 * both the light and the dark surface (adjacent CVD ΔE ≥ 9.2, normal-vision ΔE ≥ 26). Charts never use
 * more than three hues: more series fold into tables or small multiples. Text always uses ink tokens,
 * never the series colour, and every chart with ≥ 2 series has a legend.
 */
import type { ReactNode } from "react";

export const SERIES = ["var(--series-1)", "var(--series-2)", "var(--series-3)"] as const;
export const INK = { muted: "var(--muted)", faint: "var(--faint)", grid: "var(--line)" };

/** Shared axis props: recessive ink, no axis lines, small ticks. */
export const axis = {
  stroke: "var(--line-strong)",
  tick: { fill: "var(--muted)", fontSize: 11 },
  tickLine: false,
  axisLine: false,
} as const;

export const grid = { stroke: "var(--line)", vertical: false } as const;

type TooltipEntry = { name?: ReactNode; value?: unknown; color?: string; dataKey?: unknown; payload?: Record<string, unknown> };

/** Tooltip body rendered with design tokens (pass as <Tooltip content={<ChartTooltip />} />). */
export function ChartTooltip({ active, payload, label, labelFormatter, valueFormatter }: {
  active?: boolean; payload?: TooltipEntry[]; label?: ReactNode;
  labelFormatter?: (l: ReactNode) => ReactNode; valueFormatter?: (v: number) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-36 rounded-lg border border-line-strong bg-surface px-3 py-2 text-xs shadow-[var(--shadow-pop)]">
      {label != null && <div className="mb-1.5 font-medium text-fg">{labelFormatter ? labelFormatter(label) : label}</div>}
      <ul className="space-y-1">
        {payload.map((p, i) => (
          <li key={i} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted">
              <span className="h-2 w-2 rounded-[2px]" style={{ background: p.color }} />{p.name}
            </span>
            <span className="font-mono text-fg tabular-nums">
              {typeof p.value === "number" ? (valueFormatter ? valueFormatter(p.value) : p.value.toLocaleString()) : String(p.value ?? "—")}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Legend row rendered as HTML (keeps text in ink tokens; swatch carries identity). */
export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
      {items.map((it) => (
        <li key={it.label} className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-[2px]" style={{ background: it.color }} />{it.label}
        </li>
      ))}
    </ul>
  );
}

export const shortDate = (d: unknown) => {
  const s = String(d);
  const dt = new Date(`${s}T00:00:00`);
  return Number.isNaN(dt.getTime()) ? s : dt.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

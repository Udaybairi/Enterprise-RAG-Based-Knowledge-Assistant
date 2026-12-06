"use client";

import clsx from "clsx";
import {
  BarChart3, FileText, FolderKanban, LayoutDashboard, LogOut, Menu, MessageSquare, Monitor, Moon, Search, Settings, Sun, X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";
import { HEALTH_LABEL, useHealth } from "@/hooks/useHealth";
import { useTheme, type Theme } from "@/hooks/useTheme";
import { CommandMenu } from "./CommandMenu";
import { Logo } from "./Logo";
import { EASE_OUT } from "./motion";

const NAV: { group: string; items: { href: string; label: string; icon: typeof LayoutDashboard }[] }[] = [
  {
    group: "Workspace",
    items: [
      { href: "/", label: "Dashboard", icon: LayoutDashboard },
      { href: "/chat", label: "AI Assistant", icon: MessageSquare },
      { href: "/documents", label: "Documents", icon: FileText },
      { href: "/collections", label: "Collections", icon: FolderKanban },
    ],
  },
  {
    group: "Quality & admin",
    items: [
      { href: "/evaluation", label: "Evaluation", icon: BarChart3 },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

function ThemeSwitch({ id }: { id: string }) {
  const { theme, setTheme } = useTheme();
  const opts: { v: Theme; icon: ReactNode; label: string }[] = [
    { v: "light", icon: <Sun className="h-3.5 w-3.5" />, label: "Light" },
    { v: "system", icon: <Monitor className="h-3.5 w-3.5" />, label: "System" },
    { v: "dark", icon: <Moon className="h-3.5 w-3.5" />, label: "Dark" },
  ];
  return (
    <div className="flex rounded-[var(--radius-control)] border border-line bg-surface-2 p-0.5" role="radiogroup" aria-label="Theme">
      {opts.map((o) => (
        <button key={o.v} role="radio" aria-checked={theme === o.v} title={o.label} onClick={() => setTheme(o.v)}
          className={clsx("relative z-10 flex flex-1 items-center justify-center rounded-[6px] py-1 transition-colors",
            theme === o.v ? "text-fg" : "text-muted hover:text-fg-2")}>
          {theme === o.v && (
            <motion.span layoutId={`theme-pill-${id}`} className="absolute inset-0 -z-10 rounded-[6px] border border-line-strong bg-surface shadow-[var(--shadow-xs)]"
              transition={{ type: "spring", stiffness: 500, damping: 40 }} />
          )}
          {o.icon}
        </button>
      ))}
    </div>
  );
}

function StatusLine() {
  const health = useHealth();
  const dot = { checking: "bg-faint", ok: "bg-emerald-500", degraded: "bg-amber-500", offline: "bg-rose-500" }[health];
  return (
    <div className="flex items-center gap-2 px-2 text-[11px] text-muted" role="status" title="Database and vector store readiness (checked every minute)">
      <span className="relative inline-flex h-1.5 w-1.5">
        {health === "ok" && <span className={clsx("absolute inset-0 rounded-full animate-pulse-ring", dot)} />}
        <span className={clsx("relative h-1.5 w-1.5 rounded-full", dot)} />
      </span>
      {HEALTH_LABEL[health]}
    </div>
  );
}

function Sidebar({ id, onNavigate, onSearch }: { id: string; onNavigate?: () => void; onSearch: () => void }) {
  const { user, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  if (!user) return null;
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-4 pt-4 pb-3">
        <Logo />
        <div className="min-w-0 leading-tight">
          <div className="truncate text-[13px] font-semibold tracking-tight text-fg">Knowledge Assistant</div>
          <div className="text-[11px] text-muted">Enterprise RAG</div>
        </div>
      </div>
      <div className="px-3 pb-2">
        <button onClick={onSearch} className="flex w-full items-center gap-2 rounded-[var(--radius-control)] border border-line bg-surface-2/60 px-2.5 py-1.5 text-[13px] text-muted transition-colors hover:border-line-strong hover:text-fg-2">
          <Search className="h-3.5 w-3.5" /><span className="flex-1 text-left">Search…</span>
          <span className="kbd">⌘K</span>
        </button>
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 pt-3" aria-label="Main">
        {NAV.map((g) => (
          <div key={g.group}>
            <div className="px-2 pb-1.5 text-[11px] font-medium text-faint">{g.group}</div>
            <div className="space-y-px">
              {g.items.map(({ href, label, icon: Icon }) => {
                const active = isActive(href);
                return (
                  <Link key={href} href={href} onClick={onNavigate} aria-current={active ? "page" : undefined}
                    className={clsx("group relative flex items-center gap-2.5 rounded-[var(--radius-control)] px-2 py-1.5 text-[13px] font-medium transition-colors",
                      active ? "text-fg" : "text-muted hover:bg-surface-2 hover:text-fg-2")}>
                    {active && (
                      <motion.span layoutId={`nav-pill-${id}`} className="absolute inset-0 rounded-[var(--radius-control)] border border-line bg-surface-3"
                        transition={{ type: "spring", stiffness: 500, damping: 40 }} />
                    )}
                    <Icon className={clsx("relative h-4 w-4", active ? "text-brand-500 dark:text-brand-300" : "")} />
                    <span className="relative">{label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
      <div className="space-y-3 border-t border-line p-3">
        <StatusLine />
        <ThemeSwitch id={id} />
        <div className="flex items-center gap-2.5 rounded-[var(--radius-control)] px-1.5 py-1">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-3 text-[11px] font-semibold text-fg-2 uppercase ring-1 ring-line-strong">
            {(user.full_name || user.email).slice(0, 2)}
          </div>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-[13px] font-medium text-fg">{user.full_name || user.email}</div>
            <div className="text-[11px] text-muted capitalize">{user.role}</div>
          </div>
          <button className="btn-icon h-7 w-7" title="Sign out" aria-label="Sign out"
            onClick={() => { logout(); router.replace("/login"); }}>
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  // The mobile menu remembers the path it was opened on, so navigating closes it automatically.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const setOpen = (v: boolean) => setOpenOn(v ? pathname : null);
  const [cmd, setCmd] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [loading, user, router, pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmd((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (loading || !user) {
    return (
      <div className="flex h-screen items-center justify-center">
        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="relative">
          <span className="absolute inset-0 rounded-xl bg-brand-500/40 animate-pulse-ring" />
          <Logo size="lg" />
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden">
      <aside className="hidden w-[248px] shrink-0 border-r border-line bg-surface/60 lg:block">
        <Sidebar id="desktop" onSearch={() => setCmd(true)} />
      </aside>

      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <motion.div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
            <motion.aside className="absolute inset-y-0 left-0 w-72 border-r border-line bg-surface shadow-[var(--shadow-overlay)]"
              initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ duration: 0.3, ease: EASE_OUT }}>
              <button className="btn-icon absolute top-4 right-3" onClick={() => setOpen(false)} aria-label="Close menu">
                <X className="h-4 w-4" />
              </button>
              <Sidebar id="mobile" onNavigate={() => setOpen(false)} onSearch={() => { setOpen(false); setCmd(true); }} />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glass flex items-center gap-2.5 border-b px-3 py-2.5 lg:hidden">
          <button className="btn-icon" onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <Logo size="sm" />
          <span className="flex-1 text-[13px] font-semibold tracking-tight">Knowledge Assistant</span>
          <button className="btn-icon" onClick={() => setCmd(true)} aria-label="Search"><Search className="h-4 w-4" /></button>
        </header>
        <main className="relative min-h-0 flex-1 overflow-y-auto">
          <div aria-hidden className="page-backdrop pointer-events-none absolute inset-x-0 top-0 h-[380px]" />
          <div className="relative h-full">{children}</div>
        </main>
      </div>
      <CommandMenu open={cmd} onClose={() => setCmd(false)} />
    </div>
  );
}

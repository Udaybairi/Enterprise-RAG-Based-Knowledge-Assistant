"use client";

/** ⌘K / Ctrl+K command palette: jump to pages, start a chat, switch theme, sign out. */
import clsx from "clsx";
import {
  BarChart3, CornerDownLeft, FileText, FolderKanban, LayoutDashboard, LogOut, MessageSquare, MessageSquarePlus,
  Monitor, Moon, Search, Settings, Sun,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useTheme } from "@/hooks/useTheme";
import { EASE_OUT } from "./motion";

interface Command { id: string; group: string; label: string; icon: ReactNode; hint?: string; run: () => void }

export function CommandMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { logout } = useAuth();
  const { setTheme } = useTheme();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const commands = useMemo<Command[]>(() => {
    const go = (href: string) => () => router.push(href);
    return [
      { id: "new-chat", group: "Actions", label: "Ask a new question", icon: <MessageSquarePlus />, run: go("/chat") },
      { id: "upload", group: "Actions", label: "Upload documents", icon: <FileText />, run: go("/documents") },
      { id: "dash", group: "Go to", label: "Dashboard", icon: <LayoutDashboard />, run: go("/") },
      { id: "chat", group: "Go to", label: "AI Assistant", icon: <MessageSquare />, run: go("/chat") },
      { id: "docs", group: "Go to", label: "Documents", icon: <FileText />, run: go("/documents") },
      { id: "cols", group: "Go to", label: "Collections", icon: <FolderKanban />, run: go("/collections") },
      { id: "eval", group: "Go to", label: "Evaluation", icon: <BarChart3 />, run: go("/evaluation") },
      { id: "settings", group: "Go to", label: "Settings", icon: <Settings />, run: go("/settings") },
      { id: "dark", group: "Theme", label: "Use dark theme", icon: <Moon />, run: () => setTheme("dark") },
      { id: "light", group: "Theme", label: "Use light theme", icon: <Sun />, run: () => setTheme("light") },
      { id: "system", group: "Theme", label: "Match system theme", icon: <Monitor />, run: () => setTheme("system") },
      { id: "logout", group: "Account", label: "Sign out", icon: <LogOut />, run: () => { logout(); router.replace("/login"); } },
    ];
  }, [router, setTheme, logout]);

  const results = commands.filter((c) => c.label.toLowerCase().includes(q.trim().toLowerCase()));
  const groups = [...new Set(results.map((c) => c.group))];

  useEffect(() => {
    if (!open) return;
    const t = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(t);
  }, [open]);

  const close = () => { setQ(""); setActive(0); onClose(); };
  const exec = (c: Command | undefined) => { if (!c) return; close(); c.run(); };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-start justify-center px-4 pt-[14vh]" role="dialog" aria-modal="true" aria-label="Command menu">
          <motion.div className="absolute inset-0 bg-black/50" onClick={close}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} />
          <motion.div className="relative w-full max-w-lg overflow-hidden rounded-[var(--radius-overlay)] bg-surface shadow-[var(--shadow-overlay)]"
            initial={{ opacity: 0, scale: 0.98, y: -6 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.18, ease: EASE_OUT }}>
            <div className="flex items-center gap-2.5 border-b border-line px-4">
              <Search className="h-4 w-4 text-muted" />
              <input ref={inputRef} value={q} placeholder="Type a command or search…" aria-label="Command"
                className="h-12 w-full bg-transparent text-base text-fg placeholder:text-faint focus:outline-none sm:text-sm"
                onChange={(e) => { setQ(e.target.value); setActive(0); }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") close();
                  if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(results.length - 1, a + 1)); }
                  if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
                  if (e.key === "Enter") { e.preventDefault(); exec(results[active]); }
                }} />
              <span className="kbd">esc</span>
            </div>
            <div className="max-h-80 overflow-y-auto p-1.5">
              {results.length === 0 && <p className="px-3 py-8 text-center text-sm text-muted">No matching commands</p>}
              {groups.map((g) => (
                <div key={g} className="py-1">
                  <div className="px-2.5 pt-1 pb-1.5 text-[11px] font-medium text-faint">{g}</div>
                  {results.filter((c) => c.group === g).map((c) => {
                    const i = results.indexOf(c);
                    return (
                      <button key={c.id} onMouseMove={() => setActive(i)} onClick={() => exec(c)}
                        className={clsx("flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left text-[13px] transition-colors [&>svg]:h-4 [&>svg]:w-4",
                          i === active ? "bg-surface-3 text-fg" : "text-fg-2")}>
                        {c.icon}<span className="flex-1">{c.label}</span>
                        {i === active && <CornerDownLeft className="!h-3.5 !w-3.5 text-muted" />}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

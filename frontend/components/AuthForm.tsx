"use client";

import clsx from "clsx";
import { ArrowRight, Check, Eye, EyeOff, FileSearch, Lock, Quote, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type KeyboardEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useAuth } from "@/hooks/useAuth";
import { HeroDemo } from "./HeroDemo";
import { Logo } from "./Logo";
import { EASE_OUT, FadeIn } from "./motion";
import { Spinner } from "./ui";

const PILLARS = [
  { icon: Quote, title: "Cited answers", text: "Every claim links to the document, page and passage." },
  { icon: FileSearch, title: "Hybrid retrieval", text: "Vector and keyword search, fused and reranked." },
  { icon: ShieldCheck, title: "Role-based access", text: "Private and organisation-wide collections." },
];

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const { login, register, user } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const nextPath = () => {
    const n = new URLSearchParams(window.location.search).get("next");
    return n && n.startsWith("/") && !n.startsWith("//") ? n : "/";
  };

  useEffect(() => {
    if (user) router.replace(nextPath());
  }, [user, router]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "login") await login(email, password);
      else await register(email, password, name);
      router.replace(nextPath());
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState?.("CapsLock") ?? false);
  // Mirrors the server's password policy (8+ characters, at least one letter and one digit).
  const rules = [
    { ok: password.length >= 8, label: "8+ characters" },
    { ok: /[A-Za-z]/.test(password), label: "A letter" },
    { ok: /\d/.test(password), label: "A digit" },
  ];

  return (
    <div className="flex min-h-screen bg-bg">
      {/* left: brand story + live product demo */}
      <div className="relative hidden w-[52%] overflow-hidden border-r border-line bg-[#060608] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute -top-40 left-1/4 h-[36rem] w-[36rem] rounded-full bg-brand-600/25 blur-[140px] animate-aurora" />
          <div className="absolute right-[-10rem] bottom-[-12rem] h-[30rem] w-[30rem] rounded-full bg-sky-500/10 blur-[140px] animate-aurora [animation-delay:-9s]" />
          <div className="absolute inset-0 bg-[radial-gradient(rgb(255_255_255/0.07)_1px,transparent_1px)] bg-[size:22px_22px] [mask-image:radial-gradient(ellipse_at_40%_40%,black_20%,transparent_70%)]" />
        </div>
        <FadeIn className="relative flex items-center gap-2.5">
          <Logo />
          <span className="text-[15px] font-semibold tracking-tight">Knowledge Assistant</span>
        </FadeIn>
        <div className="relative flex flex-col gap-10">
          <FadeIn delay={0.08} className="max-w-xl">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[11px] tracking-wide text-white/60 uppercase">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />Retrieval-augmented generation
            </div>
            <h2 className="text-[2.6rem] leading-[1.05] font-semibold tracking-[-0.03em]">
              Answers from your documents.
              <span className="block text-white/45">With sources you can check.</span>
            </h2>
          </FadeIn>
          <FadeIn delay={0.2} className="[@media(max-height:760px)]:hidden">
            <HeroDemo />
          </FadeIn>
        </div>
        <FadeIn delay={0.3} className="relative grid grid-cols-3 gap-6 border-t border-white/[0.08] pt-6 [@media(max-height:860px)]:hidden">
          {PILLARS.map(({ icon: Icon, title, text }) => (
            <div key={title}>
              <Icon className="h-4 w-4 text-white/55" />
              <div className="mt-2 text-[13px] font-medium">{title}</div>
              <p className="mt-0.5 text-xs leading-relaxed text-white/45">{text}</p>
            </div>
          ))}
        </FadeIn>
      </div>

      {/* right: form */}
      <div className="relative flex flex-1 items-center justify-center px-6 py-12">
        <div aria-hidden className="page-backdrop pointer-events-none absolute inset-0" />
        <motion.form onSubmit={submit} className="relative w-full max-w-[360px]" noValidate={false}
          initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE_OUT }}>
          <div className="mb-8 lg:hidden"><Logo size="lg" /></div>
          <h1 className="text-[1.6rem] font-semibold tracking-[-0.02em] text-fg">{mode === "login" ? "Sign in" : "Create your account"}</h1>
          <p className="mt-1.5 text-sm text-muted">
            {mode === "login" ? "Sign in to your knowledge workspace." : "Start asking questions about your documents."}
          </p>

          <AnimatePresence>
            {error && (
              <motion.div className="mt-6 overflow-hidden rounded-[var(--radius-control)] border border-rose-500/25 bg-rose-500/[0.08] px-3.5 py-2.5 text-[13px] text-rose-700 dark:text-rose-300"
                role="alert" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto", x: [0, -5, 5, -2, 2, 0] }}
                exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.35 }}>
                {error}
              </motion.div>
            )}
          </AnimatePresence>

          <div className="mt-6 space-y-4">
            {mode === "register" && (
              <div>
                <label className="label" htmlFor="name">Full name</label>
                <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Ada Lovelace" />
              </div>
            )}
            <div>
              <label className="label" htmlFor="email">Work email</label>
              <input id="email" type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)}
                autoComplete="email" placeholder="you@company.com" />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <div className="relative">
                <input id="password" type={show ? "text" : "password"} required minLength={mode === "register" ? 8 : 1}
                  className="input pr-10" value={password} onChange={(e) => setPassword(e.target.value)} onKeyUp={onKey} onKeyDown={onKey}
                  autoComplete={mode === "login" ? "current-password" : "new-password"} aria-describedby="pw-help" />
                <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}
                  className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted transition-colors hover:text-fg">
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <div id="pw-help" className="mt-2 min-h-4 text-xs">
                {caps && <p className="text-amber-600 dark:text-amber-400">Caps Lock is on</p>}
                {mode === "register" && (
                  <ul className="flex flex-wrap gap-x-3 gap-y-1" aria-label="Password requirements">
                    {rules.map((r) => (
                      <li key={r.label} className={clsx("flex items-center gap-1 transition-colors", r.ok ? "text-emerald-600 dark:text-emerald-400" : "text-muted")}>
                        <Check className={clsx("h-3 w-3 transition-opacity", r.ok ? "opacity-100" : "opacity-30")} />{r.label}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>

          <button className="btn-primary group mt-6 w-full py-2.5 text-sm" disabled={busy}>
            {busy && <Spinner />}
            {mode === "login" ? "Sign in" : "Create account"}
            {!busy && <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />}
          </button>

          <p className="mt-6 text-center text-[13px] text-muted">
            {mode === "login" ? (
              <>No account? <Link className="font-medium text-fg underline-offset-4 hover:underline" href="/register">Create one</Link></>
            ) : (
              <>Already registered? <Link className="font-medium text-fg underline-offset-4 hover:underline" href="/login">Sign in</Link></>
            )}
          </p>
          <p className="mt-10 flex items-center justify-center gap-1.5 text-[11px] text-faint">
            <Lock className="h-3 w-3" />Passwords are hashed with bcrypt; API keys never reach the browser.
          </p>
        </motion.form>
      </div>
    </div>
  );
}

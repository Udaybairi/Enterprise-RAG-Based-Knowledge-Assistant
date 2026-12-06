"use client";

import clsx from "clsx";
import {
  ArrowUp, BookOpenCheck, Check, History, Layers, MessageSquarePlus, MessagesSquare, Pencil, Quote, RotateCcw, Search,
  ShieldCheck, SlidersHorizontal, Square, Trash2, X,
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { ChatMessageView } from "@/components/ChatMessage";
import { DocumentViewer, type ViewerTarget } from "@/components/DocumentViewer";
import { AnimatePresence, motion } from "motion/react";
import { EASE_OUT, Stagger, StaggerItem } from "@/components/motion";
import { ConfirmDialog, ErrorBanner, Skeleton } from "@/components/ui";
import { useAsync } from "@/hooks/useAsync";
import { api, timeAgo } from "@/services/api";
import type { ChatMessage, Citation, Collection, ConversationSummary, RetrievalOptions } from "@/types";

const tmpId = () => `tmp-${Math.random().toString(36).slice(2)}`;

/** Bucket conversations by last activity, like a mail client. */
function groupByDate(items: ConversationSummary[]) {
  const day = 86_400_000;
  const startToday = new Date(); startToday.setHours(0, 0, 0, 0);
  const groups: { label: string; items: ConversationSummary[] }[] = [
    { label: "Today", items: [] }, { label: "Yesterday", items: [] }, { label: "Previous 7 days", items: [] }, { label: "Older", items: [] },
  ];
  for (const c of items) {
    const s = c.updated_at;
    const t = new Date(s.endsWith("Z") || s.includes("+") ? s : `${s}Z`).getTime();
    const diff = startToday.getTime() - t;
    groups[diff <= 0 ? 0 : diff <= day ? 1 : diff <= 7 * day ? 2 : 3].items.push(c);
  }
  return groups.filter((g) => g.items.length);
}

export default function ChatPage() {
  const history = useAsync(() => api.history());
  const collections = useAsync(() => api.collections());
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  // `?collection=<id>` (from the Collections page) pre-selects a collection. The page only renders on
  // the client after authentication, so reading the URL in the initializer cannot cause a hydration mismatch.
  const [selected, setSelected] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    const c = new URLSearchParams(window.location.search).get("collection");
    return c ? [c] : [];
  });
  const [options, setOptions] = useState<RetrievalOptions>({ strategy: "hybrid", top_k: 6, reranker: "lexical", use_query_rewriting: true, multi_query: true });
  const [showOptions, setShowOptions] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [loadingConv, setLoadingConv] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewer, setViewer] = useState<ViewerTarget | null>(null);
  const [toDelete, setToDelete] = useState<ConversationSummary | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    api.suggestions(selected).then(setSuggestions).catch(() => setSuggestions([]));
  }, [selected]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: streaming ? "auto" : "smooth", block: "end" });
  }, [messages, streaming]);

  // auto-grow the composer up to its max height
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [input]);

  const openConversation = useCallback(async (id: string) => {
    abortRef.current?.abort();
    setLoadingConv(true);
    setError(null);
    setShowHistory(false);
    try {
      const c = await api.conversation(id);
      setConversationId(c.id);
      setMessages(c.messages);
      setSelected(c.collection_ids ?? []);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoadingConv(false);
    }
  }, []);

  const newChat = () => {
    abortRef.current?.abort();
    setConversationId(null);
    setMessages([]);
    setError(null);
    setShowHistory(false);
    textareaRef.current?.focus();
  };

  const send = async (text: string, regenerate = false) => {
    const question = text.trim();
    if (!question || streaming) return;
    setError(null);
    const assistantId = tmpId();
    const pending: ChatMessage = { id: assistantId, role: "assistant", content: "", citations: [], meta: {}, feedback: 0, created_at: new Date().toISOString(), pending: true, status: "Understanding the question…", stages: ["query"] };
    setMessages((prev) => {
      let base = prev;
      if (regenerate) {
        while (base.length && base[base.length - 1].role === "assistant") base = base.slice(0, -1);
      } else {
        base = [...base, { id: tmpId(), role: "user", content: question, citations: [], meta: {}, feedback: 0, created_at: new Date().toISOString() }];
      }
      return [...base, pending];
    });
    setInput("");
    setStreaming(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const patch = (fn: (m: ChatMessage) => ChatMessage) =>
      setMessages((prev) => prev.map((m) => (m.id === assistantId ? fn(m) : m)));
    try {
      await api.streamChat(
        { message: question, conversation_id: conversationId, collection_ids: selected.length ? selected : undefined, options, regenerate },
        (ev) => {
          switch (ev.type) {
            case "meta":
              setConversationId(ev.conversation_id);
              break;
            case "status":
              patch((m) => ({ ...m, status: ev.message + "…", stages: [...(m.stages ?? []).filter((s) => s !== ev.stage), ev.stage] }));
              break;
            case "token":
              patch((m) => ({ ...m, content: m.content + ev.content }));
              break;
            case "final":
              patch((m) => ({
                ...m, id: ev.message_id, content: ev.answer, citations: ev.citations, pending: false,
                meta: { grounded: ev.grounded, rewritten_query: ev.rewritten_query, latency_ms: ev.latency_ms, retrieval: ev.retrieval },
              }));
              break;
            case "error":
              patch((m) => ({ ...m, pending: false, error: ev.message }));
              break;
          }
        },
        ctrl.signal,
      );
      // stopped by user before the final event
      patch((m) => (m.pending ? { ...m, pending: false, content: m.content || "_Generation stopped._" } : m));
    } catch (e) {
      patch((m) => ({ ...m, pending: false, error: (e as Error).message }));
    } finally {
      setStreaming(false);
      abortRef.current = null;
      void history.reload(true);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(input);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send(input);
    }
  };

  const lastUser = [...messages].reverse().find((m) => m.role === "user");

  const feedback = async (m: ChatMessage, rating: number) => {
    setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, feedback: rating } : x)));
    try {
      await api.feedback(m.id, rating);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const openCitation = useCallback((c: Citation) =>
    setViewer({ documentId: c.document_id, documentName: c.document_name, fileType: c.file_type, page: c.page_number, snippet: c.snippet }), []);

  const deleteConversation = async () => {
    if (!toDelete) return;
    try {
      await api.deleteConversation(toDelete.id);
      if (toDelete.id === conversationId) newChat();
      setToDelete(null);
      void history.reload(true);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const rename = async (c: ConversationSummary, title: string) => {
    try {
      await api.renameConversation(c.id, title);
      void history.reload(true);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const toggleCollection = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const scope = collections.data?.filter((c) => selected.length === 0 || selected.includes(c.id)) ?? [];
  const scopeDocs = scope.reduce((s, c) => s + c.document_count, 0);
  const title = history.data?.find((c) => c.id === conversationId)?.title;

  const historyPanel = (
    <HistoryList items={history.data} loading={history.loading && !history.data} activeId={conversationId}
      onOpen={openConversation} onNew={newChat} onDelete={setToDelete} onRename={rename} />
  );

  return (
    <div className="flex h-full">
      {/* conversation history (desktop) */}
      <aside className="hidden w-[272px] shrink-0 flex-col border-r border-line bg-surface/40 md:flex">{historyPanel}</aside>

      {/* conversation history (mobile drawer) */}
      <AnimatePresence>
        {showHistory && (
          <div className="fixed inset-0 z-40 md:hidden">
            <motion.div className="absolute inset-0 bg-black/50" onClick={() => setShowHistory(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
            <motion.aside className="absolute inset-y-0 left-0 flex w-[85%] max-w-xs flex-col border-r border-line bg-surface"
              initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ duration: 0.3, ease: EASE_OUT }}>
              <button className="btn-icon absolute top-3 right-2 z-10" onClick={() => setShowHistory(false)} aria-label="Close history"><X className="h-4 w-4" /></button>
              {historyPanel}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* workspace */}
      <section className="flex min-w-0 flex-1 flex-col">
        <div className="glass flex items-center gap-2 border-b px-3 py-2 sm:px-4">
          <button className="btn-icon md:hidden" onClick={() => setShowHistory(true)} aria-label="Conversation history"><History className="h-4 w-4" /></button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-medium text-fg">{title ?? (messages.length ? "Conversation" : "New conversation")}</div>
            <div className="truncate text-[11px] text-muted">
              {selected.length === 0 ? "All collections" : `${scope.length} collection${scope.length === 1 ? "" : "s"}`} · {scopeDocs} document{scopeDocs === 1 ? "" : "s"}
            </div>
          </div>
          <button className="btn-icon md:hidden" onClick={newChat} aria-label="New chat"><MessageSquarePlus className="h-4 w-4" /></button>
          <button className={clsx("btn-ghost px-2.5 text-xs", showOptions && "bg-surface-2 text-fg")}
            onClick={() => setShowOptions((v) => !v)} aria-expanded={showOptions}>
            <SlidersHorizontal className="h-3.5 w-3.5" /><span className="hidden sm:inline">Retrieval</span>
          </button>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-line px-3 py-2 sm:px-4">
          <span className="mr-1 shrink-0 text-[11px] font-medium text-muted">Search in</span>
          <CollectionChip active={selected.length === 0} onClick={() => setSelected([])}>All collections</CollectionChip>
          {collections.data?.map((c) => (
            <CollectionChip key={c.id} active={selected.includes(c.id)} onClick={() => toggleCollection(c.id)}>
              {c.name} <span className="font-mono opacity-60">{c.document_count}</span>
            </CollectionChip>
          ))}
        </div>
        <AnimatePresence initial={false}>
          {showOptions && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25, ease: EASE_OUT }} className="overflow-hidden">
              <OptionsPanel options={options} setOptions={setOptions} />
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-3xl space-y-8 px-4 py-8 sm:px-6">
            {error && <ErrorBanner message={error} />}
            {loadingConv ? (
              <div className="space-y-8">
                <Skeleton className="ml-auto h-10 w-2/3 rounded-2xl" />
                <div className="flex gap-3.5"><Skeleton className="h-6 w-6 rounded-md" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-11/12" /><Skeleton className="h-4 w-3/5" /></div></div>
              </div>
            ) : messages.length === 0 ? (
              <EmptyChat suggestions={suggestions} scope={scope} allSelected={selected.length === 0} onAsk={(s) => send(s)} />
            ) : (
              messages.map((m, i) => (
                <ChatMessageView key={m.id} m={m} isLast={i === messages.length - 1}
                  onOpenCitation={openCitation}
                  onRegenerate={!streaming && lastUser ? () => send(lastUser.content, true) : undefined}
                  onFeedback={m.role === "assistant" && !m.id.startsWith("tmp-") ? (r) => feedback(m, r) : undefined} />
              ))
            )}
            {!streaming && !loadingConv && messages.at(-1)?.role === "user" && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-amber-500/25 bg-amber-500/[0.07] px-4 py-3 text-[13px] text-amber-800 dark:text-amber-200" role="status">
                <span>This question has no answer yet. The previous response may have been interrupted.</span>
                <button className="btn-secondary shrink-0 px-2.5 py-1 text-xs" onClick={() => send(messages.at(-1)!.content, true)}>
                  <RotateCcw className="h-3.5 w-3.5" />Retry
                </button>
              </motion.div>
            )}
            <div ref={bottomRef} />
          </div>
        </div>

        <form onSubmit={onSubmit} className="px-3 pt-1 pb-3 sm:px-4 sm:pb-4">
          <div className="mx-auto max-w-3xl">
            <div className="rounded-[var(--radius-overlay)] border border-line-strong bg-surface shadow-[var(--shadow-pop)] transition-[border-color,box-shadow] focus-within:border-brand-500/60 focus-within:shadow-[0_0_0_3px_rgb(106_102_242/0.15),var(--shadow-pop)]">
              <textarea ref={textareaRef} rows={1} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={onKeyDown}
                placeholder="Ask about your documents…" aria-label="Message" maxLength={4000}
                className="block max-h-[200px] min-h-[52px] w-full resize-none bg-transparent px-4 pt-3.5 pb-1 text-base text-fg placeholder:text-faint focus:outline-none sm:text-[14px]" />
              <div className="flex items-center gap-2 px-2.5 pb-2.5">
                <button type="button" onClick={() => setShowOptions((v) => !v)}
                  className="flex min-w-0 items-center gap-1.5 rounded-md px-1.5 py-1 text-[11px] text-muted transition-colors hover:bg-surface-2 hover:text-fg-2">
                  <Layers className="h-3 w-3 shrink-0" />
                  <span className="truncate">{options.strategy} · top {options.top_k}{options.reranker !== "none" ? ` · ${options.reranker} rerank` : ""}</span>
                </button>
                <span className="ml-auto hidden text-[11px] text-faint sm:inline"><span className="kbd">↵</span> send · <span className="kbd">⇧↵</span> new line</span>
                <AnimatePresence mode="wait" initial={false}>
                  {streaming ? (
                    <motion.button key="stop" type="button" className="btn-secondary h-8 w-8 shrink-0 rounded-lg p-0" onClick={() => abortRef.current?.abort()} aria-label="Stop generating"
                      initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.8, opacity: 0 }} transition={{ duration: 0.15 }}>
                      <Square className="h-3 w-3 fill-current" />
                    </motion.button>
                  ) : (
                    <motion.button key="send" className="btn-primary ml-auto h-8 w-8 shrink-0 rounded-lg p-0 sm:ml-0" disabled={!input.trim()} aria-label="Send"
                      initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.8, opacity: 0 }} transition={{ duration: 0.15 }}>
                      <ArrowUp className="h-4 w-4" />
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>
            </div>
            <p className="mt-2 text-center text-[11px] text-faint">
              Answers are grounded in your documents. Verify important information using the cited sources.
            </p>
          </div>
        </form>
      </section>

      <DocumentViewer target={viewer} onClose={() => setViewer(null)} />
      <ConfirmDialog open={!!toDelete} title="Delete conversation" message={`Delete "${toDelete?.title}"? This cannot be undone.`}
        onCancel={() => setToDelete(null)} onConfirm={deleteConversation} />
    </div>
  );
}

function HistoryList({ items, loading, activeId, onOpen, onNew, onDelete, onRename }: {
  items: ConversationSummary[] | null; loading: boolean; activeId: string | null;
  onOpen: (id: string) => void; onNew: () => void; onDelete: (c: ConversationSummary) => void; onRename: (c: ConversationSummary, t: string) => void;
}) {
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const filtered = useMemo(() => (items ?? []).filter((c) => c.title.toLowerCase().includes(q.trim().toLowerCase())), [items, q]);
  const groups = useMemo(() => groupByDate(filtered), [filtered]);
  const commit = (c: ConversationSummary) => {
    const t = draft.trim();
    if (t && t !== c.title) onRename(c, t);
    setEditing(null);
  };
  return (
    <>
      <div className="space-y-2 p-3">
        <button className="btn-secondary w-full justify-start" onClick={onNew}><MessageSquarePlus className="h-4 w-4" />New chat</button>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
          <input className="input py-1.5 pl-8" placeholder="Search conversations" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search conversations" />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-2 pb-3">
        {loading && <div className="space-y-2 px-1">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-10 rounded-lg" />)}</div>}
        {items && items.length === 0 && (
          <div className="px-3 py-8 text-center">
            <MessagesSquare className="mx-auto h-5 w-5 text-faint" />
            <p className="mt-2 text-xs text-muted">No conversations yet. Your questions will appear here.</p>
          </div>
        )}
        {items && items.length > 0 && filtered.length === 0 && <p className="px-3 py-6 text-center text-xs text-muted">No matching conversations</p>}
        {groups.map((g) => (
          <div key={g.label} className="mb-3">
            <div className="px-2 pt-2 pb-1 text-[11px] font-medium text-faint">{g.label}</div>
            {g.items.map((c, i) => (
              <motion.div key={c.id} className="group relative flex items-center rounded-[var(--radius-control)]"
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i, 10) * 0.02 }}>
                {c.id === activeId && (
                  <motion.span layoutId="conv-active" className="absolute inset-0 rounded-[var(--radius-control)] border border-line bg-surface-3"
                    transition={{ type: "spring", stiffness: 500, damping: 40 }} />
                )}
                {editing === c.id ? (
                  <form className="relative flex flex-1 items-center gap-1 p-1" onSubmit={(e) => { e.preventDefault(); commit(c); }}>
                    <input autoFocus className="input py-1" value={draft} maxLength={200} aria-label="Conversation title"
                      onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setEditing(null)} onBlur={() => commit(c)} />
                    <button className="btn-icon h-7 w-7" aria-label="Save title"><Check className="h-3.5 w-3.5" /></button>
                  </form>
                ) : (
                  <>
                    <button className={clsx("relative min-w-0 flex-1 rounded-[var(--radius-control)] px-2.5 py-2 text-left transition-colors",
                      c.id !== activeId && "hover:bg-surface-2")} onClick={() => onOpen(c.id)}>
                      <div className={clsx("truncate text-[13px]", c.id === activeId ? "font-medium text-fg" : "text-fg-2")}>{c.title}</div>
                      <div className="text-[11px] text-faint">{timeAgo(c.updated_at)} · {c.message_count} msgs</div>
                    </button>
                    <div className="absolute top-1/2 right-1 flex -translate-y-1/2 rounded-md bg-surface-2 opacity-0 shadow-[-8px_0_8px_var(--surface-2)] transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      <button className="btn-icon h-7 w-7" onClick={() => { setEditing(c.id); setDraft(c.title); }} aria-label={`Rename conversation ${c.title}`}>
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button className="btn-icon h-7 w-7 hover:!text-rose-500" onClick={() => onDelete(c)} aria-label={`Delete conversation ${c.title}`}>
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </>
                )}
              </motion.div>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

function EmptyChat({ suggestions, scope, allSelected, onAsk }: { suggestions: string[]; scope: Collection[]; allSelected: boolean; onAsk: (s: string) => void }) {
  const docs = scope.reduce((s, c) => s + c.document_count, 0);
  return (
    <div className="flex flex-col items-center pt-4 text-center sm:pt-14">
      <motion.div className="relative" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5, ease: EASE_OUT }}>
        <div className="absolute inset-[-18px] rounded-full bg-brand-500/15 blur-2xl" />
        <div className="relative flex h-12 w-12 items-center justify-center rounded-xl border border-line-strong bg-surface-2 text-brand-500 shadow-[var(--shadow-pop)] dark:text-brand-300">
          <BookOpenCheck className="h-5 w-5" />
        </div>
      </motion.div>
      <motion.h2 className="mt-6 text-[1.6rem] font-semibold tracking-[-0.02em] text-fg"
        initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08, duration: 0.4, ease: EASE_OUT }}>
        What would you like to know?
      </motion.h2>
      <motion.p className="mt-2 max-w-md text-sm text-muted" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15 }}>
        Answers come only from your documents{docs ? ` (${docs} in ${allSelected ? "all collections" : scope.map((c) => c.name).join(", ")})` : ""}, and every claim links to its source.
      </motion.p>
      <motion.ul className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-xs text-muted" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.22 }}>
        <li className="flex items-center gap-1.5"><Quote className="h-3.5 w-3.5" />Inline citations</li>
        <li className="flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5" />Declines when unsure</li>
        <li className="flex items-center gap-1.5"><MessagesSquare className="h-3.5 w-3.5" />Understands follow-ups</li>
      </motion.ul>
      {suggestions.length > 0 && (
        <Stagger className="mt-9 grid w-full max-w-2xl gap-2 text-left sm:grid-cols-2">
          {suggestions.map((s) => (
            <StaggerItem key={s}>
              <button className="card-hover group flex h-full w-full items-start justify-between gap-3 px-3.5 py-3 text-left text-[13px] text-fg-2" onClick={() => onAsk(s)}>
                <span>{s}</span>
                <ArrowUp className="mt-0.5 h-3.5 w-3.5 shrink-0 rotate-45 text-faint transition-colors group-hover:text-fg" />
              </button>
            </StaggerItem>
          ))}
        </Stagger>
      )}
    </div>
  );
}

function OptionsPanel({ options, setOptions }: { options: RetrievalOptions; setOptions: (o: RetrievalOptions) => void }) {
  const set = <K extends keyof RetrievalOptions>(k: K, v: RetrievalOptions[K]) => setOptions({ ...options, [k]: v });
  return (
    <div className="grid gap-4 border-b border-line bg-surface-2/40 px-4 py-4 sm:grid-cols-2 lg:grid-cols-5">
      <Field label="Strategy" htmlFor="o-s" hint="How passages are found">
        <select id="o-s" className="input py-1.5" value={options.strategy} onChange={(e) => set("strategy", e.target.value as RetrievalOptions["strategy"])}>
          <option value="hybrid">Hybrid (vector + BM25)</option>
          <option value="semantic">Semantic</option>
          <option value="mmr">MMR (diverse)</option>
          <option value="keyword">Keyword (BM25)</option>
        </select>
      </Field>
      <Field label="Reranker" htmlFor="o-r" hint="Re-orders the candidates">
        <select id="o-r" className="input py-1.5" value={options.reranker} onChange={(e) => set("reranker", e.target.value as RetrievalOptions["reranker"])}>
          <option value="lexical">Lexical cross-scorer</option>
          <option value="llm">Gemini (LLM)</option>
          <option value="none">None</option>
        </select>
      </Field>
      <Field label={<>Chunks to retrieve <span className="font-mono text-fg">{options.top_k}</span></>} htmlFor="o-k" hint="More context, slower answers">
        <input id="o-k" type="range" min={1} max={15} value={options.top_k} onChange={(e) => set("top_k", +e.target.value)} className="mt-2 w-full" />
      </Field>
      <Field label={<>Similarity threshold <span className="font-mono text-fg">{options.similarity_threshold?.toFixed(2) ?? "default"}</span></>} htmlFor="o-t"
        hint={options.similarity_threshold == null ? "Using the server's calibrated value" : <button type="button" className="underline underline-offset-2" onClick={() => set("similarity_threshold", undefined)}>Reset to default</button>}>
        <input id="o-t" type="range" min={0} max={0.9} step={0.05} value={options.similarity_threshold ?? 0.45}
          onChange={(e) => set("similarity_threshold", +e.target.value)} className="mt-2 w-full" />
      </Field>
      <div className="flex flex-col justify-center gap-2 text-[13px] text-fg-2">
        <label className="flex items-center gap-2"><input type="checkbox" className="checkbox" checked={options.use_query_rewriting} onChange={(e) => set("use_query_rewriting", e.target.checked)} />Rewrite follow-ups</label>
        <label className="flex items-center gap-2"><input type="checkbox" className="checkbox" checked={options.multi_query} onChange={(e) => set("multi_query", e.target.checked)} />Multi-query expansion</label>
      </div>
    </div>
  );
}

function Field({ label, htmlFor, hint, children }: { label: ReactNode; htmlFor: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <label className="label flex items-center justify-between" htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && <div className="mt-1 text-[11px] text-faint">{hint}</div>}
    </div>
  );
}

function CollectionChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={active}
      className={clsx("chip shrink-0", active
        ? "border-brand-500/40 bg-brand-500/12 text-brand-700 dark:text-brand-200"
        : "border-line bg-transparent text-muted hover:border-line-strong hover:text-fg-2")}>
      {active && <Check className="h-3 w-3" />}{children}
    </button>
  );
}

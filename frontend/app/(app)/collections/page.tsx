"use client";

import { ArrowRight, FolderKanban, Globe, Lock, MessageSquare, Pencil, Plus, Search, Trash2, UserRound } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Stagger, StaggerItem } from "@/components/motion";
import {
  Badge, Callout, ConfirmDialog, Drawer, EmptyState, ErrorBanner, FileTypeIcon, Modal, PageHeader, Skeleton, Spinner, StatusBadge, Toast,
} from "@/components/ui";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/hooks/useAuth";
import { api, formatBytes, formatDate, timeAgo } from "@/services/api";
import type { Collection } from "@/types";

export default function CollectionsPage() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useAsync(() => api.collections());
  const [editing, setEditing] = useState<Collection | "new" | null>(null);
  const [toDelete, setToDelete] = useState<Collection | null>(null);
  const [open, setOpen] = useState<Collection | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: "error" | "success" } | null>(null);

  const filtered = useMemo(() => (data ?? []).filter((c) =>
    `${c.name} ${c.description}`.toLowerCase().includes(q.trim().toLowerCase())), [data, q]);
  const totals = useMemo(() => (data ?? []).reduce((a, c) => ({ docs: a.docs + c.document_count, chunks: a.chunks + c.chunk_count, size: a.size + c.size_bytes }),
    { docs: 0, chunks: 0, size: 0 }), [data]);

  const remove = async () => {
    if (!toDelete) return;
    setBusy(true);
    try {
      await api.deleteCollection(toDelete.id);
      setToast({ msg: `Collection "${toDelete.name}" deleted with all its documents and vectors`, tone: "success" });
      setToDelete(null);
      setOpen(null);
      void reload(true);
    } catch (e) {
      setToast({ msg: (e as Error).message, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
      <PageHeader eyebrow="Organize" title="Collections"
        description="Group documents into collections. Each collection has its own isolated vector index and visibility."
        actions={<button className="btn-primary" onClick={() => setEditing("new")}><Plus className="h-3.5 w-3.5" />New collection</button>} />
      {error && <ErrorBanner message={error} onRetry={() => reload()} />}

      {data && data.length > 0 && (
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-faint" />
            <input className="input pl-9" placeholder="Search collections" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search collections" />
          </div>
          <div className="flex gap-4 font-mono text-xs text-muted">
            <span><b className="font-medium text-fg">{data.length}</b> collections</span>
            <span><b className="font-medium text-fg">{totals.docs}</b> documents</span>
            <span><b className="font-medium text-fg">{totals.chunks}</b> chunks</span>
            <span className="hidden sm:inline"><b className="font-medium text-fg">{formatBytes(totals.size)}</b></span>
          </div>
        </div>
      )}

      {loading && !data ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-48 rounded-xl" />)}</div>
      ) : data?.length === 0 ? (
        <div className="card"><EmptyState icon={<FolderKanban />} title="No collections yet"
          description="Collections keep related documents together with their own search index and permissions."
          action={<button className="btn-primary" onClick={() => setEditing("new")}><Plus className="h-3.5 w-3.5" />Create collection</button>} /></div>
      ) : filtered.length === 0 ? (
        <div className="card"><EmptyState icon={<Search />} title="No matching collections" description={`Nothing matches “${q}”.`} /></div>
      ) : (
        <Stagger className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((c) => (
            <StaggerItem key={c.id} className="h-full">
              <article className="card-hover group flex h-full flex-col">
                <button className="flex flex-1 flex-col p-5 text-left" onClick={() => setOpen(c)} aria-label={`Open ${c.name}`}>
                  <div className="flex items-start justify-between gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-line-strong bg-surface-2 text-fg-2"><FolderKanban className="h-4 w-4" /></span>
                    <Visibility c={c} mine={c.owner_id === user?.id} />
                  </div>
                  <h3 className="mt-4 text-[15px] font-semibold tracking-tight text-fg">{c.name}</h3>
                  <p className="mt-1 line-clamp-2 min-h-[2.5rem] text-[13px] text-muted">{c.description || "No description"}</p>
                  <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-4">
                    <Stat k="Documents" v={c.document_count} />
                    <Stat k="Chunks" v={c.chunk_count} />
                    <Stat k="Size" v={formatBytes(c.size_bytes)} />
                  </dl>
                </button>
                <div className="flex items-center justify-between border-t border-line px-3 py-2">
                  <span className="pl-2 text-[11px] text-faint">Updated {timeAgo(c.updated_at)}</span>
                  <div className="flex items-center">
                    {c.can_write && (
                      <>
                        <button className="btn-icon h-7 w-7" onClick={() => setEditing(c)} aria-label={`Edit ${c.name}`} title="Edit"><Pencil className="h-3.5 w-3.5" /></button>
                        <button className="btn-icon h-7 w-7 hover:!text-rose-500" onClick={() => setToDelete(c)} aria-label={`Delete ${c.name}`} title="Delete"><Trash2 className="h-3.5 w-3.5" /></button>
                      </>
                    )}
                    <Link href={`/chat?collection=${c.id}`} className="btn-ghost ml-1 px-2 py-1 text-xs">Ask<ArrowRight className="h-3 w-3" /></Link>
                  </div>
                </div>
              </article>
            </StaggerItem>
          ))}
        </Stagger>
      )}

      <CollectionDrawer c={open} mine={open?.owner_id === user?.id} onClose={() => setOpen(null)}
        onEdit={(c) => { setOpen(null); setEditing(c); }} onDelete={(c) => setToDelete(c)} />
      {editing && <CollectionForm initial={editing === "new" ? null : editing} isAdmin={user?.role === "admin"}
        onClose={() => setEditing(null)} onSaved={(msg) => { setEditing(null); setToast({ msg, tone: "success" }); void reload(true); }} />}
      <ConfirmDialog open={!!toDelete} title="Delete collection" busy={busy}
        message={`Delete "${toDelete?.name}" including ${toDelete?.document_count ?? 0} document(s) and the vector index? This cannot be undone.`}
        onCancel={() => setToDelete(null)} onConfirm={remove} />
      {toast && <Toast message={toast.msg} tone={toast.tone} onClose={() => setToast(null)} />}
    </div>
  );
}

function Visibility({ c, mine }: { c: Collection; mine: boolean }) {
  return (
    <span className="flex flex-wrap justify-end gap-1">
      {c.visibility === "organization"
        ? <Badge tone="blue"><Globe className="h-3 w-3" />Organization</Badge>
        : <Badge><Lock className="h-3 w-3" />Private</Badge>}
      {!mine && <Badge tone="brand"><UserRound className="h-3 w-3" />Shared</Badge>}
      {!c.can_write && <Badge>Read-only</Badge>}
    </span>
  );
}

function Stat({ k, v }: { k: string; v: string | number }) {
  return (
    <div>
      <dt className="text-[11px] text-muted">{k}</dt>
      <dd className="mt-0.5 font-mono text-[13px] font-medium text-fg tabular-nums">{v}</dd>
    </div>
  );
}

function CollectionDrawer({ c, mine, onClose, onEdit, onDelete }: {
  c: Collection | null; mine: boolean; onClose: () => void; onEdit: (c: Collection) => void; onDelete: (c: Collection) => void;
}) {
  const docs = useAsync(() => (c ? api.documents({ collection_id: c.id, limit: 50 }) : Promise.resolve(null)), [c?.id]);
  return (
    <Drawer open={!!c} onClose={onClose} title={c?.name ?? ""} description={c?.description || "No description"}
      footer={c && <>
        {c.can_write && <button className="btn-ghost mr-auto hover:!text-rose-500" onClick={() => onDelete(c)}><Trash2 className="h-3.5 w-3.5" />Delete</button>}
        {c.can_write && <button className="btn-secondary" onClick={() => onEdit(c)}><Pencil className="h-3.5 w-3.5" />Edit</button>}
        <Link href={`/chat?collection=${c.id}`} className="btn-primary"><MessageSquare className="h-3.5 w-3.5" />Ask this collection</Link>
      </>}>
      {c && (
        <div className="space-y-6">
          <div className="grid grid-cols-3 gap-2">
            {[["Documents", c.document_count], ["Chunks", c.chunk_count], ["Size", formatBytes(c.size_bytes)]].map(([k, v]) => (
              <div key={k} className="rounded-[var(--radius-control)] border border-line bg-surface-2/50 px-3 py-2.5">
                <div className="text-[11px] text-muted">{k}</div>
                <div className="mt-1 font-mono text-[15px] font-medium text-fg">{v}</div>
              </div>
            ))}
          </div>
          <section>
            <h3 className="section-title mb-2">Access</h3>
            <Callout icon={c.visibility === "organization" ? <Globe /> : <Lock />}>
              {c.visibility === "organization"
                ? "Organization-wide: every signed-in user can search and read this collection. Only its owner and administrators can change it."
                : "Private: only the owner and administrators can see this collection."}
              <div className="mt-1.5 text-xs text-muted">
                {mine ? "You own this collection." : "Owned by another user."} {c.can_write ? "You can upload, edit and delete." : "You have read-only access."}
                {" "}Created {formatDate(c.created_at)}.
              </div>
            </Callout>
          </section>
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="section-title">Documents</h3>
              <Link href="/documents" className="text-xs text-muted hover:text-fg">Manage in Documents</Link>
            </div>
            {docs.loading && !docs.data ? <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-11 rounded-md" />)}</div>
              : !docs.data?.items.length ? <p className="rounded-[var(--radius-control)] border border-dashed border-line-strong px-3 py-6 text-center text-xs text-muted">No documents in this collection yet.</p>
                : (
                  <ul className="divide-y divide-line rounded-[var(--radius-control)] border border-line">
                    {docs.data.items.map((d) => (
                      <li key={d.id} className="flex items-center gap-3 px-3 py-2">
                        <FileTypeIcon type={d.file_type} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13px] text-fg">{d.filename}</div>
                          <div className="text-[11px] text-muted">{formatBytes(d.size_bytes)} · {d.chunk_count} chunks</div>
                        </div>
                        <StatusBadge status={d.status} />
                      </li>
                    ))}
                  </ul>
                )}
          </section>
        </div>
      )}
    </Drawer>
  );
}

function CollectionForm({ initial, isAdmin, onClose, onSaved }: { initial: Collection | null; isAdmin: boolean; onClose: () => void; onSaved: (msg: string) => void }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [visibility, setVisibility] = useState(initial?.visibility ?? "private");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      if (initial) await api.updateCollection(initial.id, { name, description, visibility });
      else await api.createCollection({ name, description, visibility });
      onSaved(initial ? "Collection updated" : "Collection created");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title={initial ? "Edit collection" : "New collection"}
      description="Each collection gets its own vector index."
      footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button>
        <button className="btn-primary" onClick={save} disabled={busy || !name.trim()}>{busy && <Spinner />}Save</button></>}>
      {error && <ErrorBanner message={error} />}
      <div className="space-y-4">
        <div><label className="label" htmlFor="c-name">Name</label>
          <input id="c-name" className="input" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="e.g. HR Policies" /></div>
        <div><label className="label" htmlFor="c-desc">Description</label>
          <textarea id="c-desc" className="input" rows={3} value={description} maxLength={2000} onChange={(e) => setDescription(e.target.value)} placeholder="What belongs in this collection?" /></div>
        <fieldset>
          <legend className="label">Visibility</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {([
              { v: "private", icon: Lock, title: "Private", text: "Only you and administrators", disabled: false },
              { v: "organization", icon: Globe, title: "Organization-wide", text: isAdmin ? "Everyone can search and read" : "Administrators only", disabled: !isAdmin },
            ] as const).map(({ v, icon: Icon, title, text, disabled }) => (
              <label key={v} className={`flex cursor-pointer items-start gap-2.5 rounded-[var(--radius-control)] border p-3 transition-colors ${visibility === v ? "border-brand-500/60 bg-brand-500/[0.06]" : "border-line-strong hover:bg-surface-2"} ${disabled ? "cursor-not-allowed opacity-50" : ""}`}>
                <input type="radio" name="vis" className="mt-0.5 accent-brand-600" value={v} checked={visibility === v} disabled={disabled}
                  onChange={() => setVisibility(v)} />
                <span>
                  <span className="flex items-center gap-1.5 text-[13px] font-medium text-fg"><Icon className="h-3.5 w-3.5" />{title}</span>
                  <span className="text-xs text-muted">{text}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </Modal>
  );
}

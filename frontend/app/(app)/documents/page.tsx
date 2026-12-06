"use client";

import clsx from "clsx";
import { Eye, FileText, Info, RefreshCw, Search, Trash2, X } from "lucide-react";
import { motion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { DocumentViewer, type ViewerTarget } from "@/components/DocumentViewer";
import { UploadDropzone } from "@/components/UploadDropzone";
import {
  ConfirmDialog, Drawer, EmptyState, ErrorBanner, FileTypeIcon, Modal, PageHeader, Skeleton, Spinner, StatusBadge, Tabs, Toast,
} from "@/components/ui";
import { useAsync } from "@/hooks/useAsync";
import { api, formatBytes, formatDate, timeAgo } from "@/services/api";
import type { ChunkPreview, DocumentDetail, DocumentItem } from "@/types";

const PAGE_SIZE = 25;
type StatusTab = "" | "completed" | "processing" | "pending" | "failed";

export default function DocumentsPage() {
  const collections = useAsync(() => api.collections());
  const stats = useAsync(() => api.stats());
  const [collectionId, setCollectionId] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusTab>("");
  const [fileType, setFileType] = useState("");
  const [offset, setOffset] = useState(0);
  const [toast, setToast] = useState<{ msg: string; tone: "info" | "error" | "success" } | null>(null);
  const [viewer, setViewer] = useState<ViewerTarget | null>(null);
  const [details, setDetails] = useState<DocumentDetail | null>(null);
  const [toDelete, setToDelete] = useState<DocumentItem | null>(null);
  const [toReprocess, setToReprocess] = useState<DocumentItem | null>(null);
  const [busy, setBusy] = useState(false);

  const docs = useAsync(
    () => api.documents({ collection_id: collectionId || undefined, search: query || undefined,
      status: status || undefined, file_type: fileType || undefined, offset, limit: PAGE_SIZE }),
    [collectionId, query, status, fileType, offset],
  );

  useEffect(() => {
    const t = setTimeout(() => { setQuery(search.trim()); setOffset(0); }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const inFlight = docs.data?.items.some((d) => d.status === "pending" || d.status === "processing");
  const reloadDocs = docs.reload;
  const reloadStats = stats.reload;
  useEffect(() => {
    if (!inFlight) return;
    const t = setInterval(() => { reloadDocs(true); reloadStats(true); }, 2500);
    return () => clearInterval(t);
  }, [inFlight, reloadDocs, reloadStats]);

  const refresh = () => { void docs.reload(true); void stats.reload(true); };

  const colName = useCallback(
    (id: string) => collections.data?.find((c) => c.id === id)?.name ?? "—", [collections.data]);

  const showDetails = async (d: DocumentItem) => {
    try {
      setDetails(await api.document(d.id));
    } catch (e) {
      setToast({ msg: (e as Error).message, tone: "error" });
    }
  };

  const doDelete = async () => {
    if (!toDelete) return;
    setBusy(true);
    try {
      await api.deleteDocument(toDelete.id);
      setToast({ msg: `Deleted ${toDelete.filename} and its vectors`, tone: "success" });
      setToDelete(null);
      refresh();
    } catch (e) {
      setToast({ msg: (e as Error).message, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  // Status counts come from the dashboard aggregate, which covers every readable collection; they are
  // only shown while no other filter is active, so they always match the table.
  const sb = stats.data?.status_breakdown;
  const unfiltered = !collectionId && !query && !fileType;
  const count = (n: number | undefined) => (unfiltered && sb ? n ?? 0 : undefined);
  const filtersActive = !!(collectionId || query || fileType);

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
      <PageHeader eyebrow="Library" title="Documents" description="Upload, inspect, re-process and remove documents in your knowledge base." />
      {collections.data ? (
        <UploadDropzone collections={collections.data} onUploaded={(msg, err) => {
          setToast({ msg, tone: err ? "error" : "success" });
          refresh();
        }} />
      ) : <Skeleton className="h-44 rounded-xl" />}

      <div className="card mt-6 overflow-hidden">
        <Tabs id="doc-status" className="px-3 pt-1" value={status} onChange={(v) => { setStatus(v); setOffset(0); }} tabs={[
          { value: "", label: "All", count: unfiltered ? stats.data?.total_documents : docs.data?.total },
          { value: "completed", label: "Ready", count: count(sb?.completed) },
          { value: "processing", label: "Processing", count: count(sb?.processing) },
          { value: "pending", label: "Queued", count: count(sb?.pending) },
          { value: "failed", label: "Failed", count: count(sb?.failed) },
        ]} />
        <div className="flex flex-col gap-2 border-b border-line p-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-faint" />
            <input className="input pl-9" placeholder="Search by file name…" value={search}
              onChange={(e) => setSearch(e.target.value)} aria-label="Search documents" />
          </div>
          <select className="input md:w-48" value={collectionId} aria-label="Collection"
            onChange={(e) => { setCollectionId(e.target.value); setOffset(0); }}>
            <option value="">All collections</option>
            {collections.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select className="input md:w-36" value={fileType} aria-label="File type"
            onChange={(e) => { setFileType(e.target.value); setOffset(0); }}>
            <option value="">Any type</option>
            {["pdf", "docx", "pptx", "xlsx", "csv", "txt", "md"].map((t) => <option key={t} value={t}>{t.toUpperCase()}</option>)}
          </select>
          {filtersActive && (
            <button className="btn-ghost text-xs" onClick={() => { setSearch(""); setCollectionId(""); setFileType(""); setOffset(0); }}>
              <X className="h-3.5 w-3.5" />Clear
            </button>
          )}
        </div>
        {docs.error && <div className="p-4"><ErrorBanner message={docs.error} onRetry={() => docs.reload()} /></div>}
        {docs.loading && !docs.data ? (
          <div className="space-y-px p-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12 rounded-md" />)}</div>
        ) : docs.data && docs.data.items.length === 0 ? (
          <EmptyState icon={<FileText />} title="No documents found"
            description={filtersActive || status ? "No documents match these filters." : "Upload documents above to build your knowledge base."} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="border-b border-line text-left text-xs text-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Document</th>
                  <th className="hidden px-4 py-2.5 font-medium md:table-cell">Collection</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="hidden px-4 py-2.5 text-right font-medium lg:table-cell">Chunks</th>
                  <th className="hidden px-4 py-2.5 font-medium lg:table-cell">Uploaded</th>
                  <th className="px-4 py-2.5 text-right font-medium"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {docs.data?.items.map((d, i) => (
                  <motion.tr key={d.id} className="group transition-colors hover:bg-surface-2/60"
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i, 12) * 0.025 }}>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-3">
                        <FileTypeIcon type={d.file_type} />
                        <div className="min-w-0">
                          <button className="block max-w-[14rem] truncate text-left font-medium text-fg hover:underline sm:max-w-xs" onClick={() => showDetails(d)}>{d.filename}</button>
                          <div className="text-xs text-muted">
                            {formatBytes(d.size_bytes)}{d.page_count ? ` · ${d.page_count} pages` : ""}
                            {d.chunking_strategy ? ` · ${d.chunking_strategy}` : ""}
                          </div>
                          {d.status === "failed" && d.error_message && (
                            <div className="mt-0.5 max-w-sm truncate text-xs text-rose-500" title={d.error_message}>{d.error_message}</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="hidden px-4 py-2.5 text-fg-2 md:table-cell">{colName(d.collection_id)}</td>
                    <td className="px-4 py-2.5">
                      <StatusBadge status={d.status} />
                      {(d.status === "processing" || d.status === "pending") && (
                        <div className="relative mt-1.5 h-0.5 w-20 overflow-hidden rounded-full bg-surface-3" aria-hidden>
                          <span className="absolute inset-y-0 w-1/3 rounded-full bg-sky-500 animate-scan" />
                        </div>
                      )}
                    </td>
                    <td className="hidden px-4 py-2.5 text-right font-mono text-fg-2 tabular-nums lg:table-cell">{d.chunk_count}</td>
                    <td className="hidden px-4 py-2.5 text-muted lg:table-cell" title={formatDate(d.created_at)}>{timeAgo(d.created_at)}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex justify-end gap-0.5">
                        <button className="btn-icon" title="Preview" aria-label={`Preview ${d.filename}`}
                          disabled={d.status !== "completed"}
                          onClick={() => setViewer({ documentId: d.id, documentName: d.filename, fileType: d.file_type, page: d.page_count ? 1 : null })}>
                          <Eye className="h-4 w-4" />
                        </button>
                        <button className="btn-icon" title="Metadata, chunks & logs" aria-label={`Details for ${d.filename}`} onClick={() => showDetails(d)}>
                          <Info className="h-4 w-4" />
                        </button>
                        <button className="btn-icon" title="Re-process" aria-label={`Re-process ${d.filename}`}
                          disabled={d.status === "processing"} onClick={() => setToReprocess(d)}>
                          <RefreshCw className="h-4 w-4" />
                        </button>
                        <button className="btn-icon hover:!text-rose-500" title="Delete" aria-label={`Delete ${d.filename}`}
                          disabled={d.status === "processing"} onClick={() => setToDelete(d)}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {docs.data && docs.data.total > 0 && (
          <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-xs">
            <span className="text-muted">
              {offset + 1}–{Math.min(offset + PAGE_SIZE, docs.data.total)} of <span className="font-mono text-fg">{docs.data.total}</span>
            </span>
            {docs.data.total > PAGE_SIZE && (
              <div className="flex gap-2">
                <button className="btn-secondary px-2.5 py-1 text-xs" disabled={offset === 0} onClick={() => setOffset(offset - PAGE_SIZE)}>Previous</button>
                <button className="btn-secondary px-2.5 py-1 text-xs" disabled={offset + PAGE_SIZE >= docs.data.total} onClick={() => setOffset(offset + PAGE_SIZE)}>Next</button>
              </div>
            )}
          </div>
        )}
      </div>

      <DocumentViewer target={viewer} onClose={() => setViewer(null)} />
      <DetailsDrawer doc={details} onClose={() => setDetails(null)} collectionName={details ? colName(details.collection_id) : ""}
        onPreview={(d) => { setDetails(null); setViewer({ documentId: d.id, documentName: d.filename, fileType: d.file_type, page: d.page_count ? 1 : null }); }} />
      <ReprocessModal doc={toReprocess} onClose={() => setToReprocess(null)} onDone={(msg, err) => {
        setToast({ msg, tone: err ? "error" : "success" });
        setToReprocess(null);
        refresh();
      }} />
      <ConfirmDialog open={!!toDelete} title="Delete document"
        message={`Delete "${toDelete?.filename}"? Its chunks and vectors will be removed from the index. This cannot be undone.`}
        onCancel={() => setToDelete(null)} onConfirm={doDelete} busy={busy} />
      {toast && <Toast message={toast.msg} tone={toast.tone} onClose={() => setToast(null)} />}
    </div>
  );
}

function DetailsDrawer({ doc, onClose, collectionName, onPreview }: {
  doc: DocumentDetail | null; onClose: () => void; collectionName: string; onPreview: (d: DocumentDetail) => void;
}) {
  const [tab, setTab] = useState<"overview" | "chunks">("overview");
  const [chunks, setChunks] = useState<{ docId: string; items: ChunkPreview[]; error?: string } | null>(null);
  const docId = doc?.id;
  useEffect(() => {
    if (!docId || tab !== "chunks" || chunks?.docId === docId) return;
    let cancelled = false;
    api.preview(docId)
      .then((r) => !cancelled && setChunks({ docId, items: r.chunks }))
      .catch((e) => !cancelled && setChunks({ docId, items: [], error: e.message }));
    return () => { cancelled = true; };
  }, [docId, tab, chunks?.docId]);
  const close = () => { setTab("overview"); onClose(); };

  const rows: [string, string | number][] = doc ? [
    ["Collection", collectionName], ["Type", doc.mime_type], ["Size", formatBytes(doc.size_bytes)],
    ["Pages", doc.page_count || "n/a (not paginated)"], ["Chunks", doc.chunk_count],
    ["Chunking", doc.chunking_strategy ?? "—"], ["Embedding model", doc.embedding_model ?? "—"],
    ["Vector store", doc.vector_store ?? "—"], ["Uploaded", formatDate(doc.created_at)],
    ["Processed", formatDate(doc.processed_at)],
  ] : [];
  if (doc) Object.entries(doc.meta || {}).forEach(([k, v]) => rows.push([k.replace(/_/g, " "), String(v)]));
  const loaded = chunks?.docId === docId ? chunks : null;

  return (
    <Drawer open={!!doc} onClose={close} title={doc?.filename ?? ""}
      description={doc && <span className="flex items-center gap-2"><StatusBadge status={doc.status} />{doc.chunk_count} chunks · {formatBytes(doc.size_bytes)}</span>}
      footer={doc && <button className="btn-secondary" disabled={doc.status !== "completed"} onClick={() => onPreview(doc)}><Eye className="h-3.5 w-3.5" />Open preview</button>}>
      {doc && (
        <>
          <Tabs id="doc-detail" className="-mx-5 -mt-5 mb-5 px-3" value={tab} onChange={setTab}
            tabs={[{ value: "overview", label: "Overview" }, { value: "chunks", label: "Chunks", count: doc.chunk_count }]} />
          {tab === "overview" ? (
            <>
              {doc.error_message && <ErrorBanner message={doc.error_message} />}
              <dl className="divide-y divide-line rounded-[var(--radius-control)] border border-line text-[13px]">
                {rows.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 px-3 py-2">
                    <dt className="text-muted capitalize">{k}</dt><dd className="truncate text-right font-medium text-fg">{v}</dd>
                  </div>
                ))}
              </dl>
              <h3 className="section-title mt-6 mb-2">Processing log</h3>
              <ol className="relative space-y-0 border-l border-line pl-4">
                {doc.logs.map((l) => (
                  <li key={l.id} className="relative pb-3 text-xs last:pb-0">
                    <span className={clsx("absolute top-1 -left-[21px] h-2 w-2 rounded-full ring-4 ring-surface",
                      l.level === "ERROR" ? "bg-rose-500" : l.level === "WARNING" ? "bg-amber-500" : "bg-emerald-500")} />
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-mono font-medium text-fg">{l.stage}</span>
                      {l.duration_ms != null && <span className="font-mono text-faint">{Math.round(l.duration_ms)} ms</span>}
                    </div>
                    <p className={clsx("mt-0.5", l.level === "ERROR" ? "text-rose-500" : l.level === "WARNING" ? "text-amber-600 dark:text-amber-400" : "text-muted")}>{l.message}</p>
                  </li>
                ))}
              </ol>
            </>
          ) : !loaded ? (
            <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-md" />)}</div>
          ) : loaded.error ? <ErrorBanner message={loaded.error} /> : loaded.items.length === 0 ? (
            <p className="text-sm text-muted">No chunks indexed for this document.</p>
          ) : (
            <div className="space-y-2">
              {loaded.items.map((c) => (
                <div key={c.id} className="rounded-[var(--radius-control)] border border-line bg-surface-2/40 p-3">
                  <div className="mb-1.5 flex flex-wrap gap-x-3 font-mono text-[11px] text-muted">
                    <span className="text-fg-2">#{c.chunk_index + 1}</span>
                    {c.page_number && <span>p. {c.page_number}</span>}
                    {c.section && <span className="truncate">§ {c.section}</span>}
                    <span>{c.token_count} tokens</span>
                  </div>
                  <p className="line-clamp-6 text-xs leading-relaxed whitespace-pre-wrap text-fg-2">{c.text}</p>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </Drawer>
  );
}

function ReprocessModal({ doc, onClose, onDone }: { doc: DocumentItem | null; onClose: () => void; onDone: (msg: string, err?: boolean) => void }) {
  const [strategy, setStrategy] = useState("structure");
  const [size, setSize] = useState(1000);
  const [overlap, setOverlap] = useState(150);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!doc) return;
    setBusy(true);
    try {
      await api.reprocess(doc.id, { chunking_strategy: strategy, chunk_size: size, chunk_overlap: overlap });
      onDone(`Re-processing ${doc.filename} with ${strategy} chunking`);
    } catch (e) {
      onDone((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={!!doc} onClose={onClose} title={`Re-process ${doc?.filename ?? ""}`}
      description="Re-chunks and re-indexes the document. Unchanged chunks reuse cached embeddings; stale vectors are removed."
      footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button>
        <button className="btn-primary" onClick={submit} disabled={busy}>{busy && <Spinner />}Re-process</button></>}>
      <div className="space-y-4">
        <div>
          <label className="label" htmlFor="rp-s">Chunking strategy</label>
          <select id="rp-s" className="input" value={strategy} onChange={(e) => setStrategy(e.target.value)}>
            <option value="structure">Structure-aware (headings, tables)</option>
            <option value="semantic">Semantic (embedding boundaries)</option>
            <option value="recursive">Recursive character</option>
            <option value="token">Token-based</option>
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="rp-size">Chunk size (chars)</label>
            <input id="rp-size" type="number" min={100} max={8000} className="input" value={size} onChange={(e) => setSize(+e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="rp-ov">Overlap (chars)</label>
            <input id="rp-ov" type="number" min={0} max={size - 1} className="input" value={overlap} onChange={(e) => setOverlap(+e.target.value)} />
          </div>
        </div>
      </div>
    </Modal>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Search, SquareTerminal, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import "./process-table.css";

const PER_PAGE = 12;

const BANDS = {
  heavy: { label: "Heavy", cls: "dt1-badge--heavy" },
  high: { label: "High", cls: "dt1-badge--high" },
  normal: { label: "Normal", cls: "dt1-badge--normal" },
  idle: { label: "Idle", cls: "dt1-badge--idle" },
};

const RANK = { idle: 0, normal: 1, high: 2, heavy: 3 };

export function bandOf(p) {
  if (p.cpu >= 25 || p.mem_mb >= 1500) return "heavy";
  if (p.cpu >= 10 || p.mem_mb >= 500) return "high";
  if (p.cpu < 1 && p.mem_mb < 150) return "idle";
  return "normal";
}

const FILTERS = [
  {
    key: "all",
    label: "All",
    test: () => true,
    style: { "--dt1-fc": "#7c8aa5", "--dt1-fc-fill": "linear-gradient(180deg,#334155 0%,#1e293b 100%)", "--dt1-fc-ink": "#f0f4fc", "--dt1-fc-cap": "#60a5fa", "--dt1-fc-cap-ink": "#04101f" },
  },
  { key: "cpu", label: "High CPU", test: (p) => p.cpu >= 10, style: { "--dt1-fc": "#ef4444", "--dt1-fc-fill": "var(--dt1-heavy-grad)", "--dt1-fc-ink": "var(--dt1-heavy-ink)" } },
  { key: "ram", label: "High RAM", test: (p) => p.mem_mb >= 500, style: { "--dt1-fc": "#f59e0b", "--dt1-fc-fill": "var(--dt1-high-grad)", "--dt1-fc-ink": "var(--dt1-high-ink)" } },
  { key: "apps", label: "Apps", test: (p) => !!p.title, style: { "--dt1-fc": "#3b82f6", "--dt1-fc-fill": "var(--dt1-blue-grad)", "--dt1-fc-ink": "var(--dt1-blue-ink)" } },
  { key: "idle", label: "Low impact", test: (p) => p.cpu < 1 && p.mem_mb < 150, style: { "--dt1-fc": "#10b981", "--dt1-fc-fill": "var(--dt1-normal-grad)", "--dt1-fc-ink": "var(--dt1-normal-ink)" } },
];

const fmtMb = (v) => (v >= 1024 ? `${(v / 1024).toFixed(2)} GB` : `${Math.round(v)} MB`);
const fmtCpu = (v) => `${(v ?? 0).toFixed(1)}%`;
const initials = (name) => (name || "?").replace(/[^a-zA-Z0-9]/g, "").slice(0, 2) || "?";

export default function ProcessTable({ processes = [], pendingPids, onEndTask, loading = false }) {
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState({ key: "cpu", dir: "desc" });
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(() => new Set());
  const [confirm, setConfirm] = useState(null);
  const [toast, setToast] = useState("");
  const [entered, setEntered] = useState(true);
  const toastTimer = useRef(null);
  const wrapRef = useRef(null);
  const [marker, setMarker] = useState({ top: 0, height: 0, on: false });

  useEffect(() => {
    const t = setTimeout(() => setEntered(false), 1200);
    return () => clearTimeout(t);
  }, []);

  const activeFilter = FILTERS.find((f) => f.key === filter) ?? FILTERS[0];

  const searched = useMemo(() => {
    const q = query.trim().toLowerCase();
    return processes.filter((p) => {
      if (!activeFilter.test(p)) return false;
      if (!q) return true;
      return String(p.pid).includes(q) || (p.name || "").toLowerCase().includes(q);
    });
  }, [processes, activeFilter, query]);

  const sorted = useMemo(() => {
    const dir = sort.dir === "asc" ? 1 : -1;
    const list = [...searched];
    list.sort((a, b) => {
      if (sort.key === "name") return (a.name || "").localeCompare(b.name || "") * dir;
      if (sort.key === "band") return (RANK[bandOf(a)] - RANK[bandOf(b)]) * dir;
      const av = sort.key === "pid" ? a.pid : sort.key === "mem" ? a.mem_mb : a.cpu;
      const bv = sort.key === "pid" ? b.pid : sort.key === "mem" ? b.mem_mb : b.cpu;
      return (av - bv) * dir;
    });
    return list;
  }, [searched, sort]);

  const pages = Math.max(1, Math.ceil(sorted.length / PER_PAGE));
  const safePage = Math.min(page, pages);
  const pageRows = sorted.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE);

  const selectedList = useMemo(() => processes.filter((p) => selected.has(p.pid)), [processes, selected]);

  const showToast = (msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2800);
  };

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const toggleSort = (key) => {
    setSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "name" ? "asc" : "desc" },
    );
    setPage(1);
  };

  const togglePick = (pid) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(pid)) next.delete(pid);
      else next.add(pid);
      return next;
    });
  };

  const exportCsv = (list, label) => {
    if (!list.length) {
      showToast("Nothing to export");
      return;
    }
    const header = "Process,PID,CPU %,Memory (MB),Window title,Status";
    const rows = list.map((p) =>
      [
        `"${(p.name || "").replace(/"/g, '""')}"`,
        p.pid,
        (p.cpu ?? 0).toFixed(1),
        Math.round(p.mem_mb ?? 0),
        `"${(p.title || "").replace(/"/g, '""')}"`,
        bandOf(p),
      ].join(","),
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `taskwatch-${label}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`${list.length} process${list.length === 1 ? "" : "es"} exported`);
  };

  const moveMarker = (el) => {
    if (!el || !wrapRef.current) return;
    const wr = wrapRef.current.getBoundingClientRect();
    const rr = el.getBoundingClientRect();
    setMarker({ top: rr.top - wr.top - wrapRef.current.clientTop, height: rr.height, on: true });
  };

  const runEnd = (list) => {
    if (!list?.length) return;
    onEndTask?.(list);
    setSelected(new Set());
    setConfirm(null);
  };

  const rangeText = sorted.length
    ? `Showing ${pageRows.length} of ${sorted.length}`
    : "No processes to show";
  const meterPct = sorted.length ? ((safePage - 1) * PER_PAGE + pageRows.length) / sorted.length : 0;

  const SortMark = () => (
    <svg className="dt1-sort-ind" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20 12l-1.41-1.41L13 16.17V4h-2v12.17l-5.58-5.59L4 12l8 8 8-8z" />
    </svg>
  );

  const sortBtn = (key, label) => (
    <button type="button" className="dt1-sort" onClick={() => toggleSort(key)}>
      {label} <SortMark />
    </button>
  );

  return (
    <div className="dt1-section" data-dt1-enter={entered ? "" : undefined}>
      <div className="dt1-card" data-dt1-bulk={selected.size ? "on" : "off"}>
        <div className="dt1-shell">
          <div className="dt1-head">
            <div className="dt1-titles">
              <h3 className="dt1-title">processes</h3>
              <p className="dt1-meta">
                {sorted.length} shown &middot; {PER_PAGE} per page
              </p>
            </div>
            <div className="dt1-head-actions">
              <div className="dt1-search">
                <Search className="dt1-search-ico" aria-hidden="true" />
                <input
                  className="dt1-search-input"
                  type="search"
                  placeholder="Filter by name or PID"
                  aria-label="Filter processes"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
              <span className="dt1-export">
                <button type="button" className="dt1-btn" onClick={() => exportCsv(sorted, "processes")}>
                  <span className="dt1-beam-track" aria-hidden="true">
                    <span className="dt1-beam" />
                  </span>
                  <Download aria-hidden="true" />
                  Export CSV
                </button>
              </span>
            </div>
          </div>

          <div className="dt1-toolwrap">
            <div className="dt1-tools">
              <div className="dt1-chips" role="group" aria-label="Filter processes by resource use">
                {FILTERS.map((f, i) => (
                  <button
                    key={f.key}
                    type="button"
                    className="dt1-fcard"
                    data-dt1-filter={f.key}
                    aria-pressed={filter === f.key}
                    style={{ "--dt1-i": i, ...f.style }}
                    onClick={() => {
                      setFilter(f.key);
                      setPage(1);
                    }}
                  >
                    <span className="dt1-fcard-dot" aria-hidden="true" />
                    <span className="dt1-fcard-name">{f.label}</span>
                    <span className="dt1-fcard-n">{processes.filter(f.test).length}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="dt1-bulk" aria-live="polite">
              <span className="dt1-bulk-n">{selected.size} selected</span>
              <span className="dt1-spacer" />
              <button type="button" className="dt1-btn dt1-btn--ghost" onClick={() => setSelected(new Set())}>
                <X aria-hidden="true" />
                Clear
              </button>
              <button
                type="button"
                className="dt1-btn dt1-btn--danger"
                onClick={() => setConfirm(selectedList)}
                disabled={!selectedList.length}
              >
                <SquareTerminal aria-hidden="true" />
                End selected
              </button>
            </div>
          </div>

          <div
            className="dt1-tablewrap"
            ref={wrapRef}
            onPointerLeave={() => setMarker((m) => ({ ...m, on: false }))}
          >
            <div
              className="dt1-marker"
              data-on={marker.on ? "1" : "0"}
              aria-hidden="true"
              style={{ height: marker.height, translate: `0 ${marker.top}px` }}
            />

            {loading ? (
              <div className="dt1-skel" aria-hidden="true">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="dt1-skel-row" />
                ))}
              </div>
            ) : sorted.length === 0 ? (
              <div className="dt1-empty">
                <span className="dt1-empty-ico">
                  <SquareTerminal aria-hidden="true" />
                </span>
                <span className="dt1-empty-t">No processes match this filter</span>
                <p className="dt1-empty-p">
                  Try another filter or clear the search. Your agent reports every process it can see on the PC.
                </p>
              </div>
            ) : (
              <table className="dt1-table">
                <thead className="dt1-thead">
                  <tr>
                    <th className="dt1-th dt1-th--pick" scope="col">
                      <span className="dt1-sr">Select</span>
                    </th>
                    <th className="dt1-th dt1-th--name" scope="col" aria-sort={sort.key === "name" ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}>
                      {sortBtn("name", "Process")}
                    </th>
                    <th className="dt1-th dt1-th--pid" scope="col" aria-sort={sort.key === "pid" ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}>
                      {sortBtn("pid", "PID")}
                    </th>
                    <th className="dt1-th dt1-th--title" scope="col">
                      Window
                    </th>
                    <th className="dt1-th dt1-th--cpu" scope="col" aria-sort={sort.key === "cpu" ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}>
                      {sortBtn("cpu", "CPU")}
                    </th>
                    <th className="dt1-th dt1-th--mem" scope="col" aria-sort={sort.key === "mem" ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}>
                      {sortBtn("mem", "Memory")}
                    </th>
                    <th className="dt1-th dt1-th--status" scope="col" aria-sort={sort.key === "band" ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}>
                      {sortBtn("band", "Status")}
                    </th>
                  </tr>
                </thead>
                <tbody className="dt1-tbody">
                  {pageRows.map((p, i) => {
                    const band = BANDS[bandOf(p)];
                    const isPending = pendingPids?.has(p.pid);
                    const isPicked = selected.has(p.pid);
                    const cpuTone = p.cpu >= 25 ? "hot" : p.cpu >= 10 ? "warn" : "";
                    const memTone = p.mem_mb >= 1500 ? "hot" : p.mem_mb >= 500 ? "warn" : "";
                    return (
                      <tr
                        key={p.pid}
                        className={cn("dt1-row", isPicked && "dt1-row--sel")}
                        style={{ "--dt1-i": i }}
                        onPointerEnter={(e) => moveMarker(e.currentTarget)}
                      >
                        <td className="dt1-cell dt1-cell--pick">
                          <span className="dt1-rowline" aria-hidden="true" />
                          <label className="dt1-check">
                            <input
                              type="checkbox"
                              className="dt1-check-input"
                              checked={isPicked}
                              onChange={() => togglePick(p.pid)}
                              aria-label={`Select ${p.name} (PID ${p.pid})`}
                            />
                            <span className="dt1-check-box" aria-hidden="true">
                              <svg className="dt1-check-icon" viewBox="0 0 24 24" aria-hidden="true">
                                <path d="M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
                              </svg>
                            </span>
                          </label>
                        </td>
                        <td className="dt1-cell dt1-cell--name">
                          <span className="dt1-avatar" aria-hidden="true">
                            {initials(p.name)}
                          </span>
                          <span className="dt1-name">{p.name}</span>
                        </td>
                        <td className="dt1-cell dt1-cell--pid">
                          <span className="dt1-pid">{p.pid}</span>
                        </td>
                        <td className="dt1-cell dt1-cell--title">
                          <span className={cn("dt1-title-cell", !p.title && "dt1-title-cell--empty")}>
                            {p.title || "background"}
                          </span>
                        </td>
                        <td className="dt1-cell dt1-cell--cpu">
                          <div className="dt1-metric">
                            <div className="dt1-metric-top">
                              <span className="dt1-metric-label">CPU</span>
                              <span className={cn("dt1-metric-val", cpuTone === "warn" && "dt1-metric-val--warn", cpuTone === "hot" && "dt1-metric-val--hot")}>
                                {fmtCpu(p.cpu)}
                              </span>
                            </div>
                            <div className={cn("dt1-bar", cpuTone === "warn" && "dt1-bar--warn", cpuTone === "hot" && "dt1-bar--hot")}>
                              <span style={{ width: `${Math.min(100, p.cpu ?? 0)}%` }} />
                            </div>
                          </div>
                        </td>
                        <td className="dt1-cell dt1-cell--mem">
                          <div className="dt1-metric">
                            <div className="dt1-metric-top">
                              <span className="dt1-metric-label">RAM</span>
                              <span className={cn("dt1-metric-val", memTone === "warn" && "dt1-metric-val--warn", memTone === "hot" && "dt1-metric-val--hot")}>
                                {fmtMb(p.mem_mb ?? 0)}
                              </span>
                            </div>
                            <div className={cn("dt1-bar dt1-bar--mem", memTone === "warn" && "dt1-bar--warn", memTone === "hot" && "dt1-bar--hot")}>
                              <span style={{ width: `${Math.min(100, ((p.mem_mb ?? 0) / 4096) * 100)}%` }} />
                            </div>
                          </div>
                        </td>
                        <td className="dt1-cell dt1-cell--status">
                          <span className={cn("dt1-badge", band.cls)}>{band.label}</span>
                          <button
                            type="button"
                            className="dt1-endbtn"
                            disabled={isPending}
                            onClick={() => setConfirm([p])}
                            aria-label={`End ${p.name}`}
                          >
                            {isPending ? "Ending…" : "End task"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          <div className="dt1-foot">
            <div className="dt1-range">{rangeText}</div>
            <div className="dt1-meter" aria-hidden="true">
              <span className="dt1-meter-fill" style={{ width: `${Math.round(meterPct * 1000) / 10}%` }} />
            </div>
            <div className="dt1-pager">
              <button
                type="button"
                className="dt1-page"
                aria-label="Previous page"
                disabled={safePage <= 1}
                onClick={() => setPage(safePage - 1)}
              >
                <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M10 3.5 5.5 8l4.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              {Array.from({ length: pages }).map((_, i) => (
                <button
                  key={i}
                  type="button"
                  className="dt1-page"
                  aria-current={safePage === i + 1 ? "page" : undefined}
                  onClick={() => setPage(i + 1)}
                >
                  {i + 1}
                </button>
              ))}
              <button
                type="button"
                className="dt1-page"
                aria-label="Next page"
                disabled={safePage >= pages}
                onClick={() => setPage(safePage + 1)}
              >
                <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M6 3.5 10.5 8 6 12.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
          </div>

          <div className="dt1-toast" data-dt1-toast={toast ? "on" : "off"} role="status" aria-live="polite">
            <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="m3 8.5 3.2 3.2L13 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>{toast}</span>
          </div>
        </div>
      </div>

      <AlertDialog open={!!confirm?.length} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm?.length === 1 ? `End “${confirm[0].name}”?` : `End ${confirm?.length} processes?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.length === 1 ? (
                <>
                  PID {confirm[0].pid} · {fmtCpu(confirm[0].cpu)} CPU · {fmtMb(confirm[0].mem_mb ?? 0)} memory. The
                  program closes immediately and any unsaved work is lost.
                </>
              ) : (
                <>All selected processes close immediately. Any unsaved work in them is lost.</>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => runEnd(confirm)}
            >
              End task
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
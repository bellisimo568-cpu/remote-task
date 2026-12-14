import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowUp, FolderSearch, Home, Loader2, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Panel from "@/components/dashboard/Panel";
import FileResultItem from "@/components/files/FileResultItem";
import { getFileSearch, queueFileSearch } from "@/lib/server-fns";

function parentPath(path) {
  if (!path) return "";
  const trimmed = path.replace(/[\\/]+$/, "");
  const cut = trimmed.lastIndexOf("\\");
  if (cut <= 0) return "";
  const parent = trimmed.slice(0, cut);
  return parent.endsWith(":") ? `${parent}\\` : parent;
}

// Browses the whole PC: quick places and drives, then every folder down to the files.
export default function FileExplorer({ deviceId, online, openingTarget, onOpen }) {
  const [query, setQuery] = useState("");
  const [commandId, setCommandId] = useState(null);
  const [view, setView] = useState({ path: "", query: "" });
  const [error, setError] = useState("");
  const [timedOut, setTimedOut] = useState(false);

  // A PC that is not listening must not leave the panel spinning forever.
  useEffect(() => {
    if (!commandId) return;
    setTimedOut(false);
    const timer = setTimeout(() => setTimedOut(true), 30000);
    return () => clearTimeout(timer);
  }, [commandId]);

  const load = useMutation({
    mutationFn: (vars) => queueFileSearch({ data: { deviceId, path: vars.path, query: vars.query } }),
    onSuccess: (res, vars) => {
      setError("");
      setView(vars);
      setCommandId(res.id);
    },
    onError: (err) => setError(err?.message || "Could not read this folder."),
  });

  const go = (nextPath, nextQuery = "") => {
    if (!deviceId || !online) return;
    setQuery(nextQuery);
    setCommandId(null);
    load.mutate({ path: nextPath, query: nextQuery });
  };

  // Opening the panel starts at "This PC".
  useEffect(() => {
    if (!deviceId || !online) return;
    setQuery("");
    setCommandId(null);
    load.mutate({ path: "", query: "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deviceId, online]);

  const { data } = useQuery({
    queryKey: ["file-search", commandId],
    queryFn: () => getFileSearch({ data: { commandId } }),
    enabled: !!commandId,
    refetchInterval: (q) => {
      const status = q.state.data?.status;
      return !status || status === "pending" || status === "sent" ? 1500 : false;
    },
  });

  const status = data?.status;
  const results = data?.results ?? [];
  const waiting = !!commandId && (!status || status === "pending" || status === "sent");
  const busy = load.isPending || (waiting && !timedOut);
  const searchMode = !!view.query;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? results.filter((f) => String(f.name || "").toLowerCase().includes(q)) : results;
    return list.slice(0, 200);
  }, [results, query]);

  const segments = useMemo(() => {
    if (!view.path) return [];
    const parts = view.path.split("\\").filter(Boolean);
    return parts.map((part, i) => ({
      label: part,
      path: i === 0 ? `${part}\\` : parts.slice(0, i + 1).join("\\"),
    }));
  }, [view.path]);

  const submit = (event) => {
    event.preventDefault();
    if (busy) return;
    const q = query.trim();
    if (q.length >= 2) go("", q);
    else if (!q) go("");
  };

  return (
    <Panel
      icon={FolderSearch}
      title="Files"
      aside={
        <span className="text-[0.625rem] tabular-nums text-muted-foreground">
          {busy ? "reading…" : `${filtered.length} items`}
        </span>
      }
    >
      <div className="flex items-center gap-1.5 px-3.5 pt-3">
        <Button
          type="button"
          size="icon"
          variant="outline"
          className="h-7 w-7 shrink-0"
          onClick={() => go("")}
          disabled={!online || busy}
          aria-label="This PC"
        >
          <Home className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="outline"
          className="h-7 w-7 shrink-0"
          onClick={() => go(parentPath(view.path))}
          disabled={!online || busy || !view.path}
          aria-label="Up one folder"
        >
          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
        <div className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap text-[0.6875rem] text-muted-foreground">
          {searchMode ? (
            <span className="inline-flex items-center gap-1 rounded bg-secondary/60 px-1.5 py-0.5 text-foreground">
              Search “{view.query}”
              <button type="button" onClick={() => go("")} className="text-muted-foreground hover:text-foreground" aria-label="Clear search">
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ) : (
            <>
              <button
                type="button"
                onClick={() => go("")}
                className="rounded px-1 py-0.5 hover:bg-secondary/60 hover:text-foreground"
              >
                This PC
              </button>
              {segments.map((segment) => (
                <span key={segment.path}>
                  <span className="px-0.5">\</span>
                  <button
                    type="button"
                    onClick={() => go(segment.path)}
                    className="rounded px-1 py-0.5 hover:bg-secondary/60 hover:text-foreground"
                  >
                    {segment.label}
                  </button>
                </span>
              ))}
            </>
          )}
        </div>
      </div>

      <form onSubmit={submit} className="flex items-center gap-2 px-3.5 pt-2.5">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search the whole PC, e.g. invoice"
            aria-label="Search every file and folder on the PC"
            className="h-8 pl-8 text-[0.75rem]"
            disabled={!online}
          />
        </div>
        <Button type="submit" size="sm" className="h-8 px-2.5 text-[0.625rem]" disabled={!online || busy}>
          Search
        </Button>
      </form>

      {error && <p className="px-3.5 pt-2 text-[0.625rem] text-destructive">{error}</p>}

      <ul className="mt-2 max-h-72 overflow-y-auto px-1.5 pb-2">
        {!online && (
          <li className="px-2 py-4 text-[0.6875rem] leading-relaxed text-muted-foreground">
            This PC is not connected. Start the agent on it again to browse its files.
          </li>
        )}
        {online && busy && (
          <li className="flex items-center gap-2 px-2 py-4 text-[0.6875rem] text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
            {searchMode ? "Searching the PC…" : "Reading this folder…"}
          </li>
        )}
        {online && waiting && timedOut && (
          <li className="px-2 py-4 text-[0.6875rem] text-muted-foreground">
            The PC did not answer. Check the agent is running on it, then try again.
          </li>
        )}
        {online && !busy && status === "failed" && (
          <li className="px-2 py-4 text-[0.6875rem] text-destructive">
            {data?.message || "The PC could not read this folder."}
          </li>
        )}
        {online && !busy && !error && status === "done" && !results.length && (
          <li className="px-2 py-4 text-[0.6875rem] leading-relaxed text-muted-foreground">
            {searchMode ? `No file or folder matches “${view.query}”.` : "This folder is empty."}
          </li>
        )}
        {online && !busy && results.length > 0 && !filtered.length && (
          <li className="px-2 py-4 text-[0.6875rem] text-muted-foreground">Nothing here matches “{query}”.</li>
        )}
        {filtered.map((file) => (
          <FileResultItem
            key={file.path}
            file={file}
            online={online}
            openingTarget={openingTarget}
            onOpen={onOpen}
            onOpenFolder={(folder) => go(folder.path)}
          />
        ))}
      </ul>
    </Panel>
  );
}
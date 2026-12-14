import { Cpu, Flame, HardDrive, Layers, Monitor, Radio } from "lucide-react";
import Sparkline from "./Sparkline";
import { cn } from "@/lib/utils";

const fmtMb = (v) => (v >= 1024 ? `${(v / 1024).toFixed(1)} GB` : `${Math.round(v)} MB`);

function tone(value) {
  if (value >= 80) return "hot";
  if (value >= 50) return "warn";
  return "ok";
}

function Gauge({ label, value, detail, history, icon: Icon }) {
  const t = tone(value);
  return (
    <div className="px-3.5 py-3">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[0.625rem] font-medium uppercase tracking-[0.12em] text-muted-foreground">
          <Icon className="h-3 w-3" aria-hidden="true" />
          {label}
        </span>
        <span
          className={cn(
            "font-heading text-base font-semibold leading-none tabular-nums",
            t === "hot" && "text-destructive",
            t === "warn" && "text-[hsl(var(--chart-3))]",
            t === "ok" && "text-foreground",
          )}
        >
          {Math.round(value)}%
        </span>
      </div>

      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-500",
            t === "hot" && "bg-destructive",
            t === "warn" && "bg-[hsl(var(--chart-3))]",
            t === "ok" && "bg-primary",
          )}
          style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
        />
      </div>

      {history?.length > 1 && (
        <Sparkline
          values={history}
          color={t === "hot" ? "#ef4444" : t === "warn" ? "#f59e0b" : "#3b82f6"}
          className="mt-2 h-7 w-full"
        />
      )}
      {detail && <p className="mt-1.5 text-[0.625rem] text-muted-foreground">{detail}</p>}
    </div>
  );
}

// One panel: identity, live load, and the heaviest processes.
export default function MetricPanel({ device, processes = [] }) {
  const top = [...processes].sort((a, b) => b.cpu - a.cpu || b.mem_mb - a.mem_mb).slice(0, 4);
  const online = device?.status === "online";
  const history = device?.history ?? [];

  return (
    <aside className="min-w-0 overflow-hidden rounded-xl border border-border/70 bg-card">
      <div className="flex items-center gap-2.5 border-b border-border/70 px-3.5 py-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
          <Monitor className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-heading text-sm font-semibold leading-tight text-foreground">
            {device?.name || "No PC"}
          </p>
          <p className="truncate text-[0.625rem] text-muted-foreground">{device?.hostname || "—"}</p>
        </div>
        <span
          className={cn(
            "flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[0.5625rem] font-medium uppercase tracking-[0.08em]",
            online
              ? "border-[hsl(var(--chart-2)/0.35)] bg-[hsl(var(--chart-2)/0.12)] text-[hsl(var(--chart-2))]"
              : "border-border bg-secondary text-muted-foreground",
          )}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
          {online ? "On" : "Off"}
        </span>
      </div>

      <dl className="grid grid-cols-2 divide-x divide-border/70 border-b border-border/70 text-[0.6875rem]">
        <div className="px-3.5 py-2">
          <dt className="text-[0.5625rem] uppercase tracking-[0.1em] text-muted-foreground">Agent</dt>
          <dd className="mt-0.5 font-medium text-foreground">{online ? "Reporting" : "Silent"}</dd>
        </div>
        <div className="px-3.5 py-2">
          <dt className="text-[0.5625rem] uppercase tracking-[0.1em] text-muted-foreground">Processes</dt>
          <dd className="mt-0.5 flex items-center gap-1.5 font-medium tabular-nums text-foreground">
            <Layers className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
            {device?.process_count ?? processes.length}
          </dd>
        </div>
      </dl>

      <div className="divide-y divide-border/70 border-b border-border/70">
        <Gauge
          label="CPU load"
          value={device?.cpu_percent ?? 0}
          icon={Cpu}
          history={history.map((h) => h.cpu)}
          detail={online ? "Whole machine, last 2 minutes" : "Waiting for agent heartbeat"}
        />
        <Gauge
          label="Memory"
          value={device?.memory_percent ?? 0}
          icon={HardDrive}
          history={history.map((h) => h.mem)}
          detail={
            device?.memory_total_mb
              ? `${fmtMb(device.memory_used_mb)} of ${fmtMb(device.memory_total_mb)} used`
              : "No memory data yet"
          }
        />
      </div>

      <div className="px-3.5 py-3">
        <div className="flex items-center gap-1.5">
          <Flame className="h-3 w-3 text-[hsl(var(--chart-3))]" aria-hidden="true" />
          <h2 className="font-heading text-[0.625rem] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Top consumers
          </h2>
        </div>
        <ul className="mt-2.5 space-y-2.5">
          {top.length === 0 && <li className="text-[0.6875rem] text-muted-foreground">No process data yet.</li>}
          {top.map((p) => (
            <li key={p.pid} className="min-w-0">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-[0.75rem] font-medium text-foreground">{p.name}</span>
                <span className="shrink-0 text-[0.6875rem] tabular-nums text-muted-foreground">
                  {p.cpu.toFixed(0)}% · {fmtMb(p.mem_mb)}
                </span>
              </div>
              <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-secondary">
                <div className="h-full rounded-full bg-primary/70" style={{ width: `${Math.min(100, p.cpu)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex items-center gap-1.5 border-t border-border/70 px-3.5 py-2 text-[0.625rem] text-muted-foreground">
        <Radio className="h-3 w-3 shrink-0" aria-hidden="true" />
        Agent refreshes every 5 seconds
      </div>
    </aside>
  );
}
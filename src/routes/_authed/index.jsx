import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Flame, Loader2, Monitor, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import DeviceControls from "@/components/dashboard/DeviceControls";
import LiveScreen from "@/components/dashboard/LiveScreen";
import FileExplorer from "@/components/files/FileExplorer";
import MetricPanel from "@/components/dashboard/MetricPanel";
import ProcessTable from "@/components/process/ProcessTable";
import { getDeviceState, listDevices, queueDeviceAction, queueKill } from "@/lib/server-fns";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/")({
  head: () => ({
    meta: [
      { title: "Console — Taskwatch" },
      { name: "description", content: "Live CPU, memory and process control for your PC, from any browser." },
    ],
  }),
  component: ConsolePage,
});

function ConsolePage() {
  const queryClient = useQueryClient();
  const [activeId, setActiveId] = useState(null);
  const [notice, setNotice] = useState("");

  const { data: devices = [], isLoading: devicesLoading } = useQuery({
    queryKey: ["devices"],
    queryFn: () => listDevices(),
    refetchInterval: 15000,
  });

  useEffect(() => {
    if (!devices.length) {
      if (activeId) setActiveId(null);
      return;
    }
    if (!activeId || !devices.some((d) => d.id === activeId)) setActiveId(devices[0].id);
  }, [devices, activeId]);

  const { data: device, isLoading: deviceLoading } = useQuery({
    queryKey: ["device", activeId],
    queryFn: () => getDeviceState({ data: { deviceId: activeId } }),
    enabled: !!activeId,
    refetchInterval: 4000,
  });

  const killMutation = useMutation({
    mutationFn: (list) =>
      queueKill({
        data: {
          deviceId: activeId,
          processes: list.map((p) => ({ pid: p.pid, name: String(p.name || "process") })),
        },
      }),
    onSuccess: (_res, list) => {
      setNotice(
        list.length === 1
          ? `End-task sent for ${list[0].name}. Waiting for the PC to confirm.`
          : `End-task sent for ${list.length} processes. Waiting for the PC to confirm.`,
      );
      queryClient.invalidateQueries({ queryKey: ["device", activeId] });
    },
    onError: (err) => setNotice(err?.message || "Could not reach the server. Try again."),
  });

  const actionMutation = useMutation({
    mutationFn: ({ label, ...action }) => queueDeviceAction({ data: { deviceId: activeId, ...action } }),
    onSuccess: (_res, payload) => {
      const messages = {
        shutdown: "Shut-down sent. The PC goes offline in a few seconds.",
        wifi_off: payload.duration
          ? `Wi-Fi disconnect sent. It reconnects by itself in ${payload.duration} minutes.`
          : "Wi-Fi disconnect sent. The PC stays offline until Wi-Fi is on again.",
        wifi_on: "Reconnect command sent.",
        launch: `Opening ${payload.label || "the app"} on the PC.`,
      };
      setNotice(messages[payload.action] || "Command sent.");
      queryClient.invalidateQueries({ queryKey: ["device", activeId] });
    },
    onError: (err) => setNotice(err?.message || "Could not reach the server. Try again."),
  });

  const processes = device?.processes ?? [];
  const pendingPids = new Set(
    (device?.commands ?? []).filter((c) => c.status === "pending" || c.status === "sent").map((c) => c.pid),
  );
  const heavy = processes.filter((p) => p.cpu >= 25 || p.mem_mb >= 1500).slice(0, 8);
  const online = device?.status === "online";

  const handleEndTask = (list) => {
    if (!list?.length || !activeId) return;
    killMutation.mutate(list);
  };

  const handleAction = (action, extra = {}) => {
    if (!activeId || !online) return;
    actionMutation.mutate({ action, ...extra });
  };

  if (devicesLoading) {
    return (
      <div className="mx-auto flex max-w-[1500px] items-center gap-2 px-4 py-10 text-xs text-muted-foreground sm:px-6">
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        Loading your devices…
      </div>
    );
  }

  if (!devices.length) {
    return (
      <div className="mx-auto max-w-[1500px] px-4 py-10 sm:px-6">
        <div className="mx-auto max-w-lg rounded-xl border border-dashed border-border bg-card p-8 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl border border-primary/25 bg-primary/10 text-primary">
            <Monitor className="h-5 w-5" aria-hidden="true" />
          </span>
          <h1 className="mt-4 font-heading text-lg font-semibold text-foreground">Connect your PC</h1>
          <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-muted-foreground">
            Add the computer you want to watch, then run the one-line agent on it. From that moment its processes show
            up here — CPU, memory, and an end-task button for each one.
          </p>
          <div className="mt-5 flex justify-center">
            <Button asChild size="sm" className="gap-1.5 text-xs">
              <Link to="/devices">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add a PC
              </Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="sticky top-14 z-30 border-b border-border/70 bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Monitor className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            {devices.length > 1 ? (
              <select
                value={activeId ?? ""}
                onChange={(e) => setActiveId(e.target.value)}
                aria-label="Active PC"
                className="max-w-[180px] truncate rounded-md border border-border bg-card px-1.5 py-1 font-heading text-sm font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="truncate font-heading text-sm font-semibold text-foreground">{devices[0].name}</span>
            )}
            <span
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[0.625rem] font-medium",
                online
                  ? "border-[hsl(var(--chart-2)/0.35)] bg-[hsl(var(--chart-2)/0.12)] text-[hsl(var(--chart-2))]"
                  : "border-border bg-secondary text-muted-foreground",
              )}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
              {online ? "Live" : "Offline"}
            </span>
          </div>

          <span className="hidden truncate text-[0.6875rem] text-muted-foreground lg:inline">
            {device?.hostname || "waiting for first report"} · agent every 5s
          </span>

          <div className="ml-auto flex items-center gap-2">
            <div className="flex items-center divide-x divide-border/70 overflow-hidden rounded-lg border border-border/70 bg-card text-[0.625rem] tabular-nums text-muted-foreground">
              <span className="px-2.5 py-1">
                CPU <span className="font-semibold text-foreground">{Math.round(device?.cpu_percent ?? 0)}%</span>
              </span>
              <span className="px-2.5 py-1">
                RAM <span className="font-semibold text-foreground">{Math.round(device?.memory_percent ?? 0)}%</span>
              </span>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 border-destructive/45 bg-destructive/10 text-[0.6875rem] text-destructive hover:bg-destructive/20 hover:text-destructive"
              onClick={() => handleEndTask(heavy)}
              disabled={!online || !heavy.length || killMutation.isPending}
            >
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              End heavy tasks
            </Button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1500px] px-4 pb-16 pt-4 sm:px-6">
        {notice && (
          <div className="mb-3 flex items-start gap-2 rounded-xl border border-[hsl(var(--chart-3)/0.35)] bg-[hsl(var(--chart-3)/0.1)] px-3 py-2 text-[0.6875rem] text-foreground">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[hsl(var(--chart-3))]" aria-hidden="true" />
            <p className="min-w-0 flex-1">{notice}</p>
            <button
              type="button"
              onClick={() => setNotice("")}
              className="shrink-0 rounded p-0.5 text-muted-foreground hover:text-foreground"
              aria-label="Dismiss"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {!online && (
          <div className="mb-3 flex items-start gap-2 rounded-xl border border-border bg-card px-3 py-2 text-[0.6875rem] text-muted-foreground">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p>
                This PC has not reported in the last 25 seconds. Start the agent on it again — the setup command is on
                the Devices page.
              </p>
              {device?.agent_error && (
                <div className="mt-2 rounded-lg border border-destructive/40 bg-destructive/10 p-2">
                  <p className="text-[0.625rem] uppercase tracking-[0.1em] text-destructive">Agent error</p>
                  <p className="mt-1 break-words font-mono text-[0.625rem] leading-relaxed text-foreground">
                    {device.agent_error}
                  </p>
                </div>
              )}
            </div>
            <Link to="/devices" className="shrink-0 font-medium text-primary hover:underline">
              Devices
            </Link>
          </div>
        )}

        <div className="mb-4">
          <LiveScreen deviceId={activeId} online={online} />
        </div>

        <div className="mb-4 grid items-start gap-4 lg:grid-cols-[minmax(240px,25%)_minmax(0,1fr)]">
          <MetricPanel device={device} processes={processes} />
          <ProcessTable
            processes={processes}
            pendingPids={pendingPids}
            onEndTask={handleEndTask}
            loading={deviceLoading && !processes.length}
          />
        </div>

        <div className="grid items-start gap-4 md:grid-cols-2">
          <FileExplorer
            deviceId={activeId}
            online={online}
            openingTarget={actionMutation.isPending ? actionMutation.variables?.target ?? "" : ""}
            onOpen={(file) => handleAction("launch", { target: file.path, label: file.name })}
          />
          <DeviceControls device={device} online={online} busy={actionMutation.isPending} onAction={handleAction} />
        </div>
      </div>
    </div>
  );
}
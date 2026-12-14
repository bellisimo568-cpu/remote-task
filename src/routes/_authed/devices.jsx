import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Loader2, Monitor, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
import AddDeviceDialog from "@/components/devices/AddDeviceDialog";
import SetupPanel from "@/components/devices/SetupPanel";
import { deleteDevice, getAgentToken, listDevices } from "@/lib/server-fns";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/devices")({
  head: () => ({
    meta: [
      { title: "Devices — Taskwatch" },
      { name: "description", content: "Connect the PCs you want to monitor and control from Taskwatch." },
    ],
  }),
  component: DevicesPage,
});

function DevicesPage() {
  const queryClient = useQueryClient();
  const [setupFor, setSetupFor] = useState(null);
  const [setupToken, setSetupToken] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);

  const { data: devices = [], isLoading } = useQuery({
    queryKey: ["devices"],
    queryFn: () => listDevices(),
    refetchInterval: 15000,
  });

  const tokenMutation = useMutation({
    mutationFn: (deviceId) => getAgentToken({ data: { deviceId } }),
    onSuccess: (res) => setSetupToken(res.token),
  });

  const removeMutation = useMutation({
    mutationFn: (deviceId) => deleteDevice({ data: { deviceId } }),
    onSuccess: (_res, deviceId) => {
      setDeleteTarget(null);
      queryClient.setQueryData(["devices"], (old) =>
        Array.isArray(old) ? old.filter((d) => d.id !== deviceId) : old,
      );
      queryClient.invalidateQueries({ queryKey: ["devices"] });
      queryClient.invalidateQueries({ queryKey: ["device"] });
    },
  });

  const openSetup = (device) => {
    setSetupFor(device);
    setSetupToken("");
    tokenMutation.mutate(device.id);
  };

  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-20 pt-6 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight text-foreground">Devices</h1>
          <p className="mt-1 max-w-lg text-xs leading-relaxed text-muted-foreground">
            Each PC runs a small PowerShell agent that reports its processes. Add the PC, run the agent once, and
            control it from anywhere.
          </p>
        </div>
        <AddDeviceDialog />
      </div>

      {isLoading ? (
        <div className="mt-8 flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          Loading devices…
        </div>
      ) : devices.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center">
          <span className="mx-auto grid h-11 w-11 place-items-center rounded-xl border border-primary/25 bg-primary/10 text-primary">
            <Monitor className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 className="mt-3 font-heading text-base font-semibold text-foreground">No PC connected yet</h2>
          <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-muted-foreground">
            Add your PC to get a one-line install command. Nothing to install permanently — the agent runs while its
            window stays open.
          </p>
          <div className="mt-4 flex justify-center">
            <AddDeviceDialog />
          </div>
        </div>
      ) : (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {devices.map((device) => (
            <li key={device.id} className="rounded-2xl border border-border/80 bg-card p-4">
              <div className="flex items-start gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-border bg-background/60 text-muted-foreground">
                  <Monitor className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h2 className="truncate font-heading text-sm font-semibold text-foreground">{device.name}</h2>
                    <span
                      className={cn(
                        "flex shrink-0 items-center gap-1.5 rounded-full border px-1.5 py-0.5 text-[0.5625rem] font-medium uppercase tracking-wide",
                        device.status === "online"
                          ? "border-[hsl(var(--chart-2)/0.35)] bg-[hsl(var(--chart-2)/0.12)] text-[hsl(var(--chart-2))]"
                          : "border-border bg-secondary text-muted-foreground",
                      )}
                    >
                      <span className="h-1 w-1 rounded-full bg-current" aria-hidden="true" />
                      {device.status === "online" ? "Online" : "Offline"}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[0.6875rem] text-muted-foreground">
                    {device.hostname || "Waiting for first report"}
                  </p>
                  <p className="mt-1 text-[0.625rem] text-muted-foreground">
                    Last report: {timeAgo(device.last_seen)} · {device.process_count || 0} processes
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1.5 text-[0.6875rem]"
                  onClick={() => openSetup(device)}
                >
                  <KeyRound className="h-3 w-3" aria-hidden="true" />
                  Setup command
                </Button>
                <Link
                  to="/"
                  className="inline-flex h-7 items-center rounded-md px-2 text-[0.6875rem] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  Open console
                </Link>
                <Button
                  size="sm"
                  variant="ghost"
                  className="ml-auto h-7 gap-1.5 text-[0.6875rem] text-muted-foreground hover:text-destructive"
                  onClick={() => setDeleteTarget(device)}
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={!!setupFor} onOpenChange={(next) => !next && setSetupFor(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-heading">
              {setupFor ? `Connect ${setupFor.name}` : "Connect a PC"}
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              Run this once on the PC. Re-running it later reconnects the same device.
            </DialogDescription>
          </DialogHeader>
          {setupToken ? (
            <SetupPanel deviceName={setupFor?.name || "your PC"} token={setupToken} />
          ) : (
            <div className="flex items-center gap-2 py-6 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              Preparing the command…
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(next) => !next && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {deleteTarget?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              The console stops showing this PC and its agent token stops working. The agent window on the PC can be
              closed. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => removeMutation.mutate(deleteTarget.id)}
            >
              Remove device
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
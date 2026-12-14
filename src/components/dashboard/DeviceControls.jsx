import { useState } from "react";
import { AlertTriangle, Loader2, Power, Wifi, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import Panel from "@/components/dashboard/Panel";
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
import { cn } from "@/lib/utils";

const WIFI_OPTIONS = [
  { minutes: 2, label: "2 min" },
  { minutes: 5, label: "5 min" },
  { minutes: 15, label: "15 min" },
  { minutes: 0, label: "Stay off" },
];

export default function DeviceControls({ device, online, busy, onAction }) {
  const [shutdownOpen, setShutdownOpen] = useState(false);
  const [wifiOpen, setWifiOpen] = useState(false);
  const [minutes, setMinutes] = useState(5);

  const connected = !!device?.wifi_connected;
  const ssid = device?.wifi_ssid || "";
  const lastWifi = (device?.commands ?? []).find((c) => c.action === "wifi_off" || c.action === "wifi_on");

  return (
    <Panel
      title="Power &amp; network"
      aside={busy ? <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" aria-hidden="true" /> : null}
    >
      <div className="divide-y divide-border/70">
        <div className="flex items-center gap-2.5 px-3 py-2.5">
          <span
            className={cn(
              "grid h-7 w-7 shrink-0 place-items-center rounded-lg border",
              connected
                ? "border-[hsl(var(--chart-2)/0.35)] bg-[hsl(var(--chart-2)/0.12)] text-[hsl(var(--chart-2))]"
                : "border-border bg-secondary text-muted-foreground",
            )}
          >
            {connected ? <Wifi className="h-3.5 w-3.5" aria-hidden="true" /> : <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[0.75rem] text-foreground">{connected ? ssid || "Wi-Fi connected" : "Not on Wi-Fi"}</p>
            <p
              className={cn(
                "truncate text-[0.625rem]",
                lastWifi?.status === "failed" ? "text-destructive" : "text-muted-foreground",
              )}
              title={lastWifi?.message || undefined}
            >
              {lastWifi?.message ||
                (connected ? "Disconnecting cuts the PC's link to this console." : "Wi-Fi is off or not in use.")}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {!connected && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2 text-[0.6875rem]"
                disabled={!online || busy || !ssid}
                onClick={() => onAction("wifi_on", { target: ssid, duration: 0, label: "Wi-Fi" })}
              >
                Reconnect
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2 text-[0.6875rem]"
              disabled={!online || busy}
              onClick={() => setWifiOpen(true)}
            >
              Disconnect
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-2.5 px-3 py-2.5">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-destructive/30 bg-destructive/10 text-destructive">
            <Power className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[0.75rem] text-foreground">Shut down</p>
            <p className="truncate text-[0.625rem] text-muted-foreground">Powers the PC off after 5 seconds.</p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 shrink-0 border-destructive/45 bg-destructive/10 px-2.5 text-[0.6875rem] text-destructive hover:bg-destructive/20 hover:text-destructive"
            disabled={!online || busy}
            onClick={() => setShutdownOpen(true)}
          >
            Shut down
          </Button>
        </div>
      </div>

      <AlertDialog open={shutdownOpen} onOpenChange={setShutdownOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Shut down {device?.name || "this PC"}?</AlertDialogTitle>
            <AlertDialogDescription>
              Windows closes everything and powers off in 5 seconds. Unsaved work is lost, and the PC stays offline
              until someone turns it on again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => onAction("shutdown", { target: "", duration: 0, label: "Shut down" })}
            >
              Shut down
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={wifiOpen} onOpenChange={setWifiOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disconnect {ssid || "Wi-Fi"}?</AlertDialogTitle>
            <AlertDialogDescription>
              While Wi-Fi is off this PC cannot reach the console. Pick when it should come back on its own.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="flex flex-wrap gap-1.5">
            {WIFI_OPTIONS.map((opt) => (
              <button
                key={opt.minutes}
                type="button"
                onClick={() => setMinutes(opt.minutes)}
                className={cn(
                  "rounded-md border px-2.5 py-1 text-[0.6875rem] transition-colors",
                  minutes === opt.minutes
                    ? "border-primary/50 bg-primary/15 text-foreground"
                    : "border-border bg-secondary/60 text-muted-foreground hover:text-foreground",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {minutes === 0 && (
            <p className="flex items-start gap-2 rounded-lg border border-[hsl(var(--chart-3)/0.35)] bg-[hsl(var(--chart-3)/0.1)] px-2.5 py-2 text-[0.6875rem] text-foreground">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[hsl(var(--chart-3))]" aria-hidden="true" />
              It stays offline until someone reconnects Wi-Fi on the PC itself.
            </p>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => onAction("wifi_off", { target: ssid, duration: minutes, label: "Wi-Fi" })}>
              Disconnect
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Panel>
  );
}
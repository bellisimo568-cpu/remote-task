import { MonitorPlay, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import Panel from "@/components/dashboard/Panel";
import LiveScreenFrame from "@/components/dashboard/LiveScreenFrame";
import useLiveScreen from "@/hooks/useLiveScreen";

export default function LiveScreen({ deviceId, online }) {
  const { live, toggle, data, error, waitingLong } = useLiveScreen(deviceId, online);
  return (
    <Panel
      icon={MonitorPlay}
      title="Live screen"
      aside={
        <>
          {live && (
            <span className="text-[0.625rem] tabular-nums text-muted-foreground">
              {data?.at ? `Frame ${new Date(data.at).toLocaleTimeString("en-GB", { timeZone: "UTC" })} UTC` : "waiting for a frame…"}
            </span>
          )}
          <Button size="sm" variant={live ? "outline" : "default"} className="h-7 gap-1.5 px-2.5 text-[0.625rem]" onClick={toggle} disabled={!online}>
            {live ? <Square className="h-3 w-3" aria-hidden="true" /> : <MonitorPlay className="h-3 w-3" aria-hidden="true" />}
            {live ? "Stop" : "Start live view"}
          </Button>
        </>
      }
    >
      {live ? (
        <LiveScreenFrame data={data} error={error} waitingLong={waitingLong} />
      ) : (
        <p className="px-3.5 py-4 text-[0.6875rem] leading-relaxed text-muted-foreground">
          Start the live view to watch the PC&apos;s screen here, refreshed about every 1.5 seconds. It stops as soon as
          you close it, so nothing is sent while you are not watching.
        </p>
      )}
    </Panel>
  );
}
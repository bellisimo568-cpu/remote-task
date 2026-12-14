import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { Image } from "@/components/ui/image";

export default function LiveScreenFrame({ data, error, waitingLong }) {
  const [brokenUrl, setBrokenUrl] = useState(null);
  const failed = !!data?.url && brokenUrl === data.url;
  const message = error?.message || data?.screen_error || (failed
    ? "The screen image could not be opened. Waiting for the next frame."
    : waitingLong
      ? "No frame arrived yet. Make sure the PC is unlocked and the latest agent is running."
      : "Waiting for the PC to send its screen — this starts within a few seconds.");
  const showFrame = data?.url && !data?.needs_update && !data?.screen_error && !error && !failed;
  return (
    <div className="relative aspect-video w-full overflow-hidden bg-background">
      {showFrame ? (
        <Image src={data.url} alt="Live screen of the PC" fittingType="fit" className="h-full w-full object-contain" onError={() => setBrokenUrl(data.url)} />
      ) : (
        <div role="status" className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center text-[0.6875rem] text-muted-foreground">
          {!error && !data?.screen_error && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          <p>{message}</p>
          {data?.needs_update && <Link to="/devices" className="text-primary underline underline-offset-4">Open Devices to update this PC’s agent</Link>}
        </div>
      )}
    </div>
  );
}
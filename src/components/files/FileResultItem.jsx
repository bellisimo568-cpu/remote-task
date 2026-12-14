import { ChevronRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fileMeta } from "@/components/files/fileTypes";
import { cn } from "@/lib/utils";

export default function FileResultItem({ file, online, openingTarget, onOpen, onOpenFolder }) {
  const meta = fileMeta(file.name, file.dir);
  const Icon = meta.Icon;
  const opening = openingTarget && openingTarget === file.path;

  if (file.dir) {
    return (
      <li>
        <button
          type="button"
          onClick={() => onOpenFolder(file)}
          disabled={!online}
          className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-secondary/60 disabled:opacity-60"
        >
          <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-md border border-border/70 bg-secondary/60", meta.tone)}>
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[0.75rem] text-foreground">{file.name}</span>
            <span className="block truncate text-[0.625rem] text-muted-foreground">{file.path}</span>
          </span>
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      </li>
    );
  }

  return (
    <li className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-secondary/60">
      <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-md border border-border/70 bg-secondary/60", meta.tone)}>
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.75rem] text-foreground">{file.name}</span>
        <span className="block truncate text-[0.625rem] text-muted-foreground">
          {meta.label} · {file.path}
        </span>
      </span>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="h-6 shrink-0 px-2 text-[0.625rem]"
        disabled={!online || !!openingTarget}
        onClick={() => onOpen(file)}
      >
        {opening ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> : "Open"}
      </Button>
    </li>
  );
}
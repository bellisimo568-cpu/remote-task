import { cn } from "@/lib/utils";

// One card style for the whole console: micro-label header, optional right slot, body below.
export default function Panel({ icon: Icon, title, aside, children, className, bodyClassName }) {
  return (
    <section className={cn("overflow-hidden rounded-xl border border-border/70 bg-card", className)}>
      <header className="flex min-h-[2.25rem] items-center justify-between gap-2 border-b border-border/70 px-3.5 py-2">
        <h2 className="flex min-w-0 items-center gap-1.5 font-heading text-[0.625rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          {Icon ? <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : null}
          <span className="truncate">{title}</span>
        </h2>
        {aside ? <div className="flex shrink-0 items-center gap-2">{aside}</div> : null}
      </header>
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}
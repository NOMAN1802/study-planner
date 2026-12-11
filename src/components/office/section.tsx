import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A titled panel; `flush` for lists that bring their own padding. */
export function Section({
  id,
  title,
  aside,
  flush,
  index = 0,
  children,
}: {
  id: string;
  title: string;
  aside?: ReactNode;
  flush?: boolean;
  index?: number;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={`${id}-title`}
      data-testid={`panel-${id}`}
      style={{ "--enter-index": index } as CSSProperties}
      className="enter flex min-w-0 flex-col rounded-sm border border-border bg-surface"
    >
      <header className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 pt-3 pb-2 sm:px-5">
        <h2
          id={`${id}-title`}
          className="font-display text-base font-medium tracking-tight text-fg"
        >
          {title}
        </h2>
        {aside ? <div className="text-xs text-fg-muted">{aside}</div> : null}
      </header>
      <div className={cn("flex-1", flush ? "pb-2" : "p-4 pt-1 sm:px-5")}>{children}</div>
    </section>
  );
}

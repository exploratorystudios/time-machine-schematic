// Collapsible, named groups for the plot's side panels. Open or closed is remembered per name.
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { ChevronRight, RotateCcw } from "@/components/icons";
import { cn } from "@/lib/utils";

export const useSections = create<{ closed: Record<string, boolean>; toggle: (id: string) => void }>()(
  persist(
    (set) => ({
      closed: {},
      toggle: (id) => set((s) => ({ closed: { ...s.closed, [id]: !s.closed[id] } })),
    }),
    { name: "tm-plot-sections", version: 1 },
  ),
);

/**
 * A titled group. `always` keeps it open with no toggle (Parameters). `panel` is the plot's own
 * side panel, whose rows bring their own padding; the inspector pads itself.
 */
export function Section({
  id,
  title,
  always,
  defaultClosed,
  onReset,
  panel,
  children,
}: {
  id: string;
  title: string;
  always?: boolean;
  defaultClosed?: boolean;
  onReset?: () => void;
  panel?: boolean;
  children: React.ReactNode;
}) {
  const flag = useSections((s) => s.closed[id]);
  const toggle = useSections((s) => s.toggle);
  const open = always || !(flag ?? defaultClosed ?? false);
  const head = "text-[11px] font-semibold tracking-wider text-ink-muted uppercase";
  return (
    <section data-section={id} data-open={open} className="flex flex-col">
      <div className={cn("flex min-h-9 items-center", panel && "pr-1.5 pl-1")}>
        {always ? (
          <h3 className={cn(head, "py-1.5", panel && "pl-1.5")}>{title}</h3>
        ) : (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => toggle(id)}
            className={cn(
              head,
              "flex min-w-0 flex-1 items-center gap-1.5 rounded py-2 text-left hover:text-ink [&_svg]:size-3.5",
            )}
          >
            <ChevronRight className={cn("shrink-0 transition-transform", open && "rotate-90")} />
            {title}
          </button>
        )}
        {onReset && open && (
          <button
            type="button"
            title={`Reset ${title.toLowerCase()}`}
            aria-label={`Reset ${title.toLowerCase()}`}
            onClick={onReset}
            className="ml-auto grid size-8 shrink-0 place-items-center rounded-control text-ink-muted hover:bg-ink/10 hover:text-ink [&_svg]:size-4"
          >
            <RotateCcw />
          </button>
        )}
      </div>
      {open && <div className="flex flex-col pb-3">{children}</div>}
    </section>
  );
}

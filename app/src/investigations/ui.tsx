import { cn } from "@/lib/utils";
import { VERDICT, type Verdict } from "./data";

const TONE: Record<string, string> = {
  good: "bg-good/15 text-good",
  warn: "bg-warn/20 text-warn",
  bad: "bg-bad/15 text-bad",
  neutral: "bg-surface-sunken text-ink-muted",
};

export function VerdictBadge({ verdict, className }: { verdict: Verdict; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium",
        TONE[VERDICT[verdict].tone],
        className,
      )}
    >
      {VERDICT[verdict].label}
    </span>
  );
}

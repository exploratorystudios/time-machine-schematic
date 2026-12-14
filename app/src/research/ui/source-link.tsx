import { cn } from "@/lib/utils";
import type { SourceRef } from "@/symbols/contract";
import { tmUrl } from "@/tm/runtime";

/** Opens the file he wrote, served untouched from /tm/. */
export function SourceLink({ source, className }: { source: SourceRef; className?: string }) {
  const lines = source.lines
    ? `:${source.lines[0]}${source.lines[1] !== source.lines[0] ? `–${source.lines[1]}` : ""}`
    : "";
  return (
    <a
      href={tmUrl(source.file)}
      target="_blank"
      rel="noreferrer"
      className={cn("font-mono text-xs text-accent underline-offset-4 hover:underline", className)}
    >
      {source.file}
      {lines}
    </a>
  );
}

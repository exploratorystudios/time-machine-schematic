import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { tmPage } from "@/tm/runtime";
import { loadPage, type Section } from "../sections";
import type { SectionRef } from "../topics";
import { visualByGif } from "../visuals";
import "../research.css";

const PAGE_LABEL = {
  "index.html": "Explainer",
  "temporal-mechanics.html": "Technical paper",
  "time_machine.html": "Toolkit",
} as const;

/** The original page anchor for a section ("s5.3" has no id of its own, so it opens §5). */
export function sectionHref(ref: SectionRef) {
  if (ref.page === "temporal-mechanics.html") return tmPage(ref.page, ref.id.split(".")[0]);
  return tmPage(ref.page, ref.id);
}

/** One section of his page, rendered as his own HTML. GIF descriptions are his alt text. */
export function SectionView({ refs }: { refs: SectionRef }) {
  const [section, setSection] = useState<Section | null | undefined>(undefined);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let live = true;
    loadPage(refs.page).then(
      (m) => live && setSection(m.get(refs.id) ?? null),
      () => live && setSection(null),
    );
    return () => {
      live = false;
    };
  }, [refs.page, refs.id]);

  // Each of his GIF figures is folded into an "Original animation" disclosure (never removed),
  // with his alt text as its description; its live plot is in the page's plot deck.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-run when the section HTML changes
  useLayoutEffect(() => {
    for (const img of box.current?.querySelectorAll<HTMLImageElement>("figure img") ?? []) {
      const fig = img.closest("figure");
      if (!fig || fig.dataset.tmDone) continue;
      fig.dataset.tmDone = "1";
      const alt = document.createElement("p");
      alt.className = "tm-alt";
      alt.textContent = img.getAttribute("alt") ?? "";
      img.after(alt);
      const gif = (img.getAttribute("src") ?? "").split("/").pop() ?? "";
      const v = visualByGif.get(gif);
      if (!v?.plots.length) continue;
      const details = document.createElement("details");
      details.className = "tm-original";
      const summary = document.createElement("summary");
      summary.textContent = `Original animation · live plot in the plot deck below (“${v.title}”)`;
      fig.before(details);
      details.append(summary, fig);
    }
  }, [section]);

  if (section === undefined) return <Skeleton className="h-24 w-full" />;
  if (section === null)
    return (
      <p className="text-sm text-bad">
        Section {refs.id} was not found in {refs.page}.
      </p>
    );
  return (
    <article className="tm-src" data-section={`${refs.page}#${refs.id}`}>
      <div className="mb-1 flex items-center gap-2 text-[0.7rem] uppercase tracking-wider text-ink-muted">
        <span>{PAGE_LABEL[refs.page]}</span>
        <a
          href={sectionHref(refs)}
          target="_blank"
          rel="noreferrer"
          className="ml-auto normal-case tracking-normal"
        >
          open in the original ↗
        </a>
      </div>
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: Austin's own page HTML, served from this repo */}
      <div ref={box} dangerouslySetInnerHTML={{ __html: section.html }} />
    </article>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { appConfig } from "@/app.config";
import { type BackendStatus, useBackend } from "@/lib/backend";
import { cn } from "@/lib/utils";
import { toHex } from "@/plot/theme";
import pkg from "../../../package.json";
import { H, type HourglassPalette, Rewind, type RGB, recordCycle, render, W } from "./hourglass";
import { isSelectKey, type MenuItem, menuMove } from "./menu";

const rgb = (hex: string): RGB => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as RGB;
const blend = (a: RGB, b: RGB, t: number): RGB => a.map((v, i) => v + (b[i]! - v) * t) as RGB;

/** The hourglass's colors, taken from the app's current palette. */
function readPalette(el: Element): HourglassPalette {
  const cs = getComputedStyle(el);
  const v = (name: string, fb: string) => rgb(toHex(cs.getPropertyValue(name).trim(), fb));
  const bg = v("--surface", "#101418");
  const accent = v("--accent", "#6aa5ff");
  const ink = v("--ink", "#eceff2");
  const muted = v("--ink-muted", "#8a929c");
  return {
    bg,
    glow: blend(bg, accent, 0.4),
    sand: blend(accent, ink, 0.25),
    sandDark: blend(accent, bg, 0.45),
    glass: blend(muted, ink, 0.5),
    frame: blend(bg, muted, 0.75),
    frameDark: blend(bg, muted, 0.35),
  };
}

/** The big hourglass: a 96×128 canvas scaled up with hard pixels. Still when motion is reduced. */
export function HourglassCanvas({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const image = ctx.createImageData(W, H);
    let palette = readPalette(canvas);
    // One cycle of sand falling normally, played backwards: time runs in reverse, gravity doesn't.
    const film = new Rewind(recordCycle());
    const draw = () => {
      render(film.glass, palette, image.data);
      ctx.putImageData(image, 0, 0);
    };
    const mo = new MutationObserver(() => {
      palette = readPalette(canvas);
      draw();
    });
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style", "data-theme", "data-style"],
    });
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (still) {
      // No animation: a glass caught half way through its rewind.
      while (film.frame > film.cycle.frames * 0.45) film.step();
      draw();
      return () => mo.disconnect();
    }
    let raf = 0;
    let last = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      // The sand runs at 30 steps a second whatever the display's refresh rate.
      if (now - last < 33) return;
      last = now;
      film.step();
      draw();
    };
    draw();
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      mo.disconnect();
    };
  }, []);
  return (
    <canvas
      ref={ref}
      width={W}
      height={H}
      role="img"
      aria-label="A pixel-art hourglass whose falling sand plays backwards in time"
      className={cn("[image-rendering:pixelated]", className)}
    />
  );
}

const BACKEND: Record<BackendStatus["state"], string> = {
  ready: "backend ready",
  starting: "backend starting",
  failed: "backend failed",
  stopped: "backend stopped",
  disabled: "backend off",
};

/**
 * The start screen: the hourglass, the title, and one keyboard-driven menu. Up/down (or W/S, J/K)
 * move the cursor, Enter opens; the mouse works too.
 */
export function StartMenu({ items, onSelect }: { items: MenuItem[]; onSelect: (id: string) => void }) {
  const [index, setIndex] = useState(0);
  const status = useBackend((s) => s.status);
  const list = useRef<HTMLUListElement>(null);
  const at = Math.min(index, items.length - 1);
  const live = useRef({ at, items, onSelect });
  live.current = { at, items, onSelect };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest?.("input,textarea,select,[contenteditable=true],[role=dialog]")) return;
      const { at: cur, items: all, onSelect: go } = live.current;
      if (isSelectKey(e.key)) {
        // A focused link or button outside the menu keeps its own Enter.
        if (t?.closest?.("a,button") && !list.current?.contains(t)) return;
        const item = all[cur];
        if (!item) return;
        e.preventDefault();
        go(item.id);
        return;
      }
      const next = menuMove(cur, e.key, all.length);
      if (next === cur) return;
      e.preventDefault();
      setIndex(next);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const pixel = useMemo(() => ({ fontFamily: '"Pixelify Sans Variable", ui-monospace, monospace' }), []);

  return (
    <div
      data-start-menu
      className="@container relative flex h-full flex-col overflow-hidden bg-surface"
      style={pixel}
    >
      <div className="flex min-h-0 flex-1 flex-col items-center gap-x-16 gap-y-5 overflow-y-auto px-8 py-6 @3xl:flex-row @3xl:justify-center">
        <HourglassCanvas className="aspect-[3/4] h-[min(30vh,14rem)] shrink-0 @3xl:h-[min(72vh,40rem)] @3xl:max-h-full" />
        <div className="flex min-w-[20rem] flex-col gap-5">
          <header>
            <h1 className="text-4xl leading-[0.95] font-bold tracking-wide text-ink uppercase @3xl:text-5xl @5xl:text-6xl">
              Time
              <br />
              Machine
              <br />
              <span className="text-accent">Lab</span>
            </h1>
            <p className="mt-3 text-sm tracking-wide text-ink-muted">
              A workbench for Austin's temporal mechanics research
              <br />
              exploratorystudios / time-machine-schematic
            </p>
          </header>
          <nav aria-label="Start menu">
            <ul ref={list} className="flex flex-col text-xl">
              {items.map((item, i) => {
                const on = i === at;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-current={on || undefined}
                      onMouseEnter={() => setIndex(i)}
                      onFocus={() => setIndex(i)}
                      onClick={() => onSelect(item.id)}
                      className={cn(
                        "group flex w-full items-baseline gap-3 py-0.5 text-left tracking-wide outline-none",
                        on ? "text-ink" : "text-ink-muted",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "w-4 text-accent",
                          on ? "opacity-100 motion-safe:animate-pulse" : "opacity-0",
                        )}
                      >
                        ▶
                      </span>
                      <span
                        className={cn(
                          "shrink-0 whitespace-nowrap",
                          on && "underline decoration-accent decoration-2 underline-offset-4",
                        )}
                      >
                        {item.label}
                      </span>
                      {item.hint && on && (
                        <span className="hidden min-w-0 truncate text-sm text-ink-muted @5xl:inline">
                          {item.hint}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      </div>
      <footer className="flex shrink-0 items-center gap-4 px-6 pb-3 text-xs tracking-wider text-ink-muted uppercase">
        <span>
          {appConfig.name} v{pkg.version}
        </span>
        <span className="flex items-center gap-1.5">
          <span
            className={cn(
              "size-1.5",
              status.state === "ready" ? "bg-good" : status.state === "failed" ? "bg-bad" : "bg-ink-muted",
            )}
          />
          {BACKEND[status.state]}
        </span>
        <span className="ml-auto normal-case">↑ ↓ move · Enter open</span>
      </footer>
    </div>
  );
}

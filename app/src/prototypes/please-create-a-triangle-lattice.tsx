export const meta = {
  title: "Triangle Lattice Chat",
  description: "An AI chat floating over a living triangle lattice that follows your pointer and pulses while it answers.",
};

import { useEffect, useRef, useState } from "react";
import { Bot, Minus, Plus, RotateCcw, Settings2, Shapes, Sparkles } from "@/components/icons";
import { Message } from "@/components/agent/message";
import { PromptInput, PromptToggle } from "@/components/agent/prompt-input";
import { Suggestions } from "@/components/agent/suggestions";
import { Thread, ThreadWelcome } from "@/components/agent/thread";
import { TurnStopped, TypingIndicator } from "@/components/agent/turn-status";
import { Avatar } from "@/components/ui/avatar";
import { CopyButton } from "@/components/ui/copy-button";
import { IconButton } from "@/components/ui/icon-button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";

interface Lattice {
  size: number;
  strength: number;
  drift: boolean;
  fill: "outline" | "facets" | "dots";
}

interface Turn {
  id: number;
  from: "user" | "assistant";
  text: string;
  stopped?: boolean;
}

const DEFAULTS: Lattice = { size: 56, strength: 60, drift: true, fill: "facets" };

const REPLIES: Record<string, string> = {
  "Explain how this lattice is drawn":
    "It's an equilateral grid on a canvas. Rows sit 0.866 × the side length apart and every other row shifts by half a side, which turns the points into triangles.\n\nEach point is nudged by two slow sine waves, and anything near your pointer is tinted with the accent color and pushed slightly away.",
  "Plan a three-day trip to Kyoto":
    "Day 1: Fushimi Inari early, then Kiyomizu-dera and an evening walk through Gion.\n\nDay 2: Arashiyama's bamboo grove and Tenryu-ji, with Kinkaku-ji in the afternoon.\n\nDay 3: Nishiki Market, Nijo Castle, and the Philosopher's Path to finish.",
  "Name a design studio built on geometry":
    "A few to try: Facet & Field, Vertex Works, Sixty Degrees, or Tessella. Sixty Degrees is my pick: it's the angle of every corner in the lattice behind us, and it's easy to say.",
};

const FALLBACK =
  "This is a prototype, so my answers are scripted. Try one of the starter prompts, or open the lattice settings in the header and reshape the backdrop while we talk.";

const SUGGESTIONS = Object.keys(REPLIES).map((title) => ({ title, icon: <Sparkles /> }));

/** Canvas can't read utility classes, so colors come from the computed color of two hidden swatches. */
function TriangleLattice({ settings, busy }: { settings: Lattice; busy: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const ink = useRef<HTMLSpanElement>(null);
  const accent = useRef<HTMLSpanElement>(null);
  const live = useRef({ settings, busy });
  live.current = { settings, busy };

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const host = el.parentElement!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pointer = { x: -9999, y: -9999 };
    let raf = 0;
    let time = 0;
    let pulse = 0;
    let prev = performance.now();

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const { settings: s, busy: thinking } = live.current;
      if (s.drift && !still.matches) time += dt;
      pulse += ((thinking ? 1 : 0) - pulse) * Math.min(1, dt * 4);

      const w = el.clientWidth;
      const h = el.clientHeight;
      const ratio = window.devicePixelRatio || 1;
      if (el.width !== Math.round(w * ratio) || el.height !== Math.round(h * ratio)) {
        el.width = Math.round(w * ratio);
        el.height = Math.round(h * ratio);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Read every frame so a theme switch recolors the lattice at once.
      const line = getComputedStyle(ink.current!).color;
      const glow = getComputedStyle(accent.current!).color;
      const alpha = s.strength / 100;
      const side = s.size;
      const rise = (side * Math.sqrt(3)) / 2;
      const cols = Math.ceil(w / side) + 3;
      const rows = Math.ceil(h / rise) + 3;
      const ring = (time * 260) % (Math.hypot(w, h) / 2 + 200);

      const points = Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => {
          let x = (c - 1) * side + (r % 2) * (side / 2);
          let y = (r - 1) * rise;
          x += Math.sin(time * 0.7 + r * 0.9 + c * 0.4) * side * 0.12;
          y += Math.cos(time * 0.55 + c * 0.8 - r * 0.3) * side * 0.12;
          const dx = x - pointer.x;
          const dy = y - pointer.y;
          const dist = Math.hypot(dx, dy) || 1;
          const near = Math.max(0, 1 - dist / 180);
          x += (dx / dist) * near * 14;
          y += (dy / dist) * near * 14;
          const wave = pulse * Math.max(0, 1 - Math.abs(Math.hypot(x - w / 2, y - h / 2) - ring) / 90);
          return { x, y, heat: Math.min(1, near + wave) };
        }),
      );

      type Point = (typeof points)[number][number];
      const triangle = (a: Point, b: Point, c: Point, seed: number) => {
        const heat = (a.heat + b.heat + c.heat) / 3;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.closePath();
        if (s.fill === "facets") {
          ctx.fillStyle = glow;
          const shimmer = Math.max(0, Math.sin(seed * 12.9898 + time * 0.6));
          ctx.globalAlpha = alpha * (shimmer ** 6 * 0.14 + heat * 0.3);
          ctx.fill();
        }
        if (s.fill !== "dots") {
          ctx.strokeStyle = heat > 0.05 ? glow : line;
          ctx.globalAlpha = alpha * (0.18 + heat * 0.6);
          ctx.stroke();
        }
      };

      ctx.lineWidth = 1;
      for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const top = points[r]!;
          const bottom = points[r + 1]!;
          if (r % 2 === 0) {
            triangle(top[c]!, top[c + 1]!, bottom[c]!, r * 31 + c);
            triangle(top[c + 1]!, bottom[c + 1]!, bottom[c]!, r * 57 + c * 3);
          } else {
            triangle(top[c]!, top[c + 1]!, bottom[c + 1]!, r * 31 + c);
            triangle(top[c]!, bottom[c + 1]!, bottom[c]!, r * 57 + c * 3);
          }
        }
      }

      for (const row of points) {
        for (const p of row) {
          ctx.fillStyle = p.heat > 0.05 ? glow : line;
          ctx.globalAlpha = alpha * ((s.fill === "dots" ? 0.5 : 0.3) + p.heat * 0.7);
          ctx.beginPath();
          ctx.arc(p.x, p.y, 1.4 + p.heat * 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };

    const move = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      pointer.x = e.clientX - box.left;
      pointer.y = e.clientY - box.top;
    };
    const leave = () => {
      pointer.x = -9999;
      pointer.y = -9999;
    };
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerleave", leave);
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerleave", leave);
    };
  }, []);

  return (
    <>
      <span ref={ink} className="hidden text-ink-muted" />
      <span ref={accent} className="hidden text-accent" />
      <canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-0 size-full" />
    </>
  );
}

export default function TriangleLatticeChat() {
  const [lattice, setLattice] = useState<Lattice>(DEFAULTS);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [prompt, setPrompt] = useState("");
  const [pending, setPending] = useState<{ id: number; text: string; shown: number } | null>(null);
  const [concise, setConcise] = useState(false);
  const nextId = useRef(1);

  const set = <K extends keyof Lattice>(key: K, value: Lattice[K]) => setLattice((l) => ({ ...l, [key]: value }));

  // A short think before the first word, then one word at a time.
  useEffect(() => {
    if (!pending) return;
    const words = pending.text.split(" ");
    const timer = setTimeout(
      () => {
        if (pending.shown < words.length) {
          setPending({ ...pending, shown: pending.shown + 1 });
        } else {
          setTurns((t) => [...t, { id: pending.id, from: "assistant", text: pending.text }]);
          setPending(null);
        }
      },
      pending.shown === 0 ? 900 : 40,
    );
    return () => clearTimeout(timer);
  }, [pending]);

  const answer = (question: string) => {
    const full = REPLIES[question] ?? FALLBACK;
    const text = concise ? full.split("\n\n")[0]! : full;
    setPending({ id: nextId.current++, text, shown: 0 });
  };

  const send = (text: string) => {
    setTurns((t) => [...t, { id: nextId.current++, from: "user", text }]);
    setPrompt("");
    answer(text);
  };

  const stop = () => {
    if (!pending) return;
    const text = pending.text.split(" ").slice(0, pending.shown).join(" ");
    setTurns((t) => [...t, { id: pending.id, from: "assistant", text, stopped: true }]);
    setPending(null);
  };

  const regenerate = (index: number) => {
    const question = turns[index - 1]!.text;
    setTurns(turns.slice(0, index));
    answer(question);
  };

  const reset = () => {
    setPending(null);
    setTurns([]);
    setPrompt("");
  };

  const avatar = <Avatar name="Assistant" tone="accent" size="sm" icon={<Bot />} />;

  return (
    <div className="relative flex h-[calc(100dvh-8rem)] min-h-[34rem] w-full justify-center overflow-hidden bg-surface-sunken p-3 sm:p-8">
      <TriangleLattice settings={lattice} busy={pending !== null} />

      <section
        aria-label="Chat"
        className="relative flex w-full max-w-3xl flex-col overflow-hidden rounded-surface border bg-surface/85 shadow-surface backdrop-blur-md glass:material glass:border-rim"
      >
        <header className="flex items-center gap-3 border-b px-4 py-3">
          <Avatar name="Lattice" tone="accent" size="sm" icon={<Shapes />} />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-semibold">Lattice</h1>
            <p className="truncate text-xs text-ink-muted">{pending ? "Thinking in triangles…" : "Ready"}</p>
          </div>
          <Popover>
            <PopoverTrigger render={<IconButton label="Lattice settings" size="sm" icon={<Settings2 />} />} />
            <PopoverContent align="end" className="w-64">
              <div className="flex flex-col gap-3">
                <PopoverTitle>Backdrop</PopoverTitle>
                <SegmentedControl
                  aria-label="Lattice style"
                  size="sm"
                  value={lattice.fill}
                  onValueChange={(v) => set("fill", v)}
                  options={[
                    { value: "facets", label: "Facets" },
                    { value: "outline", label: "Outline" },
                    { value: "dots", label: "Dots" },
                  ]}
                />
                <div className="text-xs text-ink-muted">Triangle size: {lattice.size}px</div>
                <Slider
                  aria-label="Triangle size"
                  value={lattice.size}
                  min={28}
                  max={120}
                  step={4}
                  onValueChange={(v) => set("size", v as number)}
                />
                <div className="text-xs text-ink-muted">Strength: {lattice.strength}%</div>
                <Slider
                  aria-label="Strength"
                  value={lattice.strength}
                  min={10}
                  max={100}
                  step={5}
                  onValueChange={(v) => set("strength", v as number)}
                />
                <Switch checked={lattice.drift} onCheckedChange={(v) => set("drift", v)}>
                  Drift
                </Switch>
              </div>
            </PopoverContent>
          </Popover>
          <IconButton label="New chat" size="sm" icon={<Plus />} onClick={reset} />
        </header>

        <Thread>
          {turns.length === 0 ? (
            <ThreadWelcome
              icon={<Shapes />}
              title="What shall we build?"
              description="Move your pointer to stir the lattice. It ripples while I answer."
            >
              <Suggestions columns={1} items={SUGGESTIONS} onSelect={send} />
            </ThreadWelcome>
          ) : (
            <>
              {turns.map((turn, i) =>
                turn.from === "user" ? (
                  <Message key={turn.id} from="user">
                    {turn.text}
                  </Message>
                ) : (
                  <Message
                    key={turn.id}
                    from="assistant"
                    avatar={avatar}
                    actionsVisible={i === turns.length - 1}
                    actions={
                      <>
                        <CopyButton text={turn.text} />
                        {i === turns.length - 1 && !pending && (
                          <IconButton
                            label="Regenerate"
                            size="sm"
                            icon={<RotateCcw />}
                            onClick={() => regenerate(i)}
                          />
                        )}
                      </>
                    }
                  >
                    <p className="whitespace-pre-wrap">{turn.text}</p>
                    {turn.stopped && <TurnStopped />}
                  </Message>
                ),
              )}
              {pending && (
                <Message from="assistant" avatar={avatar}>
                  {pending.shown === 0 ? (
                    <TypingIndicator />
                  ) : (
                    <p className="whitespace-pre-wrap">{pending.text.split(" ").slice(0, pending.shown).join(" ")}</p>
                  )}
                </Message>
              )}
            </>
          )}
        </Thread>

        <div className="px-4 pb-4">
          <PromptInput
            value={prompt}
            onValueChange={setPrompt}
            onSubmit={send}
            onStop={stop}
            busy={pending !== null}
            placeholder="Ask Lattice anything…"
            toolbar={
              <PromptToggle pressed={concise} onPressedChange={setConcise} icon={<Minus />}>
                Concise
              </PromptToggle>
            }
          />
        </div>
      </section>
    </div>
  );
}

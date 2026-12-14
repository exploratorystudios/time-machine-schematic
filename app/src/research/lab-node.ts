// Test-only: runs Austin's lab scripts, unmodified, in a bare node vm context (no DOM), in the order
// time_machine.html loads them, so plot factories can be checked against direct calls of his code.
// His archive HTML pages run unmodified too, each in its own jsdom window ("page:<path>").
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { createContext, runInContext, Script } from "node:vm";
import { LAB_SCRIPTS } from "@/tm/runtime";
import { HIS_FILE, hisProgram, hisSpec } from "./his-source";

const repo = join(process.cwd(), "..");
const require = createRequire(import.meta.url);

// biome-ignore lint/suspicious/noExplicitAny: jsdom window and canvas stand-ins
type Any = any;

/** A stand-in for a canvas 2D context: every property and call returns itself, so his paint code runs. */
function inertContext(): Any {
  const self: Any = new Proxy(function inert() {}, {
    get: (_t, k) => {
      if (k === Symbol.toPrimitive) return () => 0;
      if (k === Symbol.iterator) return function* () {};
      if (k === "length") return 0;
      if (k === "then") return undefined;
      if (k === "toString") return () => "";
      if (k === "data") return new Uint8ClampedArray(4 * 900 * 600);
      if (k === "width") return 10;
      return self;
    },
    apply: () => self,
    construct: () => self,
    set: () => true,
  });
  return self;
}

const pages = new Map<string, (expr: string) => unknown>();

/**
 * One of his HTML pages, loaded as it is: its scripts run in document order in a jsdom window whose
 * canvas draws nothing and whose animation loop never ticks. Returns an evaluator for its globals.
 */
export function nodePage(path: string): (expr: string) => unknown {
  const hit = pages.get(path);
  if (hit) return hit;
  const { JSDOM, VirtualConsole } = require("jsdom");
  const abs = join(repo, path);
  const dom = new JSDOM(readFileSync(abs, "utf8"), {
    url: `file://${abs}`,
    runScripts: "outside-only",
    virtualConsole: new VirtualConsole(),
    beforeParse(w: Any) {
      const ctx2d = inertContext();
      w.HTMLCanvasElement.prototype.getContext = () => ctx2d;
      w.requestAnimationFrame = () => 0;
      w.cancelAnimationFrame = () => {};
      w.setInterval = () => 0;
      w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
      w.ResizeObserver = class {
        observe() {}
        disconnect() {}
      };
      w.IntersectionObserver = class {
        observe() {}
        disconnect() {}
        unobserve() {}
      };
      w.devicePixelRatio = 1;
      for (const k of ["clientWidth", "clientHeight", "offsetWidth", "offsetHeight"])
        Object.defineProperty(w.HTMLElement.prototype, k, {
          get: () => (k.includes("Width") ? 900 : 600),
          configurable: true,
        });
      w.HTMLElement.prototype.getBoundingClientRect = () => ({
        width: 900,
        height: 600,
        left: 0,
        top: 0,
        right: 900,
        bottom: 600,
        x: 0,
        y: 0,
      });
      w.HTMLElement.prototype.setPointerCapture = () => {};
      w.HTMLElement.prototype.scrollIntoView = () => {};
    },
  });
  const ctx = dom.getInternalVMContext();
  for (const s of dom.window.document.querySelectorAll("script")) {
    const type = s.getAttribute("type");
    if (type && !/javascript/.test(type)) continue;
    const src = s.getAttribute("src");
    if (src && /^https?:/.test(src)) continue;
    const file = src ? join(dirname(abs), src.split("?")[0] ?? "") : abs;
    if (src && !existsSync(file)) continue;
    new Script(src ? readFileSync(file, "utf8") : (s.textContent ?? ""), { filename: file }).runInContext(
      ctx,
    );
  }
  dom.window.document.dispatchEvent(new dom.window.Event("DOMContentLoaded"));
  dom.window.dispatchEvent(new dom.window.Event("load"));
  const ev = (expr: string) => new Script(expr).runInContext(ctx);
  pages.set(path, ev);
  return ev;
}

export function nodeLab(extra: string[] = []) {
  const ctx = createContext({ console });
  for (const f of [...LAB_SCRIPTS, ...extra])
    runInContext(readFileSync(join(repo, f), "utf8"), ctx, { filename: f });
  const his = new Map<string, unknown>();
  const hisFn = (name: string) => {
    if (!his.has(name))
      his.set(name, runInContext(hisProgram(readRepoFile(HIS_FILE), ...hisSpec(name)), ctx));
    return his.get(name);
  };
  return <T = unknown>(name: string) =>
    (name.startsWith("his:")
      ? hisFn(name.slice(4))
      : name.startsWith("page:")
        ? nodePage(name.slice(5))
        : name.startsWith("data:")
          ? readFileSync(join(repo, name.slice(5)), "utf8")
          : runInContext(name, ctx)) as T;
}

export const readRepoFile = (path: string) => readFileSync(join(repo, path), "utf8");

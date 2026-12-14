// A small PDF writer for the 2D display list: vector paths, base-14 text (Helvetica, with Greek
// through the Symbol font), clip rects and Flate images. No dependency, one page.
import type { Prim } from "./draw";

const GREEK = "αβγδεζηθικλμνξοπρστυφχψωΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ";
const SYMBOL = "abgdezhqiklmnxoprstufcywABGDEZHQIKLMNXOPRSTUFCYW";
const SUPS = "⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺";
const SUBS = "₀₁₂₃₄₅₆₇₈₉₋₊";
const PLAIN = "0123456789-+";
const WIN: Record<string, number> = {
  "×": 0xd7,
  "·": 0xb7,
  "°": 0xb0,
  µ: 0xb5,
  "—": 0x97,
  "–": 0x96,
  "±": 0xb1,
};

interface Run {
  font: "F1" | "F2" | "F3";
  text: string;
  rise: number;
  scale: number;
}

function runs(s: string, bold: boolean): Run[] {
  const out: Run[] = [];
  const push = (font: Run["font"], ch: string, rise: number, scale: number) => {
    const last = out[out.length - 1];
    if (last && last.font === font && last.rise === rise && last.scale === scale) last.text += ch;
    else out.push({ font, text: ch, rise, scale });
  };
  const base: Run["font"] = bold ? "F3" : "F1";
  for (const c of s) {
    const g = GREEK.indexOf(c);
    if (g >= 0) push("F2", SYMBOL[g]!, 0, 1);
    else if (SUPS.includes(c)) push(base, PLAIN[SUPS.indexOf(c)]!, 0.38, 0.72);
    else if (SUBS.includes(c)) push(base, PLAIN[SUBS.indexOf(c)]!, -0.2, 0.72);
    else if (c === "−") push(base, "-", 0, 1);
    else push(base, c, 0, 1);
  }
  return out;
}

function pdfString(s: string): string {
  let o = "(";
  for (const c of s) {
    if (c === "(" || c === ")" || c === "\\") o += `\\${c}`;
    else if (WIN[c]) o += `\\${WIN[c]!.toString(8)}`;
    else if (c.charCodeAt(0) < 128) o += c;
    else o += "?";
  }
  return `${o})`;
}

let measureCtx: CanvasRenderingContext2D | null | undefined;
function measure(text: string, size: number, font: Run["font"]): number {
  if (font === "F2") return text.length * size * 0.6;
  if (measureCtx === undefined)
    measureCtx = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
  if (measureCtx) {
    measureCtx.font = `${font === "F3" ? 600 : 400} ${size}px Helvetica, Arial, sans-serif`;
    return measureCtx.measureText(text).width;
  }
  return text.length * size * 0.55;
}

export function parseColor(c: string): [number, number, number] {
  const h = c.trim();
  if (h.startsWith("#")) {
    const x = h.length === 4 ? [...h.slice(1)].map((d) => d + d).join("") : h.slice(1, 7);
    return [0, 2, 4].map((i) => Number.parseInt(x.slice(i, i + 2), 16) / 255) as [number, number, number];
  }
  const m = h.match(/[\d.]+/g);
  if (m && m.length >= 3) return [+m[0]! / 255, +m[1]! / 255, +m[2]! / 255];
  return [0, 0, 0];
}

const f = (v: number) => (Math.round(v * 1000) / 1000).toString();
const rgb = (c: string, op: "rg" | "RG") => `${parseColor(c).map(f).join(" ")} ${op}`;

async function deflate(data: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === "undefined") return null;
  try {
    const body = new Response(data as BodyInit).body;
    if (!body) return null;
    return new Uint8Array(
      await new Response(body.pipeThrough(new CompressionStream("deflate"))).arrayBuffer(),
    );
  } catch {
    return null;
  }
}

export async function toPDF(prims: Prim[], w: number, h: number): Promise<Uint8Array> {
  const ops: string[] = [`1 0 0 -1 0 ${f(h)} cm`, "1 j 1 J"];
  const images: { w: number; h: number; data: Uint8Array; flate: boolean }[] = [];
  const alphas = new Map<number, string>();
  const gs = (a: number | undefined) => {
    if (a == null || a >= 1) return "";
    const k = Math.round(a * 100) / 100;
    if (!alphas.has(k)) alphas.set(k, `GS${alphas.size}`);
    return `/${alphas.get(k)} gs `;
  };
  const trace = (pts: ArrayLike<number>, close?: boolean) => {
    let d = "";
    let pen = false;
    for (let i = 0; i + 1 < pts.length; i += 2) {
      const x = pts[i]!;
      const y = pts[i + 1]!;
      if (!(Number.isFinite(x) && Number.isFinite(y))) {
        pen = false;
        continue;
      }
      d += `${f(x)} ${f(y)} ${pen ? "l" : "m"} `;
      pen = true;
    }
    return close && d ? `${d}h ` : d;
  };
  const circle = (x: number, y: number, r: number) => {
    const k = r * 0.5523;
    return `${f(x + r)} ${f(y)} m ${f(x + r)} ${f(y + k)} ${f(x + k)} ${f(y + r)} ${f(x)} ${f(y + r)} c ${f(x - k)} ${f(y + r)} ${f(x - r)} ${f(y + k)} ${f(x - r)} ${f(y)} c ${f(x - r)} ${f(y - k)} ${f(x - k)} ${f(y - r)} ${f(x)} ${f(y - r)} c ${f(x + k)} ${f(y - r)} ${f(x + r)} ${f(y - k)} ${f(x + r)} ${f(y)} c h `;
  };

  for (const p of prims) {
    switch (p.t) {
      case "rect": {
        const r = `${f(p.x)} ${f(p.y)} ${f(p.w)} ${f(p.h)} re `;
        if (p.fill) ops.push(`${rgb(p.fill, "rg")} ${r}f`);
        if (p.stroke) ops.push(`${rgb(p.stroke, "RG")} ${f(p.width ?? 1)} w [] 0 d ${r}S`);
        break;
      }
      case "path": {
        const d = trace(p.pts, p.close);
        if (!d) break;
        let s = `q ${gs(p.alpha)}`;
        if (p.fill) s += `${rgb(p.fill, "rg")} `;
        if (p.stroke) s += `${rgb(p.stroke, "RG")} ${f(p.width ?? 1)} w [${(p.dash ?? []).join(" ")}] 0 d `;
        ops.push(`${s}${d}${p.fill && p.stroke ? "B" : p.fill ? "f" : "S"} Q`);
        break;
      }
      case "marks": {
        let d = "";
        for (let i = 0; i + 1 < p.pts.length; i += 2) {
          const x = p.pts[i]!;
          const y = p.pts[i + 1]!;
          if (!(Number.isFinite(x) && Number.isFinite(y))) continue;
          if (p.shape === "diamond") {
            const r = p.r * 1.3;
            d += `${f(x)} ${f(y - r)} m ${f(x + r)} ${f(y)} l ${f(x)} ${f(y + r)} l ${f(x - r)} ${f(y)} l h `;
          } else d += circle(x, y, p.r);
        }
        if (d)
          ops.push(
            `q ${gs(p.alpha)}${rgb(p.fill, "rg")} ${p.stroke ? `${rgb(p.stroke, "RG")} 1.25 w [] 0 d ` : ""}${d}${p.stroke ? "B" : "f"} Q`,
          );
        break;
      }
      case "text": {
        const rs = runs(p.s, p.weight === 600);
        if (p.sup)
          rs.push({
            font: p.weight === 600 ? "F3" : "F1",
            text: p.sup.replace("−", "-"),
            rise: 0.38,
            scale: 0.72,
          });
        const widths = rs.map((r) => measure(r.text, p.size * r.scale, r.font));
        const total = widths.reduce((a, b) => a + b, 0);
        const x0 = p.anchor === "middle" ? -total / 2 : p.anchor === "end" ? -total : 0;
        const y0 =
          p.baseline === "top" ? p.size * 0.75 : p.baseline === "bottom" ? -p.size * 0.2 : p.size * 0.35;
        const th = ((p.rot ?? 0) * Math.PI) / 180;
        const c = Math.cos(th);
        const sn = Math.sin(th);
        // Under the y-down page matrix, text needs its own flip: Tm = [cos sin sin -cos x y].
        const ox = p.x + x0 * c - y0 * sn;
        const oy = p.y + x0 * sn + y0 * c;
        let t = `BT ${rgb(p.color, "rg")} ${f(c)} ${f(sn)} ${f(sn)} ${f(-c)} ${f(ox)} ${f(oy)} Tm `;
        for (const r of rs)
          t += `/${r.font} ${f(p.size * r.scale)} Tf ${f(r.rise * p.size)} Ts ${pdfString(r.text)} Tj `;
        ops.push(`${t}ET`);
        break;
      }
      case "image": {
        const raw = new Uint8Array(p.iw * p.ih * 3);
        for (let i = 0, j = 0; i < p.rgba.length; i += 4, j += 3) {
          const a = p.rgba[i + 3]! / 255;
          raw[j] = p.rgba[i]! * a + 255 * (1 - a);
          raw[j + 1] = p.rgba[i + 1]! * a + 255 * (1 - a);
          raw[j + 2] = p.rgba[i + 2]! * a + 255 * (1 - a);
        }
        const z = await deflate(raw);
        images.push({ w: p.iw, h: p.ih, data: z ?? raw, flate: !!z });
        ops.push(`q ${f(p.w)} 0 0 ${f(-p.h)} ${f(p.x)} ${f(p.y + p.h)} cm /Im${images.length - 1} Do Q`);
        break;
      }
      case "clip":
        ops.push(`q ${f(p.x)} ${f(p.y)} ${f(p.w)} ${f(p.h)} re W n`);
        break;
      case "unclip":
        ops.push("Q");
        break;
    }
  }

  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let len = 0;
  const put = (b: Uint8Array | string) => {
    const u = typeof b === "string" ? enc.encode(b) : b;
    chunks.push(u);
    len += u.length;
  };
  const obj = (id: number, body: string | (() => void)) => {
    offsets[id] = len;
    put(`${id} 0 obj\n`);
    if (typeof body === "string") put(body);
    else body();
    put("\nendobj\n");
  };
  const content = enc.encode(ops.join("\n"));
  const firstImg = 8;
  const xobj = images.map((_, i) => `/Im${i} ${firstImg + i} 0 R`).join(" ");
  const ext = [...alphas].map(([a, k]) => `/${k} << /ca ${a} /CA ${a} >>`).join(" ");

  put("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(
    3,
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(w)} ${f(h)}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R /F3 7 0 R >> /XObject << ${xobj} >> /ExtGState << ${ext} >> >> >>`,
  );
  obj(4, () => {
    put(`<< /Length ${content.length} >>\nstream\n`);
    put(content);
    put("\nendstream");
  });
  obj(5, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  obj(6, "<< /Type /Font /Subtype /Type1 /BaseFont /Symbol >>");
  obj(7, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  for (const [i, im] of images.entries())
    obj(firstImg + i, () => {
      put(
        `<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8${im.flate ? " /Filter /FlateDecode" : ""} /Length ${im.data.length} >>\nstream\n`,
      );
      put(im.data);
      put("\nendstream");
    });
  const count = firstImg + images.length;
  const xref = len;
  put(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let i = 1; i < count; i++) put(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  put(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(len);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

// A 2D plot is a display list; the screen (canvas), SVG and PDF all draw the same list, so an
// export matches what's on screen and stays vector.

export type Anchor = "start" | "middle" | "end";
export type Baseline = "top" | "middle" | "bottom";

export type Prim =
  | { t: "rect"; x: number; y: number; w: number; h: number; fill?: string; stroke?: string; width?: number }
  | {
      t: "path";
      /** Flat x,y pairs; a NaN pair breaks the path. */
      pts: ArrayLike<number>;
      stroke?: string;
      fill?: string;
      width?: number;
      dash?: number[];
      alpha?: number;
      close?: boolean;
    }
  | {
      t: "marks";
      pts: ArrayLike<number>;
      r: number;
      fill: string;
      stroke?: string;
      shape?: "circle" | "diamond";
      alpha?: number;
    }
  | {
      t: "text";
      x: number;
      y: number;
      s: string;
      /** Raised exponent after `s` ("10" + sup "-3"). */
      sup?: string;
      size: number;
      color: string;
      anchor?: Anchor;
      baseline?: Baseline;
      rot?: number;
      weight?: 400 | 600;
    }
  | {
      t: "image";
      x: number;
      y: number;
      w: number;
      h: number;
      iw: number;
      ih: number;
      rgba: Uint8ClampedArray;
    }
  | { t: "clip"; x: number; y: number; w: number; h: number }
  | { t: "unclip" };

export const SANS = "Helvetica, Arial, sans-serif";

function tracePath(ctx: CanvasRenderingContext2D, pts: ArrayLike<number>, close?: boolean) {
  let pen = false;
  for (let i = 0; i + 1 < pts.length; i += 2) {
    const x = pts[i]!;
    const y = pts[i + 1]!;
    if (!(Number.isFinite(x) && Number.isFinite(y))) {
      pen = false;
      continue;
    }
    if (pen) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
    pen = true;
  }
  if (close) ctx.closePath();
}

const cssFont = (size: number, weight = 400, family = SANS) => `${weight} ${size}px ${family}`;

export function drawCanvas(ctx: CanvasRenderingContext2D, prims: Prim[], family = SANS) {
  for (const p of prims) {
    switch (p.t) {
      case "rect":
        if (p.fill) {
          ctx.fillStyle = p.fill;
          ctx.fillRect(p.x, p.y, p.w, p.h);
        }
        if (p.stroke) {
          ctx.strokeStyle = p.stroke;
          ctx.lineWidth = p.width ?? 1;
          ctx.strokeRect(p.x, p.y, p.w, p.h);
        }
        break;
      case "path":
        ctx.save();
        ctx.globalAlpha = p.alpha ?? 1;
        ctx.beginPath();
        tracePath(ctx, p.pts, p.close);
        if (p.fill) {
          ctx.fillStyle = p.fill;
          ctx.fill();
        }
        if (p.stroke) {
          ctx.strokeStyle = p.stroke;
          ctx.lineWidth = p.width ?? 1;
          ctx.lineJoin = "round";
          ctx.lineCap = "round";
          ctx.setLineDash(p.dash ?? []);
          ctx.stroke();
        }
        ctx.restore();
        break;
      case "marks":
        ctx.save();
        ctx.globalAlpha = p.alpha ?? 1;
        ctx.fillStyle = p.fill;
        if (p.stroke) {
          ctx.strokeStyle = p.stroke;
          ctx.lineWidth = 1.25;
        }
        for (let i = 0; i + 1 < p.pts.length; i += 2) {
          const x = p.pts[i]!;
          const y = p.pts[i + 1]!;
          if (!(Number.isFinite(x) && Number.isFinite(y))) continue;
          ctx.beginPath();
          if (p.shape === "diamond") {
            const r = p.r * 1.3;
            ctx.moveTo(x, y - r);
            ctx.lineTo(x + r, y);
            ctx.lineTo(x, y + r);
            ctx.lineTo(x - r, y);
            ctx.closePath();
          } else ctx.arc(x, y, p.r, 0, Math.PI * 2);
          ctx.fill();
          if (p.stroke) ctx.stroke();
        }
        ctx.restore();
        break;
      case "text": {
        ctx.save();
        ctx.translate(p.x, p.y);
        if (p.rot) ctx.rotate((p.rot * Math.PI) / 180);
        ctx.font = cssFont(p.size, p.weight, family);
        ctx.fillStyle = p.color;
        ctx.textBaseline = p.baseline === "top" ? "top" : p.baseline === "bottom" ? "bottom" : "middle";
        const supSize = p.size * 0.72;
        const w = ctx.measureText(p.s).width;
        ctx.font = cssFont(supSize, p.weight, family);
        const ws = p.sup ? ctx.measureText(p.sup).width : 0;
        const total = w + ws;
        const x0 = p.anchor === "middle" ? -total / 2 : p.anchor === "end" ? -total : 0;
        ctx.textAlign = "left";
        ctx.font = cssFont(p.size, p.weight, family);
        ctx.fillText(p.s, x0, 0);
        if (p.sup) {
          ctx.font = cssFont(supSize, p.weight, family);
          ctx.fillText(p.sup, x0 + w, -p.size * 0.38);
        }
        ctx.restore();
        break;
      }
      case "image": {
        const c = document.createElement("canvas");
        c.width = p.iw;
        c.height = p.ih;
        c.getContext("2d")?.putImageData(new ImageData(new Uint8ClampedArray(p.rgba), p.iw, p.ih), 0, 0);
        ctx.save();
        ctx.imageSmoothingEnabled = p.iw * p.ih > 40000;
        ctx.drawImage(c, p.x, p.y, p.w, p.h);
        ctx.restore();
        break;
      }
      case "clip":
        ctx.save();
        ctx.beginPath();
        ctx.rect(p.x, p.y, p.w, p.h);
        ctx.clip();
        break;
      case "unclip":
        ctx.restore();
        break;
    }
  }
}

const xml = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const n = (v: number) => (Math.round(v * 100) / 100).toString();

function svgPath(pts: ArrayLike<number>, close?: boolean): string {
  let d = "";
  let pen = false;
  for (let i = 0; i + 1 < pts.length; i += 2) {
    const x = pts[i]!;
    const y = pts[i + 1]!;
    if (!(Number.isFinite(x) && Number.isFinite(y))) {
      pen = false;
      continue;
    }
    d += `${pen ? "L" : "M"}${n(x)} ${n(y)}`;
    pen = true;
  }
  return close ? `${d}Z` : d;
}

export function rgbaToPNGDataURL(rgba: Uint8ClampedArray, w: number, h: number): string {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  c.getContext("2d")?.putImageData(new ImageData(new Uint8ClampedArray(rgba), w, h), 0, 0);
  return c.toDataURL("image/png");
}

export function toSVG(prims: Prim[], w: number, h: number, imageURL = rgbaToPNGDataURL): string {
  let clip = 0;
  let open = 0;
  const parts: string[] = [];
  for (const p of prims) {
    switch (p.t) {
      case "rect":
        parts.push(
          `<rect x="${n(p.x)}" y="${n(p.y)}" width="${n(p.w)}" height="${n(p.h)}" fill="${p.fill ?? "none"}"${p.stroke ? ` stroke="${p.stroke}" stroke-width="${p.width ?? 1}"` : ""}/>`,
        );
        break;
      case "path": {
        const d = svgPath(p.pts, p.close);
        if (!d) break;
        parts.push(
          `<path d="${d}" fill="${p.fill ?? "none"}"${p.stroke ? ` stroke="${p.stroke}" stroke-width="${p.width ?? 1}" stroke-linejoin="round" stroke-linecap="round"` : ""}${p.dash?.length ? ` stroke-dasharray="${p.dash.join(" ")}"` : ""}${p.alpha != null && p.alpha < 1 ? ` opacity="${p.alpha}"` : ""}/>`,
        );
        break;
      }
      case "marks": {
        const g: string[] = [];
        for (let i = 0; i + 1 < p.pts.length; i += 2) {
          const x = p.pts[i]!;
          const y = p.pts[i + 1]!;
          if (!(Number.isFinite(x) && Number.isFinite(y))) continue;
          if (p.shape === "diamond") {
            const r = p.r * 1.3;
            g.push(
              `<path d="M${n(x)} ${n(y - r)}L${n(x + r)} ${n(y)}L${n(x)} ${n(y + r)}L${n(x - r)} ${n(y)}Z"/>`,
            );
          } else g.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(p.r)}"/>`);
        }
        parts.push(
          `<g fill="${p.fill}"${p.stroke ? ` stroke="${p.stroke}" stroke-width="1.25"` : ""}${p.alpha != null && p.alpha < 1 ? ` opacity="${p.alpha}"` : ""}>${g.join("")}</g>`,
        );
        break;
      }
      case "text": {
        const dy = p.baseline === "top" ? "0.8em" : p.baseline === "bottom" ? "0" : "0.35em";
        const rot = p.rot ? ` transform="rotate(${p.rot} ${n(p.x)} ${n(p.y)})"` : "";
        const sup = p.sup
          ? `<tspan font-size="${n(p.size * 0.72)}" dy="-${n(p.size * 0.38)}">${xml(p.sup)}</tspan>`
          : "";
        parts.push(
          `<text x="${n(p.x)}" y="${n(p.y)}" dy="${dy}" font-size="${p.size}" font-weight="${p.weight ?? 400}" fill="${p.color}" text-anchor="${p.anchor ?? "start"}"${rot}>${xml(p.s)}${sup}</text>`,
        );
        break;
      }
      case "image":
        parts.push(
          `<image x="${n(p.x)}" y="${n(p.y)}" width="${n(p.w)}" height="${n(p.h)}" preserveAspectRatio="none" style="image-rendering:${p.iw * p.ih > 40000 ? "auto" : "pixelated"}" href="${imageURL(p.rgba, p.iw, p.ih)}"/>`,
        );
        break;
      case "clip":
        clip++;
        open++;
        parts.push(
          `<clipPath id="c${clip}"><rect x="${n(p.x)}" y="${n(p.y)}" width="${n(p.w)}" height="${n(p.h)}"/></clipPath><g clip-path="url(#c${clip})">`,
        );
        break;
      case "unclip":
        if (open > 0) {
          open--;
          parts.push("</g>");
        }
        break;
    }
  }
  while (open-- > 0) parts.push("</g>");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="${SANS}">${parts.join("")}</svg>`;
}

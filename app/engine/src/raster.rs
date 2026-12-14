//! A small software rasterizer for the figure's display list (labels, frame, legend, colorbar),
//! so headless renders carry the same furniture the webview draws on its overlay canvas.

use fontdue::{Font, FontSettings};
use std::sync::OnceLock;

use crate::labels::Prim;
use crate::math::hex;

pub struct Fonts {
    regular: Font,
    bold: Font,
    fallback: Font,
}

const SYSTEM_REGULAR: [&str; 7] = [
    "/System/Library/Fonts/Supplemental/Arial.ttf",
    "/Library/Fonts/Arial.ttf",
    "C:\\Windows\\Fonts\\arial.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    "/usr/share/fonts/liberation-sans/LiberationSans-Regular.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/TTF/DejaVuSans.ttf",
];
const SYSTEM_BOLD: [&str; 7] = [
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "/Library/Fonts/Arial Bold.ttf",
    "C:\\Windows\\Fonts\\arialbd.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    "/usr/share/fonts/liberation-sans/LiberationSans-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
];

fn load(paths: &[&str], embedded: &'static [u8]) -> Font {
    for p in paths {
        if let Ok(bytes) = std::fs::read(p)
            && let Ok(f) = Font::from_bytes(bytes, FontSettings::default())
        {
            return f;
        }
    }
    Font::from_bytes(embedded, FontSettings::default()).expect("embedded font parses")
}

pub fn fonts() -> &'static Fonts {
    static F: OnceLock<Fonts> = OnceLock::new();
    F.get_or_init(|| {
        let reg: &'static [u8] = include_bytes!("../assets/KaTeX_Main-Regular.ttf");
        let bold: &'static [u8] = include_bytes!("../assets/KaTeX_Main-Bold.ttf");
        Fonts {
            regular: load(&SYSTEM_REGULAR, reg),
            bold: load(&SYSTEM_BOLD, bold),
            fallback: Font::from_bytes(reg, FontSettings::default()).expect("embedded font parses"),
        }
    })
}

/// A glyph to draw: which font has it, the character, and a size/raise for superscripts.
fn glyph<'a>(f: &'a Fonts, font: &'a Font, c: char) -> (&'a Font, char, f32, f32) {
    if font.has_glyph(c) {
        return (font, c, 1.0, 0.0);
    }
    // Superscript digits the font lacks: the plain digit, smaller and raised.
    let plain = match c {
        '⁻' => Some('-'),
        '⁰' => Some('0'),
        '¹' => Some('1'),
        '²' => Some('2'),
        '³' => Some('3'),
        '⁴'..='⁹' => char::from_u32(c as u32 - '⁴' as u32 + '4' as u32),
        '−' => return (font, '-', 1.0, 0.0),
        _ => None,
    };
    if let Some(p) = plain {
        return (font, p, 0.68, 0.36);
    }
    if f.fallback.has_glyph(c) {
        (&f.fallback, c, 1.0, 0.0)
    } else {
        (font, '?', 1.0, 0.0)
    }
}

/// Straight-alpha RGBA8 image with a pixel scale, drawn in CSS-pixel coordinates.
pub struct Canvas {
    pub w: u32,
    pub h: u32,
    pub px: Vec<u8>,
    scale: f64,
    clip: Option<[f64; 4]>,
}

impl Canvas {
    pub fn new(w: u32, h: u32, scale: f64, bg: [f32; 3]) -> Canvas {
        let mut px = Vec::with_capacity((w * h * 4) as usize);
        let b = [
            (bg[0] * 255.0).round() as u8,
            (bg[1] * 255.0).round() as u8,
            (bg[2] * 255.0).round() as u8,
            255,
        ];
        for _ in 0..w * h {
            px.extend_from_slice(&b);
        }
        Canvas {
            w,
            h,
            px,
            scale,
            clip: None,
        }
    }

    /// Copies opaque-or-premultiplied device pixels in at a device-pixel offset.
    pub fn blit(&mut self, src: &[u8], sw: u32, sh: u32, x0: u32, y0: u32) {
        for j in 0..sh.min(self.h.saturating_sub(y0)) {
            for i in 0..sw.min(self.w.saturating_sub(x0)) {
                let s = &src[((j * sw + i) * 4) as usize..][..4];
                let d = (((j + y0) * self.w + i + x0) * 4) as usize;
                let a = s[3] as f32 / 255.0;
                for c in 0..3 {
                    // Source is premultiplied by the renderer's blending.
                    self.px[d + c] = (s[c] as f32 + self.px[d + c] as f32 * (1.0 - a)).round().min(255.0) as u8;
                }
            }
        }
    }

    fn put(&mut self, x: i64, y: i64, rgb: [f32; 3], a: f32) {
        if a <= 0.0 || x < 0 || y < 0 || x >= self.w as i64 || y >= self.h as i64 {
            return;
        }
        if let Some(c) = self.clip {
            let (fx, fy) = (x as f64 + 0.5, y as f64 + 0.5);
            if fx < c[0] || fy < c[1] || fx > c[2] || fy > c[3] {
                return;
            }
        }
        let d = ((y as u32 * self.w + x as u32) * 4) as usize;
        let a = a.min(1.0);
        for k in 0..3 {
            self.px[d + k] = (rgb[k] * 255.0 * a + self.px[d + k] as f32 * (1.0 - a)).round() as u8;
        }
    }

    fn fill_rect(&mut self, x: f64, y: f64, w: f64, h: f64, rgb: [f32; 3], alpha: f32) {
        let s = self.scale;
        let (x0, y0, x1, y1) = (x * s, y * s, (x + w) * s, (y + h) * s);
        for j in y0.floor() as i64..y1.ceil() as i64 {
            let cy = (y1.min(j as f64 + 1.0) - y0.max(j as f64)).clamp(0.0, 1.0);
            for i in x0.floor() as i64..x1.ceil() as i64 {
                let cx = (x1.min(i as f64 + 1.0) - x0.max(i as f64)).clamp(0.0, 1.0);
                self.put(i, j, rgb, (cx * cy) as f32 * alpha);
            }
        }
    }

    /// An antialiased segment of `width` CSS pixels with butt-ish ends.
    fn line(&mut self, a: [f64; 2], b: [f64; 2], width: f64, rgb: [f32; 3], alpha: f32) {
        let s = self.scale;
        let (ax, ay, bx, by) = (a[0] * s, a[1] * s, b[0] * s, b[1] * s);
        let hw = (width * s / 2.0).max(0.35);
        let (dx, dy) = (bx - ax, by - ay);
        let len2 = dx * dx + dy * dy;
        let pad = hw + 1.0;
        for j in (ay.min(by) - pad).floor() as i64..=(ay.max(by) + pad).ceil() as i64 {
            for i in (ax.min(bx) - pad).floor() as i64..=(ax.max(bx) + pad).ceil() as i64 {
                let (px, py) = (i as f64 + 0.5, j as f64 + 0.5);
                // Butt caps, as the canvas draws them: distance across, and how far past an end.
                let len = len2.sqrt();
                let (along, across) = if len > 0.0 {
                    (
                        ((px - ax) * dx + (py - ay) * dy) / len,
                        ((px - ax) * dy - (py - ay) * dx).abs() / len,
                    )
                } else {
                    (0.0, ((px - ax).powi(2) + (py - ay).powi(2)).sqrt())
                };
                let past = (-along).max(along - len).max(0.0);
                let cover = (hw - across + 0.5).clamp(0.0, 1.0) * (0.5 - past + 0.5).clamp(0.0, 1.0);
                self.put(i, j, rgb, cover as f32 * alpha);
            }
        }
    }

    fn stroke_path(&mut self, pts: &[f64], width: f64, dash: Option<&[f64]>, rgb: [f32; 3], alpha: f32) {
        let mut prev: Option<[f64; 2]> = None;
        let mut travelled = 0.0;
        for p in pts.as_chunks::<2>().0.iter() {
            if !(p[0].is_finite() && p[1].is_finite()) {
                prev = None;
                travelled = 0.0;
                continue;
            }
            let cur = [p[0], p[1]];
            if let Some(a) = prev {
                match dash {
                    Some(d) if d.len() >= 2 && d[0] + d[1] > 0.0 => {
                        let len = ((cur[0] - a[0]).powi(2) + (cur[1] - a[1]).powi(2)).sqrt();
                        let period = d[0] + d[1];
                        let mut at = 0.0;
                        while at < len {
                            let phase = (travelled + at) % period;
                            let step = if phase < d[0] { d[0] - phase } else { period - phase };
                            let end = (at + step).min(len);
                            if phase < d[0] && len > 0.0 {
                                let q = |t: f64| [a[0] + (cur[0] - a[0]) * t / len, a[1] + (cur[1] - a[1]) * t / len];
                                self.line(q(at), q(end), width, rgb, alpha);
                            }
                            at = end.max(at + 1e-6);
                        }
                        travelled += len;
                    }
                    _ => self.line(a, cur, width, rgb, alpha),
                }
            }
            prev = Some(cur);
        }
    }

    fn mark(&mut self, x: f64, y: f64, r: f64, diamond: bool, rgb: [f32; 3]) {
        let s = self.scale;
        let (cx, cy, r) = (x * s, y * s, r * s);
        for j in (cy - r - 1.0).floor() as i64..=(cy + r + 1.0).ceil() as i64 {
            for i in (cx - r - 1.0).floor() as i64..=(cx + r + 1.0).ceil() as i64 {
                let (dx, dy) = (i as f64 + 0.5 - cx, j as f64 + 0.5 - cy);
                let d = if diamond {
                    (dx.abs() + dy.abs()) * std::f64::consts::FRAC_1_SQRT_2 - r * 0.92
                } else {
                    (dx * dx + dy * dy).sqrt() - r
                };
                self.put(i, j, rgb, (0.5 - d).clamp(0.0, 1.0) as f32);
            }
        }
    }

    #[allow(clippy::too_many_arguments)]
    fn image(&mut self, x: f64, y: f64, w: f64, h: f64, iw: u32, ih: u32, rgba: &[u8]) {
        let s = self.scale;
        if iw == 0 || ih == 0 || rgba.len() < (iw * ih * 4) as usize {
            return;
        }
        for j in (y * s).round() as i64..((y + h) * s).round() as i64 {
            let v = (((j as f64 + 0.5) / s - y) / h * ih as f64)
                .floor()
                .clamp(0.0, ih as f64 - 1.0) as usize;
            for i in (x * s).round() as i64..((x + w) * s).round() as i64 {
                let u = (((i as f64 + 0.5) / s - x) / w * iw as f64)
                    .floor()
                    .clamp(0.0, iw as f64 - 1.0) as usize;
                let p = &rgba[(v * iw as usize + u) * 4..][..4];
                self.put(
                    i,
                    j,
                    [p[0] as f32 / 255.0, p[1] as f32 / 255.0, p[2] as f32 / 255.0],
                    p[3] as f32 / 255.0,
                );
            }
        }
    }

    #[allow(clippy::too_many_arguments)]
    fn text(
        &mut self,
        x: f64,
        y: f64,
        s: &str,
        sup: Option<&str>,
        size: f64,
        rgb: [f32; 3],
        anchor: &str,
        baseline: &str,
        rot: f64,
        bold: bool,
    ) {
        let f = fonts();
        let font = if bold { &f.bold } else { &f.regular };
        let px = (size * self.scale) as f32;
        // Runs: the text, then an optional raised exponent.
        let mut glyphs: Vec<(&Font, char, f32, f32)> = s.chars().map(|c| glyph(f, font, c)).collect();
        if let Some(e) = sup {
            glyphs.extend(e.chars().map(|c| {
                let (g, ch, k, up) = glyph(f, font, c);
                (g, ch, k * 0.7, up + 0.42)
            }));
        }
        let lm = font.horizontal_line_metrics(px);
        let (ascent, descent) = lm.map(|m| (m.ascent, m.descent)).unwrap_or((px * 0.9, -px * 0.2));
        let width: f32 = glyphs
            .iter()
            .map(|(g, c, k, _)| g.metrics(*c, px * k).advance_width)
            .sum();
        // Coverage buffer in text-local device pixels; (0, 0) is the anchor point on the baseline.
        let pad = 2;
        let (bw, bh) = (
            width.ceil() as usize + pad * 2,
            (ascent - descent).ceil() as usize + pad * 2 + (px * 0.5) as usize,
        );
        let base_row = pad as f32 + ascent + px * 0.5;
        let mut cov = vec![0u8; bw * bh];
        let mut pen = pad as f32;
        for (g, c, k, up) in &glyphs {
            let (m, bitmap) = g.rasterize(*c, px * k);
            let gx = (pen + m.xmin as f32).round() as i64;
            let gy = (base_row - up * px - m.ymin as f32 - m.height as f32).round() as i64;
            for r in 0..m.height {
                for col in 0..m.width {
                    let (tx, ty) = (gx + col as i64, gy + r as i64);
                    if tx >= 0 && ty >= 0 && (tx as usize) < bw && (ty as usize) < bh {
                        let d = &mut cov[ty as usize * bw + tx as usize];
                        *d = (*d).max(bitmap[r * m.width + col]);
                    }
                }
            }
            pen += m.advance_width;
        }
        // Where the buffer sits relative to the anchor.
        let ox = match anchor {
            "middle" => -(width as f64) / 2.0,
            "end" => -(width as f64),
            _ => 0.0,
        } - pad as f64;
        let baseline_off = match baseline {
            "top" => ascent as f64,
            "middle" => (ascent + descent) as f64 / 2.0,
            "bottom" => descent as f64,
            _ => 0.0,
        };
        let oy = baseline_off - base_row as f64;
        let (ax, ay) = (x * self.scale, y * self.scale);
        let (sin, cos) = rot.to_radians().sin_cos();
        let corners = [
            [ox, oy],
            [ox + bw as f64, oy],
            [ox, oy + bh as f64],
            [ox + bw as f64, oy + bh as f64],
        ]
        .map(|c| [ax + c[0] * cos - c[1] * sin, ay + c[0] * sin + c[1] * cos]);
        let min = |k: usize| corners.iter().map(|c| c[k]).fold(f64::INFINITY, f64::min).floor() as i64;
        let max = |k: usize| corners.iter().map(|c| c[k]).fold(f64::NEG_INFINITY, f64::max).ceil() as i64;
        let sample = |u: f64, v: f64| -> f32 {
            let (u0, v0) = (u.floor(), v.floor());
            let at = |i: f64, j: f64| {
                if i < 0.0 || j < 0.0 || i >= bw as f64 || j >= bh as f64 {
                    0.0
                } else {
                    cov[j as usize * bw + i as usize] as f32 / 255.0
                }
            };
            let (fu, fv) = ((u - u0) as f32, (v - v0) as f32);
            let top = at(u0, v0) * (1.0 - fu) + at(u0 + 1.0, v0) * fu;
            let bot = at(u0, v0 + 1.0) * (1.0 - fu) + at(u0 + 1.0, v0 + 1.0) * fu;
            top * (1.0 - fv) + bot * fv
        };
        for j in min(1)..=max(1) {
            for i in min(0)..=max(0) {
                let (dx, dy) = (i as f64 + 0.5 - ax, j as f64 + 0.5 - ay);
                let (lx, ly) = (dx * cos + dy * sin, -dx * sin + dy * cos);
                let a = if rot == 0.0 {
                    let (u, v) = ((lx - ox).floor(), (ly - oy).floor());
                    if u < 0.0 || v < 0.0 || u >= bw as f64 || v >= bh as f64 {
                        0.0
                    } else {
                        cov[v as usize * bw + u as usize] as f32 / 255.0
                    }
                } else {
                    sample(lx - ox - 0.5, ly - oy - 0.5)
                };
                self.put(i, j, rgb, a);
            }
        }
    }

    pub fn draw(&mut self, prims: &[Prim]) {
        for p in prims {
            match p {
                Prim::Rect {
                    x,
                    y,
                    w,
                    h,
                    fill,
                    stroke,
                    width,
                } => {
                    if let Some(f) = fill {
                        self.fill_rect(*x, *y, *w, *h, hex(f), 1.0);
                    }
                    if let Some(s) = stroke {
                        let pts = [*x, *y, x + w, *y, x + w, y + h, *x, y + h, *x, *y];
                        self.stroke_path(&pts, width.unwrap_or(1.0), None, hex(s), 1.0);
                    }
                }
                Prim::Path {
                    pts,
                    stroke,
                    width,
                    dash,
                    alpha,
                    ..
                } => {
                    if let Some(s) = stroke {
                        self.stroke_path(
                            pts,
                            width.unwrap_or(1.0),
                            dash.as_deref(),
                            hex(s),
                            alpha.unwrap_or(1.0) as f32,
                        );
                    }
                }
                Prim::Marks {
                    pts, r, fill, shape, ..
                } => {
                    for q in pts.as_chunks::<2>().0.iter() {
                        self.mark(q[0], q[1], *r, *shape == Some("diamond"), hex(fill));
                    }
                }
                Prim::Text {
                    x,
                    y,
                    s,
                    sup,
                    size,
                    color,
                    anchor,
                    baseline,
                    rot,
                    weight,
                } => self.text(
                    *x,
                    *y,
                    s,
                    sup.as_deref(),
                    *size,
                    hex(color),
                    anchor.unwrap_or("start"),
                    baseline.unwrap_or("alphabetic"),
                    rot.unwrap_or(0.0),
                    weight.unwrap_or(400) >= 600,
                ),
                Prim::Image {
                    x,
                    y,
                    w,
                    h,
                    iw,
                    ih,
                    rgba,
                } => self.image(*x, *y, *w, *h, *iw, *ih, rgba),
                Prim::Clip { x, y, w, h } => {
                    let s = self.scale;
                    self.clip = Some([x * s, y * s, (x + w) * s, (y + h) * s]);
                }
                Prim::Unclip => self.clip = None,
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ink(c: &Canvas) -> usize {
        c.px.as_chunks::<4>().0.iter().filter(|p| p[0] < 128).count()
    }
    fn text(s: &str, anchor: &'static str, rot: Option<f64>) -> Prim {
        Prim::Text {
            x: 50.0,
            y: 50.0,
            s: s.into(),
            sup: None,
            size: 14.0,
            color: "#000000".into(),
            anchor: Some(anchor),
            baseline: Some("middle"),
            rot,
            weight: None,
        }
    }

    #[test]
    fn text_puts_ink_on_the_page_at_its_anchor() {
        let mut c = Canvas::new(100, 100, 1.0, [1.0; 3]);
        c.draw(&[text("1234", "start", None)]);
        let n = ink(&c);
        assert!(n > 40, "only {n} dark pixels");
        // Start-anchored: nothing left of x = 49.
        assert!(
            c.px.as_chunks::<4>()
                .0
                .iter()
                .enumerate()
                .all(|(k, p)| p[0] > 128 || (k % 100) >= 49)
        );
        let mut e = Canvas::new(100, 100, 1.0, [1.0; 3]);
        e.draw(&[text("1234", "end", None)]);
        assert!(
            e.px.as_chunks::<4>()
                .0
                .iter()
                .enumerate()
                .all(|(k, p)| p[0] > 128 || (k % 100) <= 51)
        );
    }

    #[test]
    fn rotated_text_stands_upright() {
        let mut c = Canvas::new(100, 100, 1.0, [1.0; 3]);
        c.draw(&[text("height", "middle", Some(-90.0))]);
        let dark: Vec<(usize, usize)> =
            c.px.as_chunks::<4>()
                .0
                .iter()
                .enumerate()
                .filter(|(_, p)| p[0] < 128)
                .map(|(k, _)| (k % 100, k / 100))
                .collect();
        let span =
            |f: fn(&(usize, usize)) -> usize| dark.iter().map(f).max().unwrap() - dark.iter().map(f).min().unwrap();
        assert!(span(|p| p.1) > span(|p| p.0) * 2, "not vertical");
    }

    #[test]
    fn superscripts_fall_back_to_raised_digits() {
        let mut c = Canvas::new(100, 100, 1.0, [1.0; 3]);
        c.draw(&[text("10⁻³⁸", "middle", None)]);
        assert!(ink(&c) > 30);
    }

    #[test]
    fn lines_rects_marks_and_clips_draw() {
        let mut c = Canvas::new(40, 40, 2.0, [1.0; 3]);
        c.draw(&[
            Prim::Rect {
                x: 2.0,
                y: 2.0,
                w: 6.0,
                h: 6.0,
                fill: Some("#000000".into()),
                stroke: None,
                width: None,
            },
            Prim::Clip {
                x: 0.0,
                y: 0.0,
                w: 10.0,
                h: 20.0,
            },
            Prim::Path {
                pts: vec![0.0, 15.0, 20.0, 15.0],
                stroke: Some("#000000".into()),
                fill: None,
                width: Some(1.0),
                dash: None,
                alpha: None,
            },
            Prim::Unclip,
        ]);
        let at = |x: usize, y: usize| c.px[(y * 40 + x) * 4];
        assert_eq!(at(8, 8), 0);
        assert_eq!(at(30, 8), 255);
        // The line is clipped at x = 10 css px = 20 device px.
        assert!(at(10, 30) < 80);
        assert_eq!(at(30, 30), 255);
    }

    #[test]
    fn dashes_leave_gaps() {
        let mut solid = Canvas::new(100, 10, 1.0, [1.0; 3]);
        let mut dashed = Canvas::new(100, 10, 1.0, [1.0; 3]);
        let path = |dash| Prim::Path {
            pts: vec![0.0, 5.0, 100.0, 5.0],
            stroke: Some("#000000".into()),
            fill: None,
            width: Some(2.0),
            dash,
            alpha: None,
        };
        solid.draw(&[path(None)]);
        dashed.draw(&[path(Some(vec![6.0, 4.0]))]);
        let (s, d) = (ink(&solid) as f64, ink(&dashed) as f64);
        assert!(d > s * 0.45 && d < s * 0.75, "{d} of {s}");
    }
}

//! Everything on a figure that is not data: tick labels, axis titles, the 2D frame, legend and
//! colorbar. Emitted as a small display list. The webview draws it on a canvas above the GPU
//! canvas with the app's fonts; the headless renderer rasterizes the same list (see `raster`).

use glam::DVec3;
use serde::Serialize;

use crate::camera::{Nav, Window2D, project};
use crate::colormap;
use crate::math::{Scale, Tick, ticks};
use crate::scene::{HALF, Kind, Meta};

fn no<T>(o: &Option<T>) -> bool {
    o.is_none()
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(tag = "t", rename_all = "lowercase")]
pub enum Prim {
    Rect {
        x: f64,
        y: f64,
        w: f64,
        h: f64,
        #[serde(skip_serializing_if = "no")]
        fill: Option<String>,
        #[serde(skip_serializing_if = "no")]
        stroke: Option<String>,
        #[serde(skip_serializing_if = "no")]
        width: Option<f64>,
    },
    /// Flat x,y pairs; a NaN pair (null in JSON) breaks the path.
    Path {
        pts: Vec<f64>,
        #[serde(skip_serializing_if = "no")]
        stroke: Option<String>,
        #[serde(skip_serializing_if = "no")]
        fill: Option<String>,
        #[serde(skip_serializing_if = "no")]
        width: Option<f64>,
        #[serde(skip_serializing_if = "no")]
        dash: Option<Vec<f64>>,
        #[serde(skip_serializing_if = "no")]
        alpha: Option<f64>,
    },
    Marks {
        pts: Vec<f64>,
        r: f64,
        fill: String,
        #[serde(skip_serializing_if = "no")]
        stroke: Option<String>,
        #[serde(skip_serializing_if = "no")]
        shape: Option<&'static str>,
    },
    Text {
        x: f64,
        y: f64,
        s: String,
        /// Raised exponent after `s` ("10" + sup "-3").
        #[serde(skip_serializing_if = "no")]
        sup: Option<String>,
        size: f64,
        color: String,
        #[serde(skip_serializing_if = "no")]
        anchor: Option<&'static str>,
        #[serde(skip_serializing_if = "no")]
        baseline: Option<&'static str>,
        #[serde(skip_serializing_if = "no")]
        rot: Option<f64>,
        #[serde(skip_serializing_if = "no")]
        weight: Option<u32>,
    },
    Image {
        x: f64,
        y: f64,
        w: f64,
        h: f64,
        iw: u32,
        ih: u32,
        rgba: Vec<u8>,
    },
    Clip {
        x: f64,
        y: f64,
        w: f64,
        h: f64,
    },
    Unclip,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct Rect {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

/// Advance width of `s` in a Helvetica-like sans, without a font: good to a few percent for the
/// digits and short words on a figure, which is all the margins need.
pub fn text_width(s: &str, size: f64) -> f64 {
    s.chars()
        .map(|c| match c {
            '0'..='9' => 0.556,
            '.' | ',' | ' ' | ':' | ';' | 'i' | 'l' | 'j' | '\'' | '|' | 'I' | '!' => 0.278,
            '-' | '(' | ')' | '[' | ']' | 'f' | 't' | 'r' => 0.333,
            '×' | '+' | '=' | '<' | '>' | '−' => 0.584,
            '⁻' | '⁰' | '¹' | '²' | '³' | '⁴' | '⁵' | '⁶' | '⁷' | '⁸' | '⁹' => 0.36,
            'm' | 'w' | 'M' | 'W' => 0.83,
            'A'..='Z' => 0.69,
            _ => 0.55,
        })
        .sum::<f64>()
        * size
}

pub struct Layout2D {
    pub prims: Vec<Prim>,
    /// The data area in CSS pixels.
    pub rect: Rect,
    pub tx: Vec<Tick>,
    pub ty: Vec<Tick>,
}

fn text(x: f64, y: f64, s: impl Into<String>, size: f64, color: &str) -> Prim {
    Prim::Text {
        x,
        y,
        s: s.into(),
        sup: None,
        size,
        color: color.into(),
        anchor: None,
        baseline: None,
        rot: None,
        weight: None,
    }
}
impl Prim {
    fn anchor(mut self, a: &'static str) -> Self {
        if let Prim::Text { anchor, .. } = &mut self {
            *anchor = Some(a);
        }
        self
    }
    fn baseline(mut self, b: &'static str) -> Self {
        if let Prim::Text { baseline, .. } = &mut self {
            *baseline = Some(b);
        }
        self
    }
    fn bold(mut self) -> Self {
        if let Prim::Text { weight, .. } = &mut self {
            *weight = Some(600);
        }
        self
    }
    fn rot(mut self, deg: f64) -> Self {
        if let Prim::Text { rot, .. } = &mut self {
            *rot = Some(deg);
        }
        self
    }
    fn tick(mut self, t: &Tick) -> Self {
        if let (Prim::Text { s, sup, .. }, Some(e)) = (&mut self, &t.sup) {
            *s = "10".into();
            *sup = Some(e.clone());
        }
        self
    }
}
fn stroke(pts: Vec<f64>, color: &str, width: f64) -> Prim {
    Prim::Path {
        pts,
        stroke: Some(color.into()),
        fill: None,
        width: Some(width),
        dash: None,
        alpha: None,
    }
}

/// The largest centred box inside `r` with the window's aspect, so x and y units are equally long.
pub fn letterbox(r: Rect, sx: f64, sy: f64) -> Rect {
    if !(sx > 0.0 && sy > 0.0 && sx.is_finite() && sy.is_finite()) {
        return r;
    }
    let k = (r.w / sx).min(r.h / sy);
    let (w, h) = (sx * k, sy * k);
    Rect {
        x: r.x + (r.w - w) / 2.0,
        y: r.y + (r.h - h) / 2.0,
        w,
        h,
    }
}

/// The 2D figure around the data: margins, frame, ticks, titles, colorbar, legend. `ranges[i]` is
/// the value range of grid series i (None for other kinds).
pub fn layout_2d(m: &Meta, ranges: &[Option<(f32, f32)>], win: &Window2D, w: f64, h: f64) -> Layout2D {
    let th = &m.theme;
    let (sx, sy) = (m.scale(0), m.scale(1));
    let tx = ticks(win.x[0], win.x[1], sx, ((w / 110.0).round() as usize).max(2));
    let ty = ticks(win.y[0], win.y[1], sy, ((h / 70.0).round() as usize).max(2));
    let visible: Vec<usize> = (0..m.series.len()).filter(|&i| !m.is_hidden(i)).collect();
    let bar = visible.iter().copied().find(|&i| m.series[i].kind.is_grid());
    let y_label_w = ty
        .iter()
        .filter(|t| !t.minor)
        .map(|t| text_width(&t.label, 11.0))
        .fold(18.0, f64::max);
    let top = if m.show_title { 34.0 } else { 14.0 };
    let left = (y_label_w + 34.0).ceil();
    let right = if bar.is_some() { 78.0 } else { 18.0 };
    let bottom = 44.0;
    let mut rect = Rect {
        x: left,
        y: top,
        w: (w - left - right).max(10.0),
        h: (h - top - bottom).max(10.0),
    };
    if m.equal {
        rect = letterbox(rect, (win.x[1] - win.x[0]).abs(), (win.y[1] - win.y[0]).abs());
    }
    let (rx, ry) = (m.reverse.x, m.reverse.y);
    let to_px = |v: f64| {
        let f = (v - win.x[0]) / (win.x[1] - win.x[0]);
        rect.x + if rx { 1.0 - f } else { f } * rect.w
    };
    let to_py = |v: f64| {
        let f = (v - win.y[0]) / (win.y[1] - win.y[0]);
        rect.y + rect.h - if ry { 1.0 - f } else { f } * rect.h
    };
    let mut p: Vec<Prim> = Vec::new();

    // hline labels ride on their line, inside the data area.
    p.push(Prim::Clip {
        x: rect.x,
        y: rect.y,
        w: rect.w,
        h: rect.h,
    });
    for &i in &visible {
        let s = &m.series[i];
        if s.kind == Kind::Hline {
            let y = to_py(sy.fwd(s.level));
            if y.is_finite() {
                p.push(
                    text(rect.x + rect.w - 6.0, y - 3.0, s.label.as_str(), 10.5, &s.color)
                        .anchor("end")
                        .baseline("bottom"),
                );
            }
        }
    }
    p.push(Prim::Unclip);

    p.push(Prim::Rect {
        x: rect.x,
        y: rect.y,
        w: rect.w,
        h: rect.h,
        fill: None,
        stroke: Some(th.frame.clone()),
        width: Some(1.0),
    });
    let mut marks = Vec::new();
    for t in &tx {
        let x = to_px(t.w);
        let len = if t.minor { 2.5 } else { 4.5 };
        marks.extend([x, rect.y + rect.h, x, rect.y + rect.h + len, f64::NAN, f64::NAN]);
        if !t.minor {
            p.push(
                text(x, rect.y + rect.h + 8.0, t.label.as_str(), 11.0, &th.muted)
                    .anchor("middle")
                    .baseline("top")
                    .tick(t),
            );
        }
    }
    for t in &ty {
        let y = to_py(t.w);
        let len = if t.minor { 2.5 } else { 4.5 };
        marks.extend([rect.x, y, rect.x - len, y, f64::NAN, f64::NAN]);
        if !t.minor {
            p.push(
                text(rect.x - 8.0, y, t.label.as_str(), 11.0, &th.muted)
                    .anchor("end")
                    .baseline("middle")
                    .tick(t),
            );
        }
    }
    p.push(stroke(marks, &th.frame, 1.0));
    if let Some(t) = m.titles.x.as_deref() {
        let c = m.axis_color.x.as_deref().unwrap_or(&th.ink);
        p.push(
            // Under the plot area, which a letterbox can lift off the panel's bottom edge.
            text(rect.x + rect.w / 2.0, rect.y + rect.h + bottom - 8.0, t, 12.0, c)
                .anchor("middle")
                .baseline("bottom")
                .bold(),
        );
    }
    if let Some(t) = m.titles.y.as_deref() {
        let c = m.axis_color.y.as_deref().unwrap_or(&th.ink);
        p.push(
            text(rect.x - left + 14.0, rect.y + rect.h / 2.0, t, 12.0, c)
                .anchor("middle")
                .baseline("middle")
                .bold()
                .rot(-90.0),
        );
    }
    if m.show_title {
        p.push(
            text(rect.x, 12.0, m.title.as_str(), 13.0, &th.ink)
                .baseline("top")
                .bold(),
        );
    }

    // Colorbar for the first visible grid.
    if let Some(i) = bar {
        let (lo, hi) = ranges.get(i).copied().flatten().unwrap_or((0.0, 1.0));
        let (lo, hi) = (lo as f64, hi as f64);
        let row = colormap::row(m.series[i].colormap.as_deref());
        let bx = rect.x + rect.w + 14.0;
        let bw = 12.0;
        let steps = 64u32;
        let mut rgba = Vec::with_capacity(steps as usize * 4);
        for k in 0..steps {
            let c = colormap::sample(row, 1.0 - k as f32 / (steps - 1) as f32);
            rgba.extend([(c[0] * 255.0) as u8, (c[1] * 255.0) as u8, (c[2] * 255.0) as u8, 255]);
        }
        p.push(Prim::Image {
            x: bx,
            y: rect.y,
            w: bw,
            h: rect.h,
            iw: 1,
            ih: steps,
            rgba,
        });
        p.push(Prim::Rect {
            x: bx,
            y: rect.y,
            w: bw,
            h: rect.h,
            fill: None,
            stroke: Some(th.frame.clone()),
            width: Some(0.75),
        });
        for t in ticks(lo, hi, Scale::Linear, ((rect.h / 60.0).round() as usize).max(2)) {
            let span = if hi - lo == 0.0 { 1.0 } else { hi - lo };
            let y = rect.y + rect.h - (t.w - lo) / span * rect.h;
            p.push(stroke(vec![bx + bw, y, bx + bw + 3.0, y], &th.frame, 1.0));
            p.push(text(bx + bw + 5.0, y, t.label.as_str(), 10.0, &th.muted).baseline("middle"));
        }
    }

    // Legend, grids first like the draw order.
    let mut named: Vec<usize> = visible
        .iter()
        .copied()
        .filter(|&i| m.series[i].kind != Kind::Hline)
        .collect();
    named.sort_by_key(|&i| !m.series[i].kind.is_grid());
    if m.legend && named.len() > 1 {
        let lw = named
            .iter()
            .map(|&i| text_width(&m.series[i].label, 11.0))
            .fold(0.0, f64::max)
            + 34.0;
        let lh = named.len() as f64 * 17.0 + 8.0;
        let lx = rect.x + rect.w - lw - 8.0;
        let ly = rect.y + 8.0;
        p.push(Prim::Rect {
            x: lx,
            y: ly,
            w: lw,
            h: lh,
            fill: Some(th.bg.clone()),
            stroke: Some(th.grid.clone()),
            width: Some(1.0),
        });
        for (k, &i) in named.iter().enumerate() {
            let s = &m.series[i];
            let y = ly + 12.0 + k as f64 * 17.0;
            match s.kind {
                Kind::Points => p.push(Prim::Marks {
                    pts: vec![lx + 15.0, y],
                    r: 3.5,
                    fill: s.color.clone(),
                    stroke: None,
                    shape: Some(if s.measured { "diamond" } else { "circle" }),
                }),
                Kind::Surface | Kind::Heatmap => {
                    let c = colormap::sample(colormap::row(s.colormap.as_deref()), 0.6);
                    let css = format!(
                        "#{:02x}{:02x}{:02x}",
                        (c[0] * 255.0).round() as u8,
                        (c[1] * 255.0).round() as u8,
                        (c[2] * 255.0).round() as u8
                    );
                    p.push(Prim::Rect {
                        x: lx + 9.0,
                        y: y - 5.0,
                        w: 12.0,
                        h: 10.0,
                        fill: Some(css),
                        stroke: None,
                        width: None,
                    });
                }
                _ => p.push(Prim::Path {
                    pts: vec![lx + 8.0, y, lx + 22.0, y],
                    stroke: Some(s.color.clone()),
                    fill: None,
                    width: Some(2.0),
                    dash: (s.kind == Kind::Line && s.dashed).then(|| vec![4.0, 3.0]),
                    alpha: None,
                }),
            }
            p.push(text(lx + 28.0, y, s.label.as_str(), 11.0, &th.ink).baseline("middle"));
        }
    }
    Layout2D { prims: p, rect, tx, ty }
}

/// Major ticks of a 3D axis in world coordinates, for the grid panes.
pub fn grid_ticks_3d(m: &Meta, axis: usize) -> Vec<f64> {
    let e = m.extent.get(axis);
    let ax = m.space().ax[axis];
    ticks(e[0], e[1], m.scale(axis), 6)
        .iter()
        .filter(|t| !t.minor)
        .map(|t| ax.world_w(t.w))
        .collect()
}

/// A point along a box edge, by world coordinate along its axis.
type EdgeFn = Box<dyn Fn(f64) -> [f64; 3]>;

/// Tick labels and axis titles of the 3D box, placed along the edges nearest the camera.
pub fn labels_3d(m: &Meta, nav: &Nav, w: f64, h: f64) -> Vec<Prim> {
    let vp = nav.view_proj(w / h.max(1.0));
    let proj = |p: [f64; 3]| project(&vp, DVec3::from(p), w, h);
    let ev = nav.eye();
    let [hx, hy, hz] = HALF;
    let front = [if ev.x > 0.0 { 1.0 } else { -1.0 }, if ev.y > 0.0 { 1.0 } else { -1.0 }];
    let center = proj([0.0, 0.0, 0.0]);
    let th = &m.theme;
    let sp = m.space();
    let mut out = Vec::new();
    // The vertical edge furthest left on screen carries z.
    let mut zb = [hx, hy];
    let mut best = f64::INFINITY;
    for sx in [-1.0, 1.0] {
        for sy in [-1.0, 1.0] {
            let p = proj([sx * hx, sy * hy, 0.0]);
            if p[0] < best {
                best = p[0];
                zb = [sx * hx, sy * hy];
            }
        }
    }
    for ax in 0..3usize {
        // Point on this axis' labelled edge, and the outward direction in world space.
        let (edge, outv): (EdgeFn, [f64; 3]) = match ax {
            0 => (Box::new(move |t| [t, front[1] * hy, -hz]), [0.0, front[1], 0.0]),
            1 => (Box::new(move |t| [front[0] * hx, t, -hz]), [front[0], 0.0, 0.0]),
            _ => (
                Box::new(move |t| [zb[0], zb[1], t]),
                [zb[0].signum(), zb[1].signum(), 0.0],
            ),
        };
        let p0 = proj(edge(-HALF[ax]));
        let p1 = proj(edge(HALF[ax]));
        let len = (p1[0] - p0[0]).hypot(p1[1] - p0[1]);
        if len < 40.0 {
            continue;
        }
        let e = m.extent.get(ax);
        let target = ((len / 70.0).round() as usize).clamp(3, 7);
        // The bottom z tick sits on the corner the x and y labels share.
        let tk: Vec<Tick> = ticks(e[0], e[1], m.scale(ax), target)
            .into_iter()
            .filter(|k| !k.minor && !(ax == 2 && k.w - e[0] < (e[1] - e[0]) * 0.06))
            .collect();
        let off = 0.09;
        let mut mx = 0.0;
        for k in &tk {
            let b = edge(sp.ax[ax].world_w(k.w));
            let p = proj([b[0] + outv[0] * off, b[1] + outv[1] * off, b[2] + outv[2] * off]);
            mx += p[0];
            let dx = p[0] - center[0];
            let anchor = if dx.abs() < 12.0 {
                "middle"
            } else if dx < 0.0 {
                "end"
            } else {
                "start"
            };
            out.push(
                text(p[0], p[1], k.label.as_str(), 11.0, &th.muted)
                    .anchor(anchor)
                    .baseline("middle")
                    .tick(k),
            );
        }
        let title = m.titles.get(ax);
        if let (Some(title), false) = (title, tk.is_empty()) {
            let mid = edge(0.0);
            let far = 0.32;
            let p = proj([mid[0] + outv[0] * far, mid[1] + outv[1] * far, mid[2] + outv[2] * far]);
            let dx = p[0] - center[0];
            let ang = (p1[1] - p0[1]).atan2(p1[0] - p0[0]).to_degrees();
            let rot = if ang > 90.0 {
                ang - 180.0
            } else if ang < -90.0 {
                ang + 180.0
            } else {
                ang
            };
            let color = m.axis_color.get(ax).unwrap_or(&th.ink);
            let (x, anchor, r) = if ax == 2 {
                (p[0].min(mx / tk.len() as f64 - 30.0).max(14.0), "middle", -90.0)
            } else if dx.abs() < 30.0 || rot.abs() > 8.0 {
                (p[0], "middle", if rot.abs() > 8.0 { rot } else { 0.0 })
            } else {
                (p[0], if dx < 0.0 { "end" } else { "start" }, 0.0)
            };
            let mut t = text(x, p[1], title, 12.0, color)
                .anchor(anchor)
                .baseline("middle")
                .bold();
            if r != 0.0 {
                t = t.rot(r);
            }
            out.push(t);
        }
    }
    out
}

/// The display list as JSON for the bridge. NaN path breaks serialize as null.
pub fn to_json(prims: &[Prim]) -> String {
    serde_json::to_string(prims).unwrap_or_else(|_| "[]".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::scene::{Extent, PerAxis, SeriesMeta};

    fn meta() -> Meta {
        Meta {
            dims: 2,
            extent: Extent {
                x: [0.0, 10.0],
                y: [0.0, 1.0],
                z: [0.0, 1.0],
            },
            titles: PerAxis {
                x: Some("time [s]".into()),
                y: Some("lag".into()),
                z: Some("height".into()),
            },
            series: vec![
                SeriesMeta {
                    kind: Kind::Line,
                    label: "model".into(),
                    color: "#1d9e75".into(),
                    ..SeriesMeta::default()
                },
                SeriesMeta {
                    kind: Kind::Points,
                    label: "measured".into(),
                    color: "#d85a30".into(),
                    measured: true,
                    ..SeriesMeta::default()
                },
            ],
            ..Meta::default()
        }
    }
    fn texts(p: &[Prim]) -> Vec<String> {
        p.iter()
            .filter_map(|q| match q {
                Prim::Text { s, .. } => Some(s.clone()),
                _ => None,
            })
            .collect()
    }

    #[test]
    fn rect_leaves_room_for_labels_and_grows_with_wide_ticks() {
        let m = meta();
        let l = layout_2d(&m, &[None, None], &m.home_window(), 800.0, 400.0);
        assert!(l.rect.x >= 52.0 && l.rect.y == 14.0);
        assert!((l.rect.x + l.rect.w - (800.0 - 18.0)).abs() < 1e-9);
        assert!((l.rect.y + l.rect.h - (400.0 - 44.0)).abs() < 1e-9);
        let wide = Window2D {
            x: [0.0, 10.0],
            y: [0.0, 123456.0],
        };
        assert!(layout_2d(&m, &[None, None], &wide, 800.0, 400.0).rect.x > l.rect.x);
    }

    #[test]
    fn layout_has_ticks_titles_and_a_legend() {
        let m = meta();
        let l = layout_2d(
            &m,
            &[None, None],
            &Window2D {
                x: [0.0, 10.0],
                y: [0.0, 1.0],
            },
            800.0,
            400.0,
        );
        let t = texts(&l.prims);
        for want in ["0", "2", "10", "0.4", "time [s]", "lag", "model", "measured"] {
            assert!(t.iter().any(|s| s == want), "missing {want} in {t:?}");
        }
        assert!(l.prims.iter().any(|p| matches!(
            p,
            Prim::Marks {
                shape: Some("diamond"),
                ..
            }
        )));
    }

    #[test]
    fn single_series_has_no_legend_and_grids_get_a_colorbar() {
        let mut m = meta();
        m.series.truncate(1);
        let l = layout_2d(&m, &[None], &m.home_window(), 800.0, 400.0);
        assert!(!texts(&l.prims).iter().any(|s| s == "model"));
        m.series = vec![SeriesMeta {
            kind: Kind::Heatmap,
            label: "field".into(),
            ..SeriesMeta::default()
        }];
        let l = layout_2d(&m, &[Some((-2.0, 2.0))], &m.home_window(), 800.0, 400.0);
        assert!(l.prims.iter().any(|p| matches!(p, Prim::Image { iw: 1, ih: 64, .. })));
        assert!((l.rect.x + l.rect.w - (800.0 - 78.0)).abs() < 1e-9);
        assert!(texts(&l.prims).iter().any(|s| s == "-2"));
    }

    #[test]
    fn log_decades_render_as_ten_with_a_raised_exponent() {
        let mut m = meta();
        m.scales.x = Some("log".into());
        let l = layout_2d(
            &m,
            &[None, None],
            &Window2D {
                x: [-3.0, 2.0],
                y: [0.0, 1.0],
            },
            800.0,
            400.0,
        );
        assert!(
            l.prims
                .iter()
                .any(|p| matches!(p, Prim::Text { s, sup: Some(e), .. } if s == "10" && e == "-3"))
        );
    }

    #[test]
    fn hidden_series_leave_the_legend() {
        let mut m = meta();
        m.series.push(SeriesMeta {
            kind: Kind::Line,
            label: "third".into(),
            ..SeriesMeta::default()
        });
        m.hidden = vec![0];
        let t = texts(&layout_2d(&m, &[None, None, None], &m.home_window(), 800.0, 400.0).prims);
        assert!(!t.iter().any(|s| s == "model") && t.iter().any(|s| s == "third"));
    }

    #[test]
    fn json_matches_the_canvas_prim_shape() {
        let j = to_json(&[
            stroke(vec![1.0, 2.0, f64::NAN, f64::NAN, 3.0, 4.0], "#000000", 1.0),
            text(1.0, 2.0, "a", 11.0, "#111111").anchor("end").bold(),
            Prim::Unclip,
        ]);
        assert_eq!(
            j,
            r##"[{"t":"path","pts":[1.0,2.0,null,null,3.0,4.0],"stroke":"#000000","width":1.0},{"t":"text","x":1.0,"y":2.0,"s":"a","size":11.0,"color":"#111111","anchor":"end","weight":600},{"t":"unclip"}]"##
        );
    }

    #[test]
    fn labels_3d_name_all_three_axes_on_screen() {
        let mut m = meta();
        m.dims = 3;
        let nav = Nav::home(crate::scene::unit_box_radius(), 1.5);
        let p = labels_3d(&m, &nav, 900.0, 600.0);
        let t = texts(&p);
        for want in ["time [s]", "lag", "height"] {
            assert!(t.iter().any(|s| s == want), "missing {want}");
        }
        for q in &p {
            if let Prim::Text { x, y, .. } = q {
                assert!(
                    *x > -50.0 && *x < 950.0 && *y > -50.0 && *y < 650.0,
                    "label off screen: {q:?}"
                );
            }
        }
        assert!(
            p.iter()
                .any(|q| matches!(q, Prim::Text { rot: Some(r), s, .. } if *r == -90.0 && s == "height"))
        );
    }

    #[test]
    fn equal_aspect_letterboxes_the_plot_area() {
        let mut m = meta();
        m.equal = true;
        let win = Window2D {
            x: [-55.0, 55.0],
            y: [-55.0, 55.0],
        };
        let l = layout_2d(&m, &[], &win, 900.0, 600.0);
        assert!((l.rect.w - l.rect.h).abs() < 1e-9, "{:?}", l.rect);
        let wide = Window2D {
            x: [0.0, 42.0],
            y: [0.0, 26.0],
        };
        let l = layout_2d(&m, &[], &wide, 900.0, 900.0);
        assert!((l.rect.w / l.rect.h - 42.0 / 26.0).abs() < 1e-9);
        m.equal = false;
        let l = layout_2d(&m, &[], &win, 900.0, 600.0);
        assert!(l.rect.w > l.rect.h + 100.0);
    }

    #[test]
    fn text_width_tracks_length() {
        assert!(text_width("1000", 11.0) > text_width("10", 11.0));
        assert!((text_width("0.5", 10.0) - (0.556 * 2.0 + 0.278) * 10.0).abs() < 1e-9);
    }
}

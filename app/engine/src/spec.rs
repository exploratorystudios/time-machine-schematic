//! PlotJSON (the app's plot contract as plain JSON) to a scene, for the headless renderer. The
//! app resolves colors and extents in TypeScript and may pass them along under `render`; a bare
//! spec from the agent gets the same rules applied here.

use serde::Deserialize;
use std::collections::{HashMap, HashSet};

use crate::camera::{Nav, Window2D};
use crate::math::Scale;
use crate::scene::{Extent, Kind, Look, Meta, PerAxis, SeriesData, SeriesMeta, Theme};

pub const PALETTE: [&str; 8] = [
    "#1D9E75", "#D85A30", "#378ADD", "#D4537E", "#BA7517", "#639922", "#7F77DD", "#A945C2",
];
pub const GREY: &str = "#888780";
pub const BAD: &str = "#E24B4A";

#[derive(Deserialize, Clone, Debug, Default)]
#[serde(default)]
pub struct AxisJson {
    pub label: String,
    pub sym: Option<String>,
    pub unit: Option<String>,
    pub scale: Option<String>,
    pub range: Option<[f64; 2]>,
    pub reverse: bool,
}

#[derive(Deserialize, Clone, Debug, Default)]
#[serde(default)]
pub struct AxesJson {
    pub x: AxisJson,
    pub y: AxisJson,
    pub z: Option<AxisJson>,
}

/// A number, or a list where null stands for NaN (how typed arrays travel as JSON).
#[derive(Deserialize, Clone, Debug)]
#[serde(untagged)]
pub enum Nums {
    One(f64),
    Many(Vec<Option<f64>>),
}
impl Default for Nums {
    fn default() -> Self {
        Nums::Many(Vec::new())
    }
}
impl Nums {
    fn f64s(&self) -> Vec<f64> {
        match self {
            Nums::One(v) => vec![*v],
            Nums::Many(v) => v.iter().map(|x| x.unwrap_or(f64::NAN)).collect(),
        }
    }
    fn f32s(&self) -> Vec<f32> {
        self.f64s().into_iter().map(|v| v as f32).collect()
    }
    fn pair(&self) -> [f64; 2] {
        let v = self.f64s();
        [v.first().copied().unwrap_or(0.0), v.get(1).copied().unwrap_or(1.0)]
    }
}

#[derive(Deserialize, Clone, Debug, Default)]
#[serde(default)]
pub struct SeriesJson {
    pub kind: Kind,
    pub sym: Option<String>,
    pub label: String,
    pub x: Nums,
    pub y: Nums,
    pub z: Nums,
    pub v: Nums,
    pub nx: u32,
    pub ny: u32,
    pub colormap: Option<String>,
    pub range: Option<[f64; 2]>,
    /// Per-point colormap values (lines, points) and their fixed range.
    pub c: Nums,
    #[serde(rename = "cRange")]
    pub c_range: Option<[f64; 2]>,
    pub contours: Vec<f64>,
    pub dashed: bool,
    pub size: Option<f64>,
    pub measured: bool,
    pub origins: Nums,
    pub dirs: Nums,
    pub positions: Nums,
    pub normals: Nums,
    pub indices: Vec<u32>,
    pub bad: bool,
    /// A fixed color; wins over the palette.
    pub color: Option<String>,
    pub width: Option<f64>,
    pub opacity: Option<f64>,
    pub fade: Option<[f64; 2]>,
    pub scale: Option<f64>,
    /// Vectors: "uniform" draws every arrow at the mean length.
    pub length: Option<String>,
    /// Vectors: "magnitude" colors each arrow by its length.
    #[serde(rename = "colorBy")]
    pub color_by: Option<String>,
}

#[derive(Deserialize, Clone, Debug, Default)]
#[serde(default)]
pub struct SymbolJson {
    pub id: String,
}
#[derive(Deserialize, Clone, Debug, Default)]
#[serde(default)]
pub struct FormulaJson {
    pub tex: String,
    pub symbols: Vec<String>,
}
#[derive(Deserialize, Clone, Debug, Default)]
#[serde(default)]
pub struct ParamJson {
    pub sym: Option<String>,
}

/// What the app adds when it hands a plot to the headless renderer.
#[derive(Deserialize, Clone, Debug, Default)]
#[serde(default, rename_all = "camelCase")]
pub struct RenderJson {
    pub series_color: Option<Vec<String>>,
    pub axis_color: Option<PerAxis>,
    pub theme: Option<Theme>,
    pub hidden: Vec<usize>,
    pub scales: Option<PerAxis>,
    pub nav: Option<Vec<f64>>,
    pub window: Option<WindowJson>,
    pub title: Option<bool>,
    pub legend: Option<bool>,
    pub wireframe: bool,
    pub contours: u32,
    /// The user's look; overrides the plot's own `look`.
    pub look: Option<Look>,
    /// The 3D box; shown unless false.
    #[serde(rename = "box")]
    pub show_box: Option<bool>,
    /// Interpolate every heatmap between samples.
    pub smooth: bool,
}
#[derive(Deserialize, Clone, Debug)]
pub struct WindowJson {
    pub x: [f64; 2],
    pub y: [f64; 2],
}

#[derive(Deserialize, Clone, Debug, Default)]
#[serde(default)]
pub struct PlotJson {
    pub id: String,
    pub title: String,
    pub dims: u8,
    pub axes: AxesJson,
    pub series: Vec<SeriesJson>,
    pub params: Vec<ParamJson>,
    pub symbols: Vec<SymbolJson>,
    pub formulas: Vec<FormulaJson>,
    /// The plot's default look (any field may be left out).
    pub look: Option<Look>,
    /// "equal": one data unit on x as long as one on y (2D).
    pub aspect: Option<String>,
    pub render: RenderJson,
}

pub struct Scene {
    pub meta: Meta,
    pub data: Vec<SeriesData>,
    pub grids: Vec<Option<Vec<f32>>>,
    pub nav: Option<Nav>,
    pub window: Option<Window2D>,
    pub wireframe: bool,
    pub contours: u32,
    pub look: Look,
    pub show_box: bool,
    pub smooth: bool,
}

/// Ids of the `\sym{id}{tex}` occurrences in a formula, nested ones included.
pub fn sym_ids(tex: &str) -> Vec<String> {
    let b = tex.as_bytes();
    let mut out = Vec::new();
    let mut i = 0;
    while let Some(k) = tex[i..].find("\\sym") {
        let mut j = i + k + 4;
        i = j;
        if b.get(j).is_some_and(|c| c.is_ascii_alphabetic()) {
            continue;
        }
        while b.get(j) == Some(&b' ') {
            j += 1;
        }
        if b.get(j) != Some(&b'{') {
            continue;
        }
        if let Some(end) = tex[j..].find('}') {
            let id = tex[j + 1..j + end].trim();
            if !id.is_empty() && !out.iter().any(|o| o == id) {
                out.push(id.to_string());
            }
        }
    }
    out
}

/// Greedy map coloring in importance order: symbols that meet (one formula, one plot, adjacent
/// key rows) never share a color; among free colors the least used wins.
pub fn assign_colors(order: &[String], groups: &[Vec<String>]) -> HashMap<String, &'static str> {
    let mut ids: Vec<&String> = Vec::new();
    for s in order.iter().chain(groups.iter().flatten()) {
        if !ids.contains(&s) {
            ids.push(s);
        }
    }
    let at = |s: &String| ids.iter().position(|i| *i == s).unwrap();
    let mut meets: Vec<HashSet<usize>> = vec![HashSet::new(); ids.len()];
    let mut link = |a: usize, b: usize| {
        if a != b {
            meets[a].insert(b);
            meets[b].insert(a);
        }
    };
    for g in groups {
        for a in g {
            for b in g {
                link(at(a), at(b));
            }
        }
    }
    for w in order.windows(2) {
        link(at(&w[0]), at(&w[1]));
    }
    let mut out: Vec<Option<usize>> = vec![None; ids.len()];
    let mut tally = [0usize; PALETTE.len()];
    for s in 0..ids.len() {
        let used: Vec<usize> = meets[s].iter().filter_map(|n| out[*n]).collect();
        let free: Vec<usize> = (0..PALETTE.len()).filter(|q| !used.contains(q)).collect();
        let pick = if let Some(&first) = free.first() {
            free.iter().fold(first, |a, &q| if tally[q] < tally[a] { q } else { a })
        } else {
            let cnt: Vec<usize> = (0..PALETTE.len())
                .map(|q| used.iter().filter(|u| **u == q).count())
                .collect();
            let min = *cnt.iter().min().unwrap();
            cnt.iter().position(|c| *c == min).unwrap()
        };
        out[s] = Some(pick);
        tally[pick] += 1;
    }
    ids.iter()
        .zip(out)
        .map(|(k, v)| ((*k).clone(), PALETTE[v.unwrap_or(0)]))
        .collect()
}

fn symbol_colors(p: &PlotJson) -> HashMap<String, &'static str> {
    let mut order: Vec<String> = p.symbols.iter().map(|s| s.id.clone()).collect();
    let mut groups: Vec<Vec<String>> = Vec::new();
    for f in &p.formulas {
        let mut g: Vec<String> = Vec::new();
        for id in f.symbols.iter().cloned().chain(sym_ids(&f.tex)) {
            if !g.contains(&id) {
                g.push(id);
            }
        }
        for id in &g {
            if !order.contains(id) {
                order.push(id.clone());
            }
        }
        groups.push(g);
    }
    let mut plot: Vec<String> = Vec::new();
    let axes = [Some(&p.axes.x), Some(&p.axes.y), p.axes.z.as_ref()];
    let syms = axes
        .iter()
        .filter_map(|a| a.and_then(|a| a.sym.clone()))
        .chain(p.series.iter().filter_map(|s| s.sym.clone()))
        .chain(p.params.iter().filter_map(|q| q.sym.clone()));
    for id in syms {
        if !plot.contains(&id) {
            plot.push(id);
        }
    }
    groups.push(plot);
    assign_colors(&order, &groups)
}

/// Each series' color: its own `color`, else its symbol's; otherwise a palette color no symbol here uses; grids and
/// hlines are gray (a `bad` hline is BAD).
fn series_colors(p: &PlotJson, colors: &HashMap<String, &'static str>) -> Vec<String> {
    let of = |s: &SeriesJson| s.sym.as_ref().and_then(|id| colors.get(id).copied());
    let taken: Vec<&str> = p
        .series
        .iter()
        .filter(|s| s.kind != Kind::Hline)
        .filter_map(of)
        .collect();
    let mut spare = PALETTE.iter().filter(|c| !taken.contains(c));
    p.series
        .iter()
        .map(|s| {
            if s.kind == Kind::Hline {
                return if s.bad { BAD } else { GREY }.to_string();
            }
            if let Some(c) = &s.color {
                return c.clone();
            }
            if let Some(c) = of(s) {
                return c.to_string();
            }
            if s.kind.is_grid() {
                return GREY.to_string();
            }
            spare.next().copied().unwrap_or(GREY).to_string()
        })
        .collect()
}

fn axis_title(a: &AxisJson) -> String {
    match &a.unit {
        Some(u) if !u.is_empty() => format!("{} [{}]", a.label, u),
        _ => a.label.clone(),
    }
}

fn grid_range(v: &[f32]) -> Option<(f64, f64)> {
    let mut lo = f64::INFINITY;
    let mut hi = f64::NEG_INFINITY;
    for &w in v {
        if w.is_finite() {
            lo = lo.min(w as f64);
            hi = hi.max(w as f64);
        }
    }
    (lo <= hi).then_some((lo, hi))
}

impl PlotJson {
    pub fn parse(text: &str) -> Result<PlotJson, String> {
        serde_json::from_str(text).map_err(|e| format!("plot JSON: {e}"))
    }

    pub fn into_scene(self) -> Scene {
        let dims = if self.dims == 3 { 3 } else { 2 };
        let r = &self.render;
        let axes = [Some(&self.axes.x), Some(&self.axes.y), self.axes.z.as_ref()];
        let scale_name = |i: usize| -> Option<String> {
            r.scales
                .as_ref()
                .and_then(|s| s.get(i).map(str::to_string))
                .or_else(|| axes[i].and_then(|a| a.scale.clone()))
        };
        let scales = PerAxis {
            x: scale_name(0),
            y: scale_name(1),
            z: scale_name(2),
        };
        let colors = symbol_colors(&self);
        let series_color = match &r.series_color {
            Some(c) if c.len() == self.series.len() => c.clone(),
            _ => series_colors(&self, &colors),
        };
        let axis_color = r.axis_color.clone().unwrap_or_else(|| {
            let c = |i: usize| {
                axes[i]
                    .and_then(|a| a.sym.as_ref())
                    .map(|s| colors.get(s).copied().unwrap_or(GREY).to_string())
            };
            PerAxis {
                x: c(0),
                y: c(1),
                z: c(2),
            }
        });
        let t = |i: usize| axes[i].map(axis_title);

        let mut meta_series = Vec::new();
        let mut data = Vec::new();
        let mut grids = Vec::new();
        // Extent accumulators in working space.
        let sc = [
            Scale::parse(scales.get(0)),
            Scale::parse(scales.get(1)),
            Scale::parse(scales.get(2)),
        ];
        let mut acc = [[f64::INFINITY, f64::NEG_INFINITY]; 3];
        let mut add = |k: usize, v: f64, on: bool| {
            let w = sc[k].fwd(v);
            if on && w.is_finite() {
                acc[k] = [acc[k][0].min(w), acc[k][1].max(w)];
            }
        };
        for (i, s) in self.series.iter().enumerate() {
            let on = !r.hidden.contains(&i);
            let mut m = SeriesMeta {
                kind: s.kind,
                label: s.label.clone(),
                color: series_color[i].clone(),
                dashed: s.dashed,
                size: s.size,
                measured: s.measured,
                colormap: s.colormap.clone(),
                range: s.range,
                c_range: s.c_range,
                contours: s.contours.clone(),
                bad: s.bad,
                width: s.width,
                opacity: s.opacity,
                fade: s.fade,
                scale: s.scale,
                uniform_length: s.length.as_deref() == Some("uniform"),
                by_magnitude: s.color_by.as_deref() == Some("magnitude"),
                ..SeriesMeta::default()
            };
            let mut d = SeriesData::default();
            let mut grid = None;
            match s.kind {
                Kind::Line | Kind::Points => {
                    (d.x, d.y, d.z) = (s.x.f64s(), s.y.f64s(), s.z.f64s());
                    d.c = s.c.f32s();
                    for k in 0..d.x.len().min(d.y.len()) {
                        add(0, d.x[k], on);
                        add(1, d.y[k], on);
                        add(2, d.z.get(k).copied().unwrap_or(f64::NAN), on);
                    }
                }
                Kind::Surface | Kind::Heatmap => {
                    (m.nx, m.ny, m.x, m.y) = (s.nx, s.ny, s.x.pair(), s.y.pair());
                    let v = if s.kind == Kind::Surface {
                        s.z.f32s()
                    } else {
                        s.v.f32s()
                    };
                    for c in 0..2 {
                        add(0, m.x[c], on);
                        add(1, m.y[c], on);
                    }
                    if let (Kind::Surface, Some((lo, hi))) = (s.kind, grid_range(&v)) {
                        add(2, lo, on);
                        add(2, hi, on);
                    }
                    grid = Some(v);
                }
                Kind::Vectors => {
                    (d.f0, d.f1) = (s.origins.f32s(), s.dirs.f32s());
                    let st = dims as usize;
                    let mut k = 0;
                    while k + st <= d.f0.len().min(d.f1.len()) {
                        for c in 0..st {
                            add(c, d.f0[k + c] as f64, on);
                            add(c, d.f0[k + c] as f64 + d.f1[k + c] as f64, on);
                        }
                        k += st;
                    }
                }
                Kind::Mesh => {
                    (d.f0, d.f1, d.idx) = (s.positions.f32s(), s.normals.f32s(), s.indices.clone());
                    for p in d.f0.as_chunks::<3>().0.iter() {
                        for c in 0..3 {
                            add(c, p[c] as f64, on);
                        }
                    }
                }
                Kind::Hline => {
                    m.level = s.y.f64s().first().copied().unwrap_or(f64::NAN);
                    add(if dims == 3 { 2 } else { 1 }, m.level, on);
                }
            }
            meta_series.push(m);
            data.push(d);
            grids.push(grid);
        }
        let ext = |k: usize| -> [f64; 2] {
            let range = axes[k].and_then(|a| a.range);
            let [mut lo, mut hi] = match range {
                Some(r) => [sc[k].fwd(r[0]), sc[k].fwd(r[1])],
                None => acc[k],
            };
            if !(lo.is_finite() && hi.is_finite()) {
                (lo, hi) = (0.0, 1.0);
            }
            if hi - lo < 1e-12 {
                let pad = if lo.abs() * 0.1 == 0.0 { 1.0 } else { lo.abs() * 0.1 };
                lo -= pad;
                hi += pad;
            }
            [lo, hi]
        };
        let meta = Meta {
            dims,
            extent: Extent {
                x: ext(0),
                y: ext(1),
                z: ext(2),
            },
            scales,
            theme: r.theme.clone().unwrap_or_default(),
            title: self.title.clone(),
            show_title: r.title.unwrap_or(true),
            legend: r.legend.unwrap_or(true),
            background: true,
            titles: PerAxis {
                x: t(0),
                y: t(1),
                z: t(2),
            },
            axis_color,
            x_range: self.axes.x.range.is_some(),
            equal: self.aspect.as_deref() == Some("equal"),
            y_range: self.axes.y.range.is_some(),
            hidden: r.hidden.clone(),
            hovered: None,
            series: meta_series,
            reverse: crate::scene::Flags3 {
                x: self.axes.x.reverse,
                y: self.axes.y.reverse,
                z: self.axes.z.as_ref().is_some_and(|a| a.reverse),
            },
        };
        Scene {
            meta,
            data,
            grids,
            nav: r.nav.as_deref().and_then(Nav::from_array),
            window: r.window.as_ref().map(|w| Window2D { x: w.x, y: w.y }),
            wireframe: r.wireframe,
            contours: r.contours,
            look: r.look.or(self.look).unwrap_or_default(),
            show_box: r.show_box.unwrap_or(true),
            smooth: r.smooth,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SPEC: &str = r##"{
      "id": "t", "title": "Test", "dims": 2,
      "axes": { "x": { "label": "r", "sym": "r", "unit": "m" }, "y": { "label": "lag", "scale": "log" } },
      "series": [
        { "kind": "line", "sym": "lag", "label": "lag", "x": [1, 2, 3], "y": [10, null, 1000] },
        { "kind": "points", "label": "free", "x": [1, 3], "y": [1, 100] },
        { "kind": "hline", "label": "limit", "y": 100000, "bad": true }
      ],
      "symbols": [{ "id": "r" }, { "id": "lag" }]
    }"##;

    #[test]
    fn the_user_look_beats_the_plot_look_and_gaps_take_defaults() {
        let plot = r#"{"dims": 3, "series": [], "look": {"material": {"metal": 1}}}"#;
        let s = PlotJson::parse(plot).unwrap().into_scene();
        assert_eq!(s.look.material.metal, 1.0);
        assert_eq!(s.look.material.shine, 0.35);
        assert_eq!(s.look.light.elevation, 50.0);
        let user = r#"{"dims": 3, "series": [], "look": {"material": {"metal": 1}},
                       "render": {"look": {"material": {"glass": 0.75}}}}"#;
        let s = PlotJson::parse(user).unwrap().into_scene();
        assert_eq!((s.look.material.metal, s.look.material.glass), (0.0, 0.75));
    }

    #[test]
    fn field_styles_reach_the_meta() {
        let plot = r##"{"dims": 2, "series": [
            {"kind": "line", "label": "trail", "x": [0, 1], "y": [0, 1], "color": "#ffcc33",
             "width": 3, "opacity": 0.5, "fade": [0.08, 0.63]},
            {"kind": "vectors", "label": "B", "origins": [0, 0], "dirs": [1, 0], "scale": 2,
             "length": "uniform", "colorBy": "magnitude"}]}"##;
        let s = PlotJson::parse(plot).unwrap().into_scene();
        let (l, v) = (&s.meta.series[0], &s.meta.series[1]);
        assert_eq!(l.color, "#ffcc33");
        assert_eq!((l.width, l.opacity, l.fade), (Some(3.0), Some(0.5), Some([0.08, 0.63])));
        assert_eq!(v.scale, Some(2.0));
        assert!(v.uniform_length && v.by_magnitude);
    }

    #[test]
    fn parses_typed_arrays_with_nan_gaps() {
        let s = PlotJson::parse(SPEC).unwrap().into_scene();
        assert_eq!(s.data[0].x, [1.0, 2.0, 3.0]);
        assert!(s.data[0].y[1].is_nan());
        assert_eq!(s.meta.series[2].level, 100000.0);
        assert_eq!(s.meta.titles.x.as_deref(), Some("r [m]"));
    }

    #[test]
    fn extent_is_in_working_space_and_covers_hlines() {
        let s = PlotJson::parse(SPEC).unwrap().into_scene();
        assert_eq!(s.meta.extent.x, [1.0, 3.0]);
        // y is log: 10^0 .. 10^5 (the hline).
        assert_eq!(s.meta.extent.y, [0.0, 5.0]);
    }

    #[test]
    fn axis_range_wins_and_flat_data_is_padded() {
        let j = r#"{"dims":2,"axes":{"x":{"label":"x","range":[0,10]},"y":{"label":"y"}},
          "series":[{"kind":"line","label":"a","x":[2,3],"y":[5,5]}]}"#;
        let s = PlotJson::parse(j).unwrap().into_scene();
        assert_eq!(s.meta.extent.x, [0.0, 10.0]);
        assert_eq!(s.meta.extent.y, [4.5, 5.5]);
        assert!(s.meta.x_range && !s.meta.y_range);
    }

    #[test]
    fn colors_follow_the_symbol_key() {
        let s = PlotJson::parse(SPEC).unwrap().into_scene();
        // Key order r, lag: teal then coral. The unsymboled series takes the next spare color.
        assert_eq!(s.meta.axis_color.x.as_deref(), Some("#1D9E75"));
        assert_eq!(s.meta.series[0].color, "#D85A30");
        // Like the app: only series symbols take palette colors away from unsymboled series.
        assert_eq!(s.meta.series[1].color, "#1D9E75");
        assert_eq!(s.meta.series[2].color, BAD);
    }

    #[test]
    fn app_resolved_colors_override() {
        let j = SPEC.replacen(
            "\"id\": \"t\",",
            "\"id\": \"t\", \"render\": {\"seriesColor\": [\"#111111\", \"#222222\", \"#333333\"], \"hidden\": [2]},",
            1,
        );
        let s = PlotJson::parse(&j).unwrap().into_scene();
        assert_eq!(s.meta.series[1].color, "#222222");
        // The hidden hline no longer stretches the extent.
        assert_eq!(s.meta.extent.y, [0.0, 3.0]);
    }

    #[test]
    fn symbols_that_meet_never_share_a_color() {
        let order: Vec<String> = ["a", "b", "c", "d"].map(String::from).to_vec();
        let groups = vec![
            vec!["a".to_string(), "c".to_string()],
            vec!["b".to_string(), "d".to_string()],
        ];
        let c = assign_colors(&order, &groups);
        assert_ne!(c["a"], c["b"]);
        assert_ne!(c["a"], c["c"]);
        assert_ne!(c["b"], c["d"]);
        assert_eq!(c["a"], PALETTE[0]);
        assert_eq!(c["b"], PALETTE[1]);
    }

    #[test]
    fn finds_sym_ids_in_formulas() {
        assert_eq!(
            sym_ids(r"\sym{T}{T} = \frac{\sym{r}{r}}{\sym{c}{c}} \symbol \sym {T}{T'}"),
            ["T", "r", "c"]
        );
    }

    #[test]
    fn grids_carry_their_shape_and_values() {
        let j = r#"{"dims":3,"axes":{"x":{"label":"x"},"y":{"label":"y"},"z":{"label":"z"}},
          "series":[{"kind":"surface","label":"s","nx":2,"ny":2,"x":[0,1],"y":[0,2],"z":[1,2,null,4]}]}"#;
        let s = PlotJson::parse(j).unwrap().into_scene();
        assert_eq!((s.meta.series[0].nx, s.meta.series[0].y), (2, [0.0, 2.0]));
        let g = s.grids[0].as_ref().unwrap();
        assert!(g[2].is_nan() && g[3] == 4.0);
        assert_eq!(s.meta.extent.z, [1.0, 4.0]);
        assert_eq!(s.meta.series[0].color, GREY);
    }
}

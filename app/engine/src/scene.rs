//! The scene the renderer draws: resolved plot metadata plus series data, and the CPU side of
//! turning series into GPU vertex and instance buffers. No GPU types here, so it is all testable.

use bytemuck::{Pod, Zeroable};
use serde::Deserialize;
use std::collections::HashMap;

use crate::camera::Window2D;
use crate::math::{Scale, hex};

/// Half sizes of the 3D plot box in world units (X and Y square, Z a little flatter).
pub const HALF: [f64; 3] = [1.0, 1.0, 0.72];
pub fn unit_box_radius() -> f64 {
    (HALF[0] * HALF[0] + HALF[1] * HALF[1] + HALF[2] * HALF[2]).sqrt()
}
/// Surfaces above this many points draw a strided grid while the view is moving.
pub const LOD_POINTS: u64 = 160_000;
/// Marks a non-finite grid value on the GPU, where NaN tests are not dependable.
pub const BAD_SENTINEL: f32 = -3.0e38;

/// Lighting and material for lit 3D marks (surfaces, meshes, sphere points, arrow heads).
/// View state only; mirrors `Look` and `DEFAULT_LOOK` in contract.ts.
#[derive(Clone, Copy, Debug, PartialEq, Deserialize)]
#[serde(default)]
pub struct Light {
    pub intensity: f64,
    pub softness: f64,
    pub ambient: f64,
    pub azimuth: f64,
    pub elevation: f64,
}
impl Default for Light {
    fn default() -> Self {
        Light {
            intensity: 1.0,
            softness: 0.7,
            ambient: 0.45,
            azimuth: 35.0,
            elevation: 50.0,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Deserialize)]
#[serde(default)]
pub struct Material {
    pub shine: f64,
    pub metal: f64,
    pub glow: f64,
    pub glass: f64,
}
impl Default for Material {
    fn default() -> Self {
        Material {
            shine: 0.35,
            metal: 0.0,
            glow: 0.0,
            glass: 0.0,
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Deserialize)]
#[serde(default)]
pub struct Look {
    pub light: Light,
    pub material: Material,
}

impl Look {
    /// True when lit marks draw as glass: after the opaque scene, without depth writes.
    pub fn is_glass(&self) -> bool {
        self.material.glass > 0.001
    }
}

#[derive(Deserialize, Clone, Debug, PartialEq)]
#[serde(default)]
pub struct Theme {
    pub bg: String,
    pub ink: String,
    pub muted: String,
    pub grid: String,
    pub frame: String,
}
impl Default for Theme {
    fn default() -> Self {
        Theme {
            bg: "#ffffff".into(),
            ink: "#1f1f1e".into(),
            muted: "#5f5e5a".into(),
            grid: "#e6e5e0".into(),
            frame: "#b4b2a9".into(),
        }
    }
}

#[derive(Deserialize, Clone, Copy, Debug, PartialEq)]
#[serde(default)]
pub struct Extent {
    pub x: [f64; 2],
    pub y: [f64; 2],
    pub z: [f64; 2],
}
impl Default for Extent {
    fn default() -> Self {
        Extent {
            x: [0.0, 1.0],
            y: [0.0, 1.0],
            z: [0.0, 1.0],
        }
    }
}
impl Extent {
    pub fn get(&self, i: usize) -> [f64; 2] {
        [self.x, self.y, self.z][i]
    }
}

#[derive(Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(default)]
pub struct PerAxis {
    pub x: Option<String>,
    pub y: Option<String>,
    pub z: Option<String>,
}
impl PerAxis {
    pub fn get(&self, i: usize) -> Option<&str> {
        [&self.x, &self.y, &self.z][i].as_deref()
    }
}

#[derive(Deserialize, Clone, Copy, Debug, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    #[default]
    Line,
    Points,
    Surface,
    Heatmap,
    Vectors,
    Mesh,
    Hline,
}
impl Kind {
    pub fn is_grid(self) -> bool {
        matches!(self, Kind::Surface | Kind::Heatmap)
    }
}

#[derive(Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct SeriesMeta {
    pub kind: Kind,
    pub label: String,
    /// "#rrggbb", already resolved from the symbol colors.
    pub color: String,
    pub dashed: bool,
    pub size: Option<f64>,
    pub measured: bool,
    pub nx: u32,
    pub ny: u32,
    /// Grid x and y ranges (data units).
    pub x: [f64; 2],
    pub y: [f64; 2],
    pub colormap: Option<String>,
    /// Fixed colormap range (data units); without it each grid spans its own min..max.
    pub range: Option<[f64; 2]>,
    /// Fixed range of the per-point values `c`.
    pub c_range: Option<[f64; 2]>,
    /// Contour levels on a grid, in its value units.
    pub contours: Vec<f64>,
    /// hline level (y in 2D, z in 3D).
    pub level: f64,
    pub bad: bool,
    /// Line or arrow width in px, instead of the default.
    pub width: Option<f64>,
    /// Multiplies the series' alpha, 0..1.
    pub opacity: Option<f64>,
    /// Alpha at the start and at the end of a line, blended along it (trails).
    pub fade: Option<[f64; 2]>,
    /// Arrow length multiplier.
    pub scale: Option<f64>,
    /// Every arrow drawn at the mean length; the color carries the magnitude.
    pub uniform_length: bool,
    /// Arrows colored by their magnitude through `colormap`.
    pub by_magnitude: bool,
}

#[derive(Deserialize, Clone, Debug, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct Meta {
    pub dims: u8,
    pub extent: Extent,
    pub scales: PerAxis,
    pub theme: Theme,
    pub title: String,
    pub show_title: bool,
    pub legend: bool,
    pub background: bool,
    pub titles: PerAxis,
    pub axis_color: PerAxis,
    /// The spec pins this axis with a `range`, so the 2D home window does not pad it.
    pub x_range: bool,
    pub y_range: bool,
    /// 2D: one data unit on x is as long as one on y; the plot area letterboxes to keep it.
    pub equal: bool,
    pub hidden: Vec<usize>,
    pub hovered: Option<usize>,
    pub series: Vec<SeriesMeta>,
    /// Axes drawn high to low.
    pub reverse: Flags3,
}

#[derive(Deserialize, Clone, Copy, Debug, Default, PartialEq)]
#[serde(default)]
pub struct Flags3 {
    pub x: bool,
    pub y: bool,
    pub z: bool,
}
impl Flags3 {
    pub fn get(&self, i: usize) -> bool {
        [self.x, self.y, self.z][i]
    }
}
impl Default for Meta {
    fn default() -> Self {
        Meta {
            dims: 2,
            extent: Extent::default(),
            scales: PerAxis::default(),
            theme: Theme::default(),
            title: String::new(),
            show_title: false,
            legend: true,
            background: false,
            titles: PerAxis::default(),
            axis_color: PerAxis::default(),
            x_range: false,
            y_range: false,
            equal: false,
            hidden: Vec::new(),
            hovered: None,
            series: Vec::new(),
            reverse: Flags3::default(),
        }
    }
}
impl Meta {
    pub fn scale(&self, i: usize) -> Scale {
        Scale::parse(self.scales.get(i))
    }
    pub fn is_hidden(&self, i: usize) -> bool {
        self.hidden.contains(&i)
    }
    pub fn space(&self) -> Space {
        let ax = |i: usize| {
            let e = self.extent.get(i);
            Axis {
                e0: e[0],
                e1: e[1],
                scale: self.scale(i),
                // 3D: a negative half-size runs the axis high to low wherever it maps to world.
                // 2D flips in the projection instead, where the window is.
                half: if self.dims == 3 {
                    HALF[i] * if self.reverse.get(i) { -1.0 } else { 1.0 }
                } else {
                    1.0
                },
            }
        };
        Space {
            ax: [ax(0), ax(1), ax(2)],
            dims: self.dims,
        }
    }
    /// The default 2D window: the data extent, padded unless a grid fills it exactly.
    pub fn home_window(&self) -> Window2D {
        let pad = |r: [f64; 2], k: f64| [r[0] - (r[1] - r[0]) * k, r[1] + (r[1] - r[0]) * k];
        let only_grids =
            !self.series.is_empty() && self.series.iter().all(|s| s.kind.is_grid() || s.kind == Kind::Hline);
        Window2D {
            x: if self.x_range || only_grids {
                self.extent.x
            } else {
                pad(self.extent.x, 0.03)
            },
            y: if self.y_range || only_grids {
                self.extent.y
            } else {
                pad(self.extent.y, 0.06)
            },
        }
    }
}

/// Non-grid series data. Grids go straight to a texture and are not kept on the CPU.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct SeriesData {
    pub x: Vec<f64>,
    pub y: Vec<f64>,
    pub z: Vec<f64>,
    /// vectors: origins; mesh: positions.
    pub f0: Vec<f32>,
    /// vectors: dirs; mesh: normals (their presence asks for smooth shading).
    pub f1: Vec<f32>,
    /// Per-point colormap values (lines and points).
    pub c: Vec<f32>,
    pub idx: Vec<u32>,
}

#[derive(Clone, Copy, Debug)]
pub struct Axis {
    pub e0: f64,
    pub e1: f64,
    pub scale: Scale,
    pub half: f64,
}
impl Axis {
    /// Working-space value to world.
    pub fn world_w(&self, w: f64) -> f64 {
        let span = self.e1 - self.e0;
        -self.half + (w - self.e0) / (if span == 0.0 { 1.0 } else { span }) * 2.0 * self.half
    }
    /// Data value to world (NaN where a log axis has no value).
    pub fn world(&self, v: f64) -> f64 {
        self.world_w(self.scale.fwd(v))
    }
}

/// Data space to world space: the unit box in 3D, [-1, 1]² at z = 0 in 2D.
#[derive(Clone, Copy, Debug)]
pub struct Space {
    pub ax: [Axis; 3],
    pub dims: u8,
}
impl Space {
    pub fn pt(&self, x: f64, y: f64, z: f64) -> [f64; 3] {
        let wz = if self.dims == 3 {
            let w = self.ax[2].world(z);
            // A point with no height sits on the floor.
            if z.is_finite() { w } else { -HALF[2] }
        } else {
            0.0
        };
        [self.ax[0].world(x), self.ax[1].world(y), wz]
    }
    /// The 2D window in world coordinates: (x0, x1, y0, y1).
    pub fn window_world(&self, w: &Window2D) -> [f64; 4] {
        [
            self.ax[0].world_w(w.x[0]),
            self.ax[0].world_w(w.x[1]),
            self.ax[1].world_w(w.y[0]),
            self.ax[1].world_w(w.y[1]),
        ]
    }
}

#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq, Pod, Zeroable)]
pub struct LineInst {
    pub p0: [f32; 3],
    pub d0: f32,
    pub p1: [f32; 3],
    pub d1: f32,
    pub idx: u32,
    /// Where each end sits along its unbroken run, 0..1 by point count (drives `fade`).
    pub run: [f32; 2],
}

#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq, Pod, Zeroable)]
pub struct PointInst {
    pub p: [f32; 3],
    pub idx: u32,
}

#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq, Pod, Zeroable)]
pub struct MeshVert {
    pub p: [f32; 3],
    pub n: [f32; 3],
}

#[derive(Clone, Debug, PartialEq)]
pub enum Geo {
    Lines(Vec<LineInst>),
    Points(Vec<PointInst>),
    Tris(Vec<MeshVert>),
}
impl Geo {
    pub fn len(&self) -> usize {
        match self {
            Geo::Lines(v) => v.len(),
            Geo::Points(v) => v.len(),
            Geo::Tris(v) => v.len(),
        }
    }
    pub fn is_empty(&self) -> bool {
        self.len() == 0
    }
    pub fn bytes(&self) -> &[u8] {
        match self {
            Geo::Lines(v) => bytemuck::cast_slice(v),
            Geo::Points(v) => bytemuck::cast_slice(v),
            Geo::Tris(v) => bytemuck::cast_slice(v),
        }
    }
}

/// What a batch of geometry is, which decides its width, dash, lighting and draw order.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Role {
    Line {
        dashed: bool,
    },
    Shaft,
    MeshEdge,
    Border,
    Points {
        size: f32,
        measured: bool,
    },
    /// Lit, opaque triangles: meshes and 3D arrow heads.
    Solid,
    /// Unlit triangles at the series color: 2D arrow heads.
    Flat,
    /// Unlit, see-through triangles: hline planes and 2D mesh fills.
    Wash {
        alpha: f32,
    },
    GridMajor,
    GridMinor,
    BoxEdge,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Batch {
    pub geo: Geo,
    pub role: Role,
}

fn f3(p: [f64; 3]) -> [f32; 3] {
    [p[0] as f32, p[1] as f32, p[2] as f32]
}
fn finite3(p: &[f64; 3]) -> bool {
    p[0].is_finite() && p[1].is_finite() && p[2].is_finite()
}

/// Pixels per world unit along x and y in a 2D view, for things sized in pixels.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct PxScale {
    pub x: f64,
    pub y: f64,
}

fn seg_len(a: &[f64; 3], b: &[f64; 3], px: Option<PxScale>) -> f64 {
    match px {
        Some(s) => (((b[0] - a[0]) * s.x).powi(2) + ((b[1] - a[1]) * s.y).powi(2)).sqrt(),
        None => ((b[0] - a[0]).powi(2) + (b[1] - a[1]).powi(2) + (b[2] - a[2]).powi(2)).sqrt(),
    }
}

/// A polyline as one instance per segment, broken at non-finite points. `d` runs along the line
/// (world units in 3D, pixels in 2D) and drives the dash pattern.
pub fn pack_line(sp: &Space, x: &[f64], y: &[f64], z: &[f64], px: Option<PxScale>) -> Vec<LineInst> {
    let n = x.len().min(y.len());
    let mut out: Vec<LineInst> = Vec::with_capacity(n.saturating_sub(1));
    let mut prev: Option<([f64; 3], f64)> = None;
    let mut start = 0;
    // A trail fades from its own first point to its own last: number each run's segments.
    let close = |out: &mut Vec<LineInst>, start: usize| {
        let m = (out.len() - start) as f32;
        for (j, l) in out[start..].iter_mut().enumerate() {
            l.run = [j as f32 / m, (j + 1) as f32 / m];
        }
    };
    for k in 0..n {
        let p = sp.pt(x[k], y[k], z.get(k).copied().unwrap_or(f64::NAN));
        if !finite3(&p) {
            if prev.take().is_some() {
                close(&mut out, start);
            }
            start = out.len();
            continue;
        }
        let d = match prev {
            Some((q, dq)) => {
                let d = dq + seg_len(&q, &p, px);
                out.push(LineInst {
                    p0: f3(q),
                    d0: dq as f32,
                    p1: f3(p),
                    d1: d as f32,
                    idx: (k - 1) as u32,
                    run: [0.0, 1.0],
                });
                d
            }
            None => 0.0,
        };
        prev = Some((p, d));
    }
    close(&mut out, start);
    out
}

fn seg(a: [f64; 3], b: [f64; 3], idx: u32, px: Option<PxScale>) -> LineInst {
    LineInst {
        p0: f3(a),
        d0: 0.0,
        p1: f3(b),
        d1: seg_len(&a, &b, px) as f32,
        idx,
        run: [0.0, 1.0],
    }
}

pub fn pack_points(sp: &Space, x: &[f64], y: &[f64], z: &[f64]) -> Vec<PointInst> {
    let n = x.len().min(y.len());
    let mut out = Vec::with_capacity(n);
    for k in 0..n {
        let p = sp.pt(x[k], y[k], z.get(k).copied().unwrap_or(f64::NAN));
        if finite3(&p) {
            out.push(PointInst {
                p: f3(p),
                idx: k as u32,
            });
        }
    }
    out
}

fn sub(a: [f64; 3], b: [f64; 3]) -> [f64; 3] {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
fn cross(a: [f64; 3], b: [f64; 3]) -> [f64; 3] {
    [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ]
}
fn dot(a: [f64; 3], b: [f64; 3]) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
fn norm(a: [f64; 3]) -> [f64; 3] {
    let l = dot(a, a).sqrt();
    if l > 1e-30 {
        [a[0] / l, a[1] / l, a[2] / l]
    } else {
        [0.0, 0.0, 1.0]
    }
}

const CONE_SEGS: usize = 14;

/// A lit cone with its tip at `tip`, pointing along unit `dir`.
fn cone(out: &mut Vec<MeshVert>, tip: [f64; 3], dir: [f64; 3], radius: f64, length: f64) {
    let helper = if dir[2].abs() < 0.9 {
        [0.0, 0.0, 1.0]
    } else {
        [1.0, 0.0, 0.0]
    };
    let u = norm(cross(dir, helper));
    let v = cross(dir, u);
    let base = [
        tip[0] - dir[0] * length,
        tip[1] - dir[1] * length,
        tip[2] - dir[2] * length,
    ];
    let slope = radius / length;
    let ring = |k: usize| {
        let a = k as f64 / CONE_SEGS as f64 * std::f64::consts::TAU;
        let r = [
            u[0] * a.cos() + v[0] * a.sin(),
            u[1] * a.cos() + v[1] * a.sin(),
            u[2] * a.cos() + v[2] * a.sin(),
        ];
        let p = [
            base[0] + r[0] * radius,
            base[1] + r[1] * radius,
            base[2] + r[2] * radius,
        ];
        let n = norm([r[0] + dir[0] * slope, r[1] + dir[1] * slope, r[2] + dir[2] * slope]);
        (p, n)
    };
    let back = [-dir[0], -dir[1], -dir[2]];
    for k in 0..CONE_SEGS {
        let (p0, n0) = ring(k);
        let (p1, n1) = ring(k + 1);
        let nt = norm([n0[0] + n1[0], n0[1] + n1[1], n0[2] + n1[2]]);
        out.push(MeshVert { p: f3(p0), n: f3(n0) });
        out.push(MeshVert { p: f3(p1), n: f3(n1) });
        out.push(MeshVert { p: f3(tip), n: f3(nt) });
        out.push(MeshVert {
            p: f3(base),
            n: f3(back),
        });
        out.push(MeshVert { p: f3(p1), n: f3(back) });
        out.push(MeshVert { p: f3(p0), n: f3(back) });
    }
}

/// Arrows: shafts as line segments plus heads (cones in 3D, pixel-sized triangles in 2D).
/// Origins and dirs use stride `dims`.
pub fn pack_vectors(
    sp: &Space,
    origins: &[f32],
    dirs: &[f32],
    px: Option<PxScale>,
    head_px: f64,
    scale: f64,
    uniform: bool,
) -> (Vec<LineInst>, Vec<MeshVert>) {
    let d = sp.dims as usize;
    let mut shafts = Vec::new();
    let mut heads = Vec::new();
    let n = origins.len().min(dirs.len());
    let count = n / d.max(1);
    let mag = |i: usize| (0..d).map(|j| (dirs[i * d + j] as f64).powi(2)).sum::<f64>().sqrt();
    // Uniform arrows share the mean magnitude, so the field keeps its overall size.
    let mean = if uniform {
        let (sum, k) = (0..count)
            .map(mag)
            .filter(|m| m.is_finite() && *m > 0.0)
            .fold((0.0, 0usize), |(s, k), m| (s + m, k + 1));
        if k > 0 { sum / k as f64 } else { 0.0 }
    } else {
        0.0
    };
    let per_head = if px.is_none() { CONE_SEGS * 6 } else { 3 };
    for i in 0..count {
        let k = i * d;
        let o = |j: usize| origins[k + j] as f64;
        let m = mag(i);
        let f = scale * if uniform && m > 0.0 { mean / m } else { 1.0 };
        let v = |j: usize| dirs[k + j] as f64 * f;
        let (oz, dz) = if d == 3 { (o(2), v(2)) } else { (f64::NAN, 0.0) };
        let a = sp.pt(o(0), o(1), oz);
        let b = sp.pt(o(0) + v(0), o(1) + v(1), oz + dz);
        let before = heads.len();
        let ok = finite3(&a) && finite3(&b);
        if ok {
            shafts.push(seg(a, b, i as u32, px));
        }
        match (ok, px) {
            (false, _) => {}
            (true, None) => {
                let delta = sub(b, a);
                let len = dot(delta, delta).sqrt();
                if len > 1e-9 {
                    let sc = (len / 0.12).min(1.0);
                    cone(&mut heads, b, norm(delta), 0.028 * sc, 0.085 * sc);
                }
            }
            (true, Some(s)) => {
                // Lay the head out in pixels so it keeps its shape under any zoom.
                let (ax, ay, bx, by) = (a[0] * s.x, a[1] * s.y, b[0] * s.x, b[1] * s.y);
                let len = ((bx - ax).powi(2) + (by - ay).powi(2)).sqrt();
                if len > 1e-6 {
                    let ang = (by - ay).atan2(bx - ax);
                    let h = head_px.min(len * 0.45);
                    let corner = |da: f64| {
                        [
                            (bx - h * (ang + da).cos()) / s.x,
                            (by - h * (ang + da).sin()) / s.y,
                            0.0,
                        ]
                    };
                    for p in [[b[0], b[1], 0.0], corner(-0.42), corner(0.42)] {
                        heads.push(MeshVert {
                            p: f3(p),
                            n: [0.0, 0.0, 1.0],
                        });
                    }
                }
            }
        }
        // Every arrow owns the same number of head corners (degenerate when it has no head), so
        // the shader finds an arrow's color from the vertex index.
        heads.resize(
            before + per_head,
            MeshVert {
                p: [0.0; 3],
                n: [0.0, 0.0, 1.0],
            },
        );
    }
    (shafts, heads)
}

/// Head corners per arrow in `pack_vectors`.
pub fn head_verts(dims: u8) -> u32 {
    if dims == 3 { (CONE_SEGS * 6) as u32 } else { 3 }
}

/// An edge while welding: its endpoints, first face normal, face count, crease seen.
type EdgeAcc = ([f64; 3], [f64; 3], [f64; 3], u32, bool);

/// Triangles (expanded, one normal per corner) and the edges worth drawing: every edge in 2D,
/// creases over 25° and open borders in 3D.
pub fn pack_mesh(sp: &Space, positions: &[f32], indices: &[u32], smooth: bool) -> (Vec<MeshVert>, Vec<LineInst>) {
    let nv = positions.len() / 3;
    let world: Vec<[f64; 3]> = (0..nv)
        .map(|k| {
            let p = [
                positions[k * 3] as f64,
                positions[k * 3 + 1] as f64,
                positions[k * 3 + 2] as f64,
            ];
            if sp.dims == 3 {
                sp.pt(p[0], p[1], p[2])
            } else {
                sp.pt(p[0], p[1], f64::NAN)
            }
        })
        .collect();
    let owned: Vec<u32>;
    let idx: &[u32] = if indices.is_empty() {
        owned = (0..nv as u32).collect();
        &owned
    } else {
        indices
    };
    let tri_ok = |t: &[u32]| t.iter().all(|&i| (i as usize) < nv && finite3(&world[i as usize]));
    let face_n = |t: &[u32]| {
        let (a, b, c) = (world[t[0] as usize], world[t[1] as usize], world[t[2] as usize]);
        cross(sub(b, a), sub(c, a))
    };
    let mut vnorm = vec![[0.0f64; 3]; if smooth { nv } else { 0 }];
    if smooth {
        for t in idx.as_chunks::<3>().0.iter().filter(|t| tri_ok(&t[..])) {
            let n = face_n(t);
            for &i in t {
                let v = &mut vnorm[i as usize];
                *v = [v[0] + n[0], v[1] + n[1], v[2] + n[2]];
            }
        }
    }
    let mut verts = Vec::with_capacity(idx.len());
    // Edge key: the two endpoints by position, so unindexed meshes still weld.
    let key = |p: &[f64; 3]| {
        [
            (p[0] as f32).to_bits(),
            (p[1] as f32).to_bits(),
            (p[2] as f32).to_bits(),
        ]
    };
    let mut edges: HashMap<([u32; 3], [u32; 3]), EdgeAcc> = HashMap::new();
    for t in idx.as_chunks::<3>().0.iter().filter(|t| tri_ok(&t[..])) {
        let fnorm = norm(face_n(t));
        for (c, &i) in t.iter().enumerate() {
            let n = if smooth { norm(vnorm[i as usize]) } else { fnorm };
            verts.push(MeshVert {
                p: f3(world[i as usize]),
                n: f3(n),
            });
            let (a, b) = (world[i as usize], world[t[(c + 1) % 3] as usize]);
            let (ka, kb) = (key(&a), key(&b));
            let k = if ka <= kb { (ka, kb) } else { (kb, ka) };
            edges
                .entry(k)
                .and_modify(|e| {
                    e.3 += 1;
                    if dot(e.2, fnorm) < 25f64.to_radians().cos() {
                        e.4 = true;
                    }
                })
                .or_insert((a, b, fnorm, 1, false));
        }
    }
    let mut lines: Vec<LineInst> = edges
        .values()
        .filter(|e| sp.dims == 2 || e.3 == 1 || e.4)
        .map(|e| seg(e.0, e.1, 0, None))
        .collect();
    // HashMap order is random; keep buffers stable so unchanged data re-packs identically.
    lines.sort_by(|a, b| bytemuck::bytes_of(a).cmp(bytemuck::bytes_of(b)));
    (verts, lines)
}

/// Everything a non-grid series draws. `view` is the visible 2D window in world coordinates.
pub fn pack_series(
    m: &SeriesMeta,
    d: &SeriesData,
    sp: &Space,
    px: Option<PxScale>,
    view: Option<[f64; 4]>,
    hot: bool,
) -> Vec<Batch> {
    let mut out = Vec::new();
    let mut push = |geo: Geo, role: Role| {
        if !geo.is_empty() {
            out.push(Batch { geo, role });
        }
    };
    match m.kind {
        Kind::Line => push(
            Geo::Lines(pack_line(sp, &d.x, &d.y, &d.z, px)),
            Role::Line { dashed: m.dashed },
        ),
        Kind::Points => push(
            Geo::Points(pack_points(sp, &d.x, &d.y, &d.z)),
            Role::Points {
                size: m.size.unwrap_or(3.5) as f32,
                measured: m.measured,
            },
        ),
        Kind::Vectors => {
            let (shafts, heads) = pack_vectors(
                sp,
                &d.f0,
                &d.f1,
                px,
                if hot { 11.0 } else { 9.0 },
                m.scale.filter(|v| v.is_finite() && *v > 0.0).unwrap_or(1.0),
                m.uniform_length,
            );
            push(Geo::Lines(shafts), Role::Shaft);
            push(Geo::Tris(heads), if sp.dims == 3 { Role::Solid } else { Role::Flat });
        }
        Kind::Mesh => {
            let (tris, edges) = pack_mesh(sp, &d.f0, &d.idx, !d.f1.is_empty());
            push(
                Geo::Tris(tris),
                if sp.dims == 3 {
                    Role::Solid
                } else {
                    Role::Wash { alpha: 0.22 }
                },
            );
            push(Geo::Lines(edges), Role::MeshEdge);
        }
        Kind::Hline => {
            if sp.dims == 3 {
                let z = sp.ax[2].world(m.level);
                if z.is_finite() {
                    let (hx, hy) = (HALF[0], HALF[1]);
                    let c = [[-hx, -hy, z], [hx, -hy, z], [hx, hy, z], [-hx, hy, z]];
                    let up = [0.0, 0.0, 1.0];
                    let tris = [0, 1, 2, 0, 2, 3].map(|i| MeshVert { p: f3(c[i]), n: up }).to_vec();
                    push(Geo::Tris(tris), Role::Wash { alpha: 0.1 });
                    let xs: Vec<f64> = [0, 1, 2, 3, 0].iter().map(|&i| c[i][0]).collect();
                    let ys: Vec<f64> = [0, 1, 2, 3, 0].iter().map(|&i| c[i][1]).collect();
                    let border = pack_line(&WORLD3, &xs, &ys, &[z; 5], None);
                    push(Geo::Lines(border), Role::Border);
                }
            } else {
                let y = sp.ax[1].world(m.level);
                let v = view.unwrap_or([-1.0, 1.0, -1.0, 1.0]);
                if y.is_finite() {
                    push(
                        Geo::Lines(vec![seg([v[0], y, 0.0], [v[1], y, 0.0], 0, px)]),
                        Role::Border,
                    );
                }
            }
        }
        Kind::Surface | Kind::Heatmap => {}
    }
    out
}

/// Identity mapping, for geometry already in world coordinates.
const WORLD3: Space = Space {
    ax: [
        Axis {
            e0: -1.0,
            e1: 1.0,
            scale: Scale::Linear,
            half: 1.0,
        },
        Axis {
            e0: -1.0,
            e1: 1.0,
            scale: Scale::Linear,
            half: 1.0,
        },
        Axis {
            e0: -1.0,
            e1: 1.0,
            scale: Scale::Linear,
            half: 1.0,
        },
    ],
    dims: 3,
};

/// 3D frame: grid lines on the three panes facing away from the camera, and the box edges.
/// `back[i]` is -1 or +1: the side of axis i that is behind the data.
pub fn pack_frame3(ticks: [&[f64]; 3], back: [i8; 3]) -> (Vec<LineInst>, Vec<LineInst>) {
    let [hx, hy, hz] = HALF;
    let (bx, by, bz) = (back[0] as f64 * hx, back[1] as f64 * hy, back[2] as f64 * hz);
    let mut g = Vec::new();
    let mut s = |a: [f64; 3], b: [f64; 3]| g.push(seg(a, b, 0, None));
    for &x in ticks[0] {
        s([x, -hy, bz], [x, hy, bz]);
        s([x, by, -hz], [x, by, hz]);
    }
    for &y in ticks[1] {
        s([-hx, y, bz], [hx, y, bz]);
        s([bx, y, -hz], [bx, y, hz]);
    }
    for &z in ticks[2] {
        s([bx, -hy, z], [bx, hy, z]);
        s([-hx, by, z], [hx, by, z]);
    }
    let mut e = Vec::new();
    let c = |i: usize| {
        [
            if i & 1 == 0 { -hx } else { hx },
            if i & 2 == 0 { -hy } else { hy },
            if i & 4 == 0 { -hz } else { hz },
        ]
    };
    for i in 0..8usize {
        for bit in [1usize, 2, 4] {
            if i & bit == 0 {
                e.push(seg(c(i), c(i | bit), 0, None));
            }
        }
    }
    (g, e)
}

/// 2D grid lines across the visible window, at tick positions given in world coordinates.
pub fn pack_grid2(view: [f64; 4], xs: &[f64], ys: &[f64]) -> Vec<LineInst> {
    let mut g = Vec::with_capacity(xs.len() + ys.len());
    for &x in xs {
        g.push(seg([x, view[2], 0.0], [x, view[3], 0.0], 0, None));
    }
    for &y in ys {
        g.push(seg([view[0], y, 0.0], [view[1], y, 0.0], 0, None));
    }
    g
}

/// World-space bounds of a series' packed geometry: (center, radius), for Frame Selected.
pub fn bounds(batches: &[Batch]) -> Option<([f64; 3], f64)> {
    let mut lo = [f64::INFINITY; 3];
    let mut hi = [f64::NEG_INFINITY; 3];
    let mut add = |p: &[f32; 3]| {
        for i in 0..3 {
            lo[i] = lo[i].min(p[i] as f64);
            hi[i] = hi[i].max(p[i] as f64);
        }
    };
    for b in batches {
        match &b.geo {
            Geo::Lines(v) => v.iter().for_each(|l| {
                add(&l.p0);
                add(&l.p1);
            }),
            Geo::Points(v) => v.iter().for_each(|p| add(&p.p)),
            Geo::Tris(v) => v.iter().for_each(|p| add(&p.p)),
        }
    }
    if lo[0] > hi[0] {
        return None;
    }
    let c = [(lo[0] + hi[0]) / 2.0, (lo[1] + hi[1]) / 2.0, (lo[2] + hi[2]) / 2.0];
    let r = ((hi[0] - lo[0]).powi(2) + (hi[1] - lo[1]).powi(2) + (hi[2] - lo[2]).powi(2)).sqrt() / 2.0;
    Some((c, r.max(0.05)))
}

/// Replaces non-finite grid values with the GPU sentinel and returns the finite (lo, hi) range.
pub fn sanitize_grid(v: &mut [f32]) -> (f32, f32) {
    let mut lo = f32::INFINITY;
    let mut hi = f32::NEG_INFINITY;
    for x in v.iter_mut() {
        if x.is_finite() && *x > BAD_SENTINEL * 0.5 {
            lo = lo.min(*x);
            hi = hi.max(*x);
        } else {
            *x = BAD_SENTINEL;
        }
    }
    if lo <= hi { (lo, hi) } else { (0.0, 1.0) }
}

/// Grid stride while the view moves: about 40k points drawn, whatever the grid size.
pub fn lod_stride(nx: u32, ny: u32) -> u32 {
    let n = nx as u64 * ny as u64;
    if n <= LOD_POINTS {
        1
    } else {
        ((n as f64 / 40_000.0).sqrt().ceil() as u32).max(1)
    }
}

pub fn rgb(s: &str) -> [f32; 3] {
    hex(s)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn space(dims: u8) -> Space {
        Meta {
            dims,
            extent: Extent {
                x: [0.0, 10.0],
                y: [0.0, 2.0],
                z: [1.0, 3.0],
            },
            ..Meta::default()
        }
        .space()
    }

    #[test]
    fn axis_maps_extent_onto_the_box() {
        let s = space(3);
        assert_eq!(s.pt(0.0, 0.0, 1.0), [-1.0, -1.0, -0.72]);
        assert_eq!(s.pt(10.0, 2.0, 3.0), [1.0, 1.0, 0.72]);
        assert_eq!(s.pt(5.0, 1.0, 2.0), [0.0, 0.0, 0.0]);
        // No height: the floor.
        assert_eq!(s.pt(5.0, 1.0, f64::NAN)[2], -0.72);
        // 2D is flat.
        assert_eq!(space(2).pt(10.0, 2.0, 99.0), [1.0, 1.0, 0.0]);
    }

    #[test]
    fn log_axes_map_decades_evenly_and_drop_non_positive() {
        let m = Meta {
            dims: 2,
            extent: Extent {
                x: [0.0, 2.0],
                ..Extent::default()
            },
            scales: PerAxis {
                x: Some("log".into()),
                ..PerAxis::default()
            },
            ..Meta::default()
        };
        let s = m.space();
        assert_eq!(s.ax[0].world(1.0), -1.0);
        assert_eq!(s.ax[0].world(10.0), 0.0);
        assert_eq!(s.ax[0].world(100.0), 1.0);
        assert!(s.ax[0].world(0.0).is_nan());
    }

    #[test]
    fn lines_break_at_gaps_and_accumulate_distance() {
        let s = space(2);
        let x = [0.0, 5.0, f64::NAN, 5.0, 10.0, 10.0];
        let y = [0.0, 0.0, 0.0, 1.0, 1.0, 2.0];
        let l = pack_line(&s, &x, &y, &[], None);
        assert_eq!(l.len(), 3);
        assert_eq!((l[0].idx, l[1].idx, l[2].idx), (0, 3, 4));
        assert_eq!(l[0].d0, 0.0);
        assert_eq!(l[0].d1, 1.0);
        // Distance restarts after the gap and runs on across the joint.
        assert_eq!(l[1].d0, 0.0);
        assert_eq!(l[2].d0, l[1].d1);
        assert_eq!(l[2].d1, 2.0);
        // Each run fades on its own: the lone segment spans 0..1, the pair splits it.
        assert_eq!(l[0].run, [0.0, 1.0]);
        assert_eq!((l[1].run, l[2].run), ([0.0, 0.5], [0.5, 1.0]));
    }

    #[test]
    fn dash_distance_is_in_pixels_in_2d() {
        let s = space(2);
        let l = pack_line(&s, &[0.0, 10.0], &[0.0, 0.0], &[], Some(PxScale { x: 300.0, y: 100.0 }));
        assert_eq!(l[0].d1, 600.0);
    }

    #[test]
    fn points_skip_non_finite_and_keep_their_index() {
        let p = pack_points(&space(3), &[0.0, f64::NAN, 10.0], &[0.0, 0.0, 2.0], &[1.0, 1.0, 3.0]);
        assert_eq!(p.len(), 2);
        assert_eq!(
            p[1],
            PointInst {
                p: [1.0, 1.0, 0.72],
                idx: 2
            }
        );
    }

    #[test]
    fn buffers_have_the_layout_the_shaders_read() {
        assert_eq!(std::mem::size_of::<LineInst>(), 44);
        assert_eq!(std::mem::size_of::<PointInst>(), 16);
        assert_eq!(std::mem::size_of::<MeshVert>(), 24);
        let g = Geo::Points(vec![PointInst {
            p: [1.0, 2.0, 3.0],
            idx: 7,
        }]);
        assert_eq!(g.bytes().len(), 16);
        assert_eq!(&g.bytes()[12..], &7u32.to_le_bytes());
    }

    #[test]
    fn vectors_use_the_plot_dims_as_stride() {
        let (sh, heads) = pack_vectors(
            &space(2),
            &[0.0, 0.0, 5.0, 1.0],
            &[5.0, 0.0, 0.0, 1.0],
            Some(PxScale { x: 100.0, y: 100.0 }),
            9.0,
            1.0,
            false,
        );
        assert_eq!(sh.len(), 2);
        assert_eq!(heads.len(), 6);
        assert_eq!(sh[0].p1, [0.0, -1.0, 0.0]);
        // The head's tip is the arrow's end.
        assert_eq!(heads[0].p, sh[0].p1);
        let (sh3, cones) = pack_vectors(&space(3), &[0.0, 0.0, 1.0], &[10.0, 0.0, 0.0], None, 9.0, 1.0, false);
        assert_eq!(sh3.len(), 1);
        assert_eq!(cones.len(), CONE_SEGS * 6);
    }

    #[test]
    fn uniform_arrows_share_the_mean_length_and_keep_their_head_slots() {
        let sp = space(2);
        let px = Some(PxScale { x: 100.0, y: 100.0 });
        // Lengths 1 and 3 (mean 2), plus a NaN arrow that still owns its head slot.
        let o = [0.0, 0.0, 0.0, 0.0, 0.0, 0.0];
        let d = [1.0, 0.0, 3.0, 0.0, f32::NAN, 0.0];
        let (sh, heads) = pack_vectors(&sp, &o, &d, px, 9.0, 1.0, true);
        assert_eq!(sh.len(), 2);
        assert_eq!(heads.len(), 3 * head_verts(2) as usize);
        let len = |l: &LineInst| (l.p1[0] - l.p0[0]).abs();
        assert!((len(&sh[0]) - len(&sh[1])).abs() < 1e-6);
        let (plain, _) = pack_vectors(&sp, &o, &d, px, 9.0, 2.0, false);
        assert!((len(&plain[1]) / len(&plain[0]) - 3.0).abs() < 1e-4);
    }

    #[test]
    fn mesh_draws_creases_and_borders_only() {
        // Two coplanar triangles sharing an edge: 4 border edges, the diagonal is not a crease.
        let pos = [0.0, 0.0, 1.0, 10.0, 0.0, 1.0, 10.0, 2.0, 1.0, 0.0, 2.0, 1.0];
        let (tris, edges) = pack_mesh(&space(3), &pos, &[0, 1, 2, 0, 2, 3], false);
        assert_eq!(tris.len(), 6);
        assert_eq!(edges.len(), 4);
        assert_eq!(tris[0].n, [0.0, 0.0, 1.0]);
        // 2D shows every edge.
        let (_, e2) = pack_mesh(&space(2), &pos, &[0, 1, 2, 0, 2, 3], false);
        assert_eq!(e2.len(), 5);
    }

    #[test]
    fn mesh_packing_is_deterministic() {
        let pos = [0.0, 0.0, 1.0, 10.0, 0.0, 1.0, 10.0, 2.0, 3.0, 0.0, 2.0, 1.0];
        let a = pack_mesh(&space(3), &pos, &[0, 1, 2, 0, 2, 3], true);
        let b = pack_mesh(&space(3), &pos, &[0, 1, 2, 0, 2, 3], true);
        assert_eq!(a, b);
    }

    #[test]
    fn frame_has_twelve_edges_and_grid_on_the_back_panes() {
        let (g, e) = pack_frame3([&[0.0], &[0.0, 0.5], &[]], [-1, 1, -1]);
        assert_eq!(e.len(), 12);
        assert_eq!(g.len(), 2 + 4);
        // x tick: one line on the floor (z = -0.72), one on the wall y = +1.
        assert_eq!(g[0].p0, [0.0, -1.0, -0.72]);
        assert_eq!(g[1].p0, [0.0, 1.0, -0.72]);
    }

    #[test]
    fn grid_values_are_sanitized_once() {
        let mut v = [1.0, f32::NAN, -2.0, f32::INFINITY, 5.0];
        assert_eq!(sanitize_grid(&mut v), (-2.0, 5.0));
        assert_eq!(v[1], BAD_SENTINEL);
        assert_eq!(v[3], BAD_SENTINEL);
        assert_eq!(sanitize_grid(&mut [f32::NAN; 3]), (0.0, 1.0));
    }

    #[test]
    fn lod_only_kicks_in_for_big_grids() {
        assert_eq!(lod_stride(200, 200), 1);
        assert_eq!(lod_stride(1000, 1000), 5);
        assert_eq!(lod_stride(2000, 2000), 10);
    }

    #[test]
    fn home_window_pads_lines_but_not_grids() {
        let mut m = Meta {
            extent: Extent {
                x: [0.0, 100.0],
                y: [0.0, 50.0],
                z: [0.0, 1.0],
            },
            ..Meta::default()
        };
        m.series = vec![SeriesMeta {
            kind: Kind::Line,
            ..SeriesMeta::default()
        }];
        assert_eq!(
            m.home_window(),
            Window2D {
                x: [-3.0, 103.0],
                y: [-3.0, 53.0]
            }
        );
        m.series = vec![SeriesMeta {
            kind: Kind::Heatmap,
            ..SeriesMeta::default()
        }];
        assert_eq!(m.home_window().x, [0.0, 100.0]);
        m.series = vec![SeriesMeta {
            kind: Kind::Line,
            ..SeriesMeta::default()
        }];
        m.x_range = true;
        assert_eq!(m.home_window().x, [0.0, 100.0]);
    }

    #[test]
    fn hline_is_a_plane_in_3d_and_spans_the_window_in_2d() {
        let m = SeriesMeta {
            kind: Kind::Hline,
            level: 2.0,
            ..SeriesMeta::default()
        };
        let b3 = pack_series(&m, &SeriesData::default(), &space(3), None, None, false);
        assert_eq!(b3.len(), 2);
        assert!(matches!(b3[0].role, Role::Wash { .. }));
        assert_eq!(b3[1].geo.len(), 4);
        let b2 = pack_series(
            &m,
            &SeriesData::default(),
            &space(2),
            Some(PxScale { x: 1.0, y: 1.0 }),
            Some([-0.5, 0.25, -1.0, 1.0]),
            false,
        );
        let Geo::Lines(l) = &b2[0].geo else { panic!() };
        assert_eq!((l[0].p0[0], l[0].p1[0], l[0].p0[1]), (-0.5, 0.25, 1.0));
    }

    #[test]
    fn bounds_cover_the_geometry() {
        let b = pack_series(
            &SeriesMeta {
                kind: Kind::Points,
                ..SeriesMeta::default()
            },
            &SeriesData {
                x: vec![0.0, 10.0],
                y: vec![0.0, 2.0],
                z: vec![1.0, 3.0],
                ..SeriesData::default()
            },
            &space(3),
            None,
            None,
            false,
        );
        let (c, r) = bounds(&b).unwrap();
        assert_eq!(c, [0.0, 0.0, 0.0]);
        assert!((r - unit_box_radius()).abs() < 1e-6);
    }
}

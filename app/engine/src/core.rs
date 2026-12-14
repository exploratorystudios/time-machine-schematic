//! The plot scene on the GPU and the view onto it. The webview wrapper and the headless renderer
//! both drive this one type, so they draw the same frame.

use glam::{DMat4, DVec4};
use std::rc::Rc;

use crate::camera::{KeyAction, Nav, NavAnim, View, Window2D};
use crate::colormap;
use crate::gpu::{
    Batch, DrawUniform, Globals, GlobalsBinding, Gpu, ID_FORMAT, Pipe, Pipelines, Readback, SAMPLES, SNAPSHOT_FORMAT,
    Targets, readable_texture,
};
use crate::labels::{self, Layout2D, Prim, Rect};
use crate::scene::{
    self, Geo, HALF, Kind, Meta, PxScale, Role, SeriesData, SeriesMeta, Theme, lod_stride, sanitize_grid,
    unit_box_radius,
};

const VIEW_MS: f64 = 220.0;
/// Extra radius, in device pixels, that makes thin lines and small points easy to hit.
const PICK_PAD: f32 = 4.0;
const PICK_BOX: u32 = 9;

struct GridGpu {
    _tex: wgpu::Texture,
    nx: u32,
    ny: u32,
    lo: f32,
    hi: f32,
    batch: Batch,
}

struct Entry {
    kind: Kind,
    batches: Vec<(Role, Batch)>,
    grid: Option<GridGpu>,
    bounds: Option<([f64; 3], f64)>,
    /// Per-point colormap values, `w` texels wide, read by lines and points.
    ctex: Option<CTex>,
    /// `c` changed since it was last uploaded.
    c_stale: bool,
}

struct CTex {
    _tex: wgpu::Texture,
    view: wgpu::TextureView,
    w: u32,
    h: u32,
    lo: f32,
    hi: f32,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct Stats {
    /// Bytes sent to the GPU for series data since the engine was created.
    pub uploaded: u64,
    /// Series re-packed on the CPU since the engine was created.
    pub packed: u64,
}

pub struct Core {
    pub gpu: Rc<Gpu>,
    pub meta: Meta,
    data: Vec<SeriesData>,
    entries: Vec<Entry>,
    dirty: Vec<bool>,
    frame: Vec<(Role, Batch)>,
    frame_key: String,
    globals: GlobalsBinding,
    globals_id: GlobalsBinding,
    targets: Option<Targets>,
    id: Option<(Targets, wgpu::Texture)>,
    id_stale: bool,
    pub nav: Nav,
    nav_user: bool,
    nav_anim: Option<NavAnim>,
    pub win: Window2D,
    win_user: bool,
    win_anim: Option<(Window2D, Window2D, f64)>,
    w: f64,
    h: f64,
    dpr: f64,
    coarse: bool,
    pub wire: bool,
    pub contours: u32,
    pub look: scene::Look,
    /// The 3D box: edges, grid walls, ticks and axis titles.
    pub show_box: bool,
    pub quality: Quality,
    /// Interpolate every heatmap between samples, not only the big ones.
    pub smooth_grids: bool,
    layout: Option<Layout2D>,
    px: Option<PxScale>,
    packed_view: Option<[f64; 4]>,
    /// Premultiplied clear color.
    pub clear: [f64; 4],
    pub stats: Stats,
}

/// Render quality: antialiasing, and how thick and glowing the plotted lines are.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Quality {
    pub aa: bool,
    /// Multiplies every series line's width.
    pub line_width: f32,
    /// 0..1: a soft halo around series lines.
    pub line_glow: f32,
}

impl Default for Quality {
    fn default() -> Self {
        Quality {
            aa: true,
            line_width: 1.0,
            line_glow: 0.0,
        }
    }
}

fn v4(c: [f32; 3], a: f32) -> [f32; 4] {
    [c[0], c[1], c[2], a]
}

/// Uniforms for a batch of lines, points or triangles.
fn style(role: Role, dims: u8, color: [f32; 3], th: &Theme, hot: bool, dim: bool) -> (Pipe, DrawUniform) {
    let d3 = dims == 3;
    let fade = if !dim {
        1.0
    } else if d3 {
        0.22
    } else {
        0.3
    };
    let mut u = DrawUniform {
        color: v4(color, fade),
        p: [[0.0; 4]; 7],
        lv: [[0.0; 4]; 4],
        ids: [0; 4],
    };
    let dash3 = [0.06, 0.04];
    let pipe = match role {
        Role::Line { dashed } => {
            let w = if d3 {
                2.5 * if hot { 1.8 } else { 1.0 }
            } else if hot {
                2.75
            } else {
                2.0
            };
            let dash = if !dashed {
                [0.0, 0.0]
            } else if d3 {
                dash3
            } else {
                [6.0, 4.0]
            };
            u.p[0] = [w, dash[0], dash[1], if d3 { 2.0e-5 } else { 0.0 }];
            Pipe::Line
        }
        Role::Shaft => {
            let w = if d3 {
                2.0 * if hot { 1.8 } else { 1.0 }
            } else if hot {
                2.25
            } else {
                1.5
            };
            u.p[0] = [w, 0.0, 0.0, if d3 { 2.0e-5 } else { 0.0 }];
            Pipe::Line
        }
        Role::MeshEdge => {
            let w = if d3 {
                1.0
            } else if hot {
                1.5
            } else {
                0.75
            };
            u.color[3] = fade * if d3 { 0.55 } else { 0.8 };
            u.p[0] = [w, 0.0, 0.0, if d3 { 4.0e-5 } else { 0.0 }];
            Pipe::Line
        }
        Role::Border => {
            let w = if d3 {
                1.5
            } else if hot {
                2.0
            } else {
                1.25
            };
            let dash = if d3 { dash3 } else { [5.0, 4.0] };
            u.p[0] = [w, dash[0], dash[1], 0.0];
            Pipe::Line
        }
        Role::Points { size, measured } => {
            let grow = if hot { 1.35 } else { 1.0 };
            if d3 {
                u.p[0] = [size * 0.0075 * grow, 1.5, measured as u8 as f32, 1.0];
            } else {
                u.p[0] = [0.0, size * grow, measured as u8 as f32, 0.0];
                if measured {
                    u.p[1] = v4(scene::rgb(&th.bg), 1.0);
                }
            }
            Pipe::Point
        }
        Role::Solid => {
            u.p[0] = [1.0, 0.45, if hot { 0.18 } else { 0.0 }, 0.0];
            Pipe::Mesh
        }
        Role::Flat => Pipe::Mesh,
        Role::Wash { alpha } => {
            u.color[3] = fade * alpha;
            Pipe::Mesh
        }
        Role::GridMajor => {
            u.color = v4(scene::rgb(&th.grid), 0.9);
            u.p[0] = [1.0, 0.0, 0.0, 0.0];
            Pipe::Line
        }
        Role::GridMinor => {
            u.color = v4(scene::rgb(&th.grid), 0.6);
            u.p[0] = [0.5, 0.0, 0.0, 0.0];
            Pipe::Line
        }
        Role::BoxEdge => {
            u.color = v4(scene::rgb(&th.frame), 1.0);
            u.p[0] = [1.0, 0.0, 0.0, 0.0];
            Pipe::Line
        }
    };
    (pipe, u)
}

fn role_pipe(role: Role) -> Pipe {
    style(role, 3, [0.0; 3], &Theme::default(), false, false).0
}

/// Draw order within one series, and across series in 3D: fills, then marks, then lines.
fn layer(role: Role) -> u8 {
    match role {
        Role::Solid | Role::Flat => 0,
        Role::Points { .. } => 1,
        Role::Wash { .. } => 3,
        _ => 2,
    }
}

impl Core {
    pub fn new(gpu: Rc<Gpu>) -> Core {
        let globals = gpu.globals();
        let globals_id = gpu.globals();
        Core {
            gpu,
            meta: Meta::default(),
            data: Vec::new(),
            entries: Vec::new(),
            dirty: Vec::new(),
            frame: Vec::new(),
            frame_key: String::new(),
            globals,
            globals_id,
            targets: None,
            id: None,
            id_stale: true,
            nav: Nav::home(unit_box_radius(), 1.0),
            nav_user: false,
            nav_anim: None,
            win: Window2D {
                x: [0.0, 1.0],
                y: [0.0, 1.0],
            },
            win_user: false,
            win_anim: None,
            w: 1.0,
            h: 1.0,
            dpr: 1.0,
            coarse: false,
            wire: false,
            contours: 0,
            look: scene::Look::default(),
            show_box: true,
            quality: Quality::default(),
            smooth_grids: false,
            layout: None,
            px: None,
            packed_view: None,
            clear: [0.0; 4],
            stats: Stats::default(),
        }
    }

    // --- scene ---------------------------------------------------------------------------

    pub fn set_meta_json(&mut self, json: &str) -> Result<(), String> {
        let m: Meta = serde_json::from_str(json).map_err(|e| format!("plot meta: {e}"))?;
        self.set_meta(m);
        Ok(())
    }

    pub fn set_meta(&mut self, new: Meta) {
        let old = &self.meta;
        let space_changed = new.dims != old.dims || new.extent != old.extent || new.scales != old.scales;
        let n = new.series.len();
        self.entries.truncate(n);
        self.data.truncate(n);
        self.dirty.truncate(n);
        let shape = |s: &SeriesMeta| SeriesMeta {
            label: String::new(),
            color: String::new(),
            ..s.clone()
        };
        for (i, s) in new.series.iter().enumerate() {
            if i >= self.entries.len() {
                self.entries.push(Entry {
                    kind: s.kind,
                    batches: Vec::new(),
                    grid: None,
                    bounds: None,
                    ctex: None,
                    c_stale: true,
                });
                self.data.push(SeriesData::default());
                self.dirty.push(true);
            } else if self.entries[i].kind != s.kind {
                self.entries[i] = Entry {
                    kind: s.kind,
                    batches: Vec::new(),
                    grid: None,
                    bounds: None,
                    ctex: None,
                    c_stale: true,
                };
                self.data[i] = SeriesData::default();
                self.dirty[i] = true;
            } else if space_changed || old.series.get(i).map(shape) != Some(shape(s)) {
                self.dirty[i] = true;
            }
        }
        if space_changed {
            self.frame_key.clear();
        }
        self.meta = new;
        self.layout = None;
        self.id_stale = true;
        if self.meta.dims == 2 && !self.win_user {
            self.win = self.meta.home_window();
            self.win_anim = None;
        }
    }

    fn series_ok(&self, i: usize) -> bool {
        i < self.entries.len()
    }

    /// Line and point coordinates. Unchanged data is not re-packed or re-uploaded.
    pub fn set_xyz(&mut self, i: usize, x: Vec<f64>, y: Vec<f64>, z: Vec<f64>) {
        if !self.series_ok(i) {
            return;
        }
        let d = &mut self.data[i];
        if bits_eq(&d.x, &x) && bits_eq(&d.y, &y) && bits_eq(&d.z, &z) {
            return;
        }
        (d.x, d.y, d.z) = (x, y, z);
        self.dirty[i] = true;
    }

    /// Vector origins/dirs (slot 0/1) or mesh positions/normals; slot 2 is per-point colormap values.
    pub fn set_f32(&mut self, i: usize, slot: u8, v: Vec<f32>) {
        if !self.series_ok(i) {
            return;
        }
        let dst = match slot {
            0 => &mut self.data[i].f0,
            1 => &mut self.data[i].f1,
            _ => &mut self.data[i].c,
        };
        let is_c = slot >= 2;
        if bytemuck::cast_slice::<f32, u8>(dst) == bytemuck::cast_slice::<f32, u8>(&v) {
            return;
        }
        *dst = v;
        self.dirty[i] = true;
        if is_c {
            self.entries[i].c_stale = true;
        }
    }

    pub fn set_indices(&mut self, i: usize, v: Vec<u32>) {
        if !self.series_ok(i) || self.data[i].idx == v {
            return;
        }
        self.data[i].idx = v;
        self.dirty[i] = true;
    }

    /// Surface heights or heatmap values, row-major with x fastest. Goes straight to a texture:
    /// one pass to find the range and mark non-finite values, one upload.
    pub fn set_grid(&mut self, i: usize, mut v: Vec<f32>) {
        if !self.series_ok(i) {
            return;
        }
        let s = &self.meta.series[i];
        let (mut nx, mut ny) = (s.nx, s.ny);
        if nx == 0 || ny == 0 || v.len() != nx as usize * ny as usize {
            self.entries[i].grid = None;
            return;
        }
        let (lo, hi) = sanitize_grid(&mut v);
        let limit = self.gpu.max_texture;
        if nx > limit || ny > limit {
            // Larger than the device's textures: keep every k-th sample.
            let k = nx.max(ny).div_ceil(limit);
            let (mx, my) = (nx.div_ceil(k), ny.div_ceil(k));
            let mut small = Vec::with_capacity(mx as usize * my as usize);
            for j in 0..my {
                for c in 0..mx {
                    small.push(v[(j * k) as usize * nx as usize + (c * k) as usize]);
                }
            }
            (v, nx, ny) = (small, mx, my);
        }
        let e = &mut self.entries[i];
        match &mut e.grid {
            Some(g) if g.nx == nx && g.ny == ny => {
                self.gpu.write_grid(&g._tex, nx, ny, &v);
                (g.lo, g.hi) = (lo, hi);
            }
            _ => {
                let tex = self.gpu.grid_texture(nx, ny);
                self.gpu.write_grid(&tex, nx, ny, &v);
                let view = tex.create_view(&Default::default());
                let batch = self.gpu.batch(Pipe::Surface, Some(&view));
                e.grid = Some(GridGpu {
                    _tex: tex,
                    nx,
                    ny,
                    lo,
                    hi,
                    batch,
                });
            }
        }
        self.stats.uploaded += v.len() as u64 * 4;
        self.layout = None;
        self.id_stale = true;
    }

    /// Colormap range of grid series `i`: the spec's fixed `range`, else the data's own.
    pub fn grid_range(&self, i: usize) -> Option<(f32, f32)> {
        let g = self.entries.get(i)?.grid.as_ref()?;
        Some(color_range(self.meta.series.get(i), g.lo, g.hi))
    }

    // --- view ----------------------------------------------------------------------------

    pub fn resize(&mut self, w: f64, h: f64, dpr: f64) {
        let (w, h) = (w.max(1.0), h.max(1.0));
        if (w, h, dpr) == (self.w, self.h, self.dpr) {
            return;
        }
        (self.w, self.h, self.dpr) = (w, h, dpr.max(0.25));
        if !self.nav_user {
            self.nav.dist = Nav::home(unit_box_radius(), w / h).dist;
        }
        self.layout = None;
        self.id_stale = true;
    }

    pub fn size_px(&self) -> (u32, u32) {
        (
            ((self.w * self.dpr).round() as u32).max(1),
            ((self.h * self.dpr).round() as u32).max(1),
        )
    }
    fn aspect(&self) -> f64 {
        self.w / self.h
    }

    fn user_nav(&mut self, n: Nav) {
        self.nav = n;
        self.nav_user = true;
        self.nav_anim = None;
        self.id_stale = true;
    }
    fn glide(&mut self, to: Nav, now: f64) {
        self.nav_user = true;
        self.nav_anim = Some(NavAnim {
            from: self.nav,
            to,
            t0: now,
            dur: VIEW_MS,
        });
    }

    pub fn set_nav(&mut self, n: Nav) {
        self.user_nav(n);
    }
    pub fn orbit(&mut self, dx: f64, dy: f64) {
        self.user_nav(self.nav.orbit(dx, dy));
    }
    pub fn pan(&mut self, dx: f64, dy: f64) {
        self.user_nav(self.nav.pan(dx, dy, self.h));
    }
    pub fn zoom(&mut self, factor: f64, ndc_x: f64, ndc_y: f64) {
        self.user_nav(self.nav.zoom_at(factor, ndc_x, ndc_y, self.aspect()));
    }
    pub fn snap(&mut self, v: View, now: f64) {
        let to = self.nav.snap(v);
        self.glide(to, now);
    }
    pub fn toggle_ortho(&mut self) {
        self.user_nav(self.nav.toggle_ortho());
    }
    pub fn frame_all(&mut self, now: f64) {
        if self.meta.dims == 2 {
            self.win_anim = Some((self.win, self.meta.home_window(), now));
            self.win_user = false;
        } else {
            let to = self.nav.frame([0.0; 3], unit_box_radius(), self.aspect());
            self.glide(to, now);
        }
    }

    /// Frames one series (Blender's Frame Selected); falls back to everything.
    pub fn frame_series(&mut self, i: usize, now: f64) {
        let b = self
            .entries
            .get(i)
            .and_then(|e| e.bounds.or_else(|| self.grid_bounds(i)));
        match (b, self.meta.dims) {
            (Some((c, r)), 3) => {
                let to = self.nav.frame(c, r, self.aspect());
                self.glide(to, now);
            }
            _ => self.frame_all(now),
        }
    }

    fn grid_bounds(&self, i: usize) -> Option<([f64; 3], f64)> {
        let s = self.meta.series.get(i)?;
        let g = self.entries.get(i)?.grid.as_ref()?;
        let sp = self.meta.space();
        let lo = sp.pt(
            s.x[0],
            s.y[0],
            if s.kind == Kind::Surface { g.lo as f64 } else { f64::NAN },
        );
        let hi = sp.pt(
            s.x[1],
            s.y[1],
            if s.kind == Kind::Surface { g.hi as f64 } else { f64::NAN },
        );
        if !(lo.iter().chain(hi.iter()).all(|v| v.is_finite())) {
            return None;
        }
        let c = [(lo[0] + hi[0]) / 2.0, (lo[1] + hi[1]) / 2.0, (lo[2] + hi[2]) / 2.0];
        let r = ((hi[0] - lo[0]).powi(2) + (hi[1] - lo[1]).powi(2) + (hi[2] - lo[2]).powi(2)).sqrt() / 2.0;
        Some((c, r.max(0.05)))
    }

    /// Numpad navigation. Returns whether the key was one of ours.
    pub fn key(&mut self, code: &str, ctrl: bool, now: f64) -> bool {
        if self.meta.dims == 2 {
            if matches!(code, "Home" | "Period" | "NumpadDecimal") {
                self.frame_all(now);
                return true;
            }
            return false;
        }
        match self.nav.key(code, ctrl) {
            Some(KeyAction::Nav(n)) => {
                if n.view != View::User || n.ortho != self.nav.ortho {
                    self.glide(n, now);
                } else {
                    self.user_nav(n);
                }
                true
            }
            Some(KeyAction::FrameAll) => {
                self.frame_all(now);
                true
            }
            Some(KeyAction::FrameSelected) => {
                match self.meta.hovered {
                    Some(i) => self.frame_series(i, now),
                    None => self.frame_all(now),
                }
                true
            }
            None => false,
        }
    }

    pub fn set_window(&mut self, w: Window2D, user: bool) {
        self.win = w;
        self.win_user = user;
        self.win_anim = None;
        self.layout = None;
        self.id_stale = true;
    }
    pub fn window_is_user(&self) -> bool {
        self.win_user
    }

    /// The 2D data area in CSS pixels.
    pub fn rect(&mut self) -> Rect {
        self.ensure_layout();
        self.layout.as_ref().map(|l| l.rect).unwrap_or(Rect {
            x: 0.0,
            y: 0.0,
            w: self.w,
            h: self.h,
        })
    }

    pub fn pan2d(&mut self, dx: f64, dy: f64) {
        let r = self.rect();
        let rv = self.meta.reverse;
        let w = self
            .win
            .pan(if rv.x { -dx } else { dx }, if rv.y { -dy } else { dy }, r.w, r.h);
        self.set_window(w, true);
    }

    /// Zoom about a CSS-pixel position.
    pub fn zoom2d(&mut self, px: f64, py: f64, k: f64, zoom_x: bool, zoom_y: bool) {
        let r = self.rect();
        let rv = self.meta.reverse;
        let fx = (px - r.x) / r.w;
        let fy = (r.y + r.h - py) / r.h;
        let cx = self.win.x[0] + if rv.x { 1.0 - fx } else { fx } * (self.win.x[1] - self.win.x[0]);
        let cy = self.win.y[0] + if rv.y { 1.0 - fy } else { fy } * (self.win.y[1] - self.win.y[0]);
        let w = self.win.zoom(cx, cy, k, zoom_x, zoom_y);
        self.set_window(w, true);
    }

    /// Advances view transitions to `now` (ms). True while one is still running.
    pub fn tick(&mut self, now: f64) -> bool {
        let mut moving = false;
        if let Some(a) = self.nav_anim {
            let (n, done) = a.at(now);
            self.nav = n;
            self.id_stale = true;
            if done {
                self.nav_anim = None;
            } else {
                moving = true;
            }
        }
        if let Some((from, to, t0)) = self.win_anim {
            let k = ((now - t0) / VIEW_MS).clamp(0.0, 1.0);
            let e = k * k * (3.0 - 2.0 * k);
            self.win = if k >= 1.0 { to } else { from.lerp(&to, e) };
            self.layout = None;
            self.id_stale = true;
            if k >= 1.0 {
                self.win_anim = None;
            } else {
                moving = true;
            }
        }
        moving
    }

    /// Draw big surfaces on a strided grid while the view is being dragged.
    pub fn set_coarse(&mut self, on: bool) {
        if self.coarse != on {
            self.coarse = on;
            self.id_stale = true;
        }
    }

    // --- frame ---------------------------------------------------------------------------

    fn ensure_layout(&mut self) {
        if self.meta.dims != 2 || self.layout.is_some() {
            return;
        }
        let ranges: Vec<Option<(f32, f32)>> = (0..self.entries.len()).map(|i| self.grid_range(i)).collect();
        self.layout = Some(labels::layout_2d(&self.meta, &ranges, &self.win, self.w, self.h));
    }

    /// Labels and figure furniture for the current view, in CSS pixels.
    pub fn overlay(&mut self) -> Vec<Prim> {
        if self.meta.dims == 2 {
            self.ensure_layout();
            self.layout.as_ref().map(|l| l.prims.clone()).unwrap_or_default()
        } else if self.show_box {
            labels::labels_3d(&self.meta, &self.nav, self.w, self.h)
        } else {
            Vec::new()
        }
    }

    fn repack(&mut self) {
        let sp = self.meta.space();
        let dims = self.meta.dims;
        let view = (dims == 2).then(|| sp.window_world(&self.win));
        let px = match (view, &self.layout) {
            (Some(v), Some(l)) => Some(PxScale {
                x: (l.rect.w / (v[1] - v[0])).abs(),
                y: (l.rect.h / (v[3] - v[2])).abs(),
            }),
            _ => None,
        };
        // Pixel-sized things follow the zoom; an hline spans whatever is in view.
        let zoomed = match (px, self.px) {
            (Some(a), Some(b)) => (a.x / b.x - 1.0).abs() > 1e-6 || (a.y / b.y - 1.0).abs() > 1e-6,
            (a, b) => a.is_some() != b.is_some(),
        };
        let moved = view != self.packed_view;
        if dims == 2 && (zoomed || moved) {
            for (i, s) in self.meta.series.iter().enumerate() {
                let follows = match s.kind {
                    Kind::Hline => moved,
                    Kind::Vectors => zoomed,
                    Kind::Line => zoomed && s.dashed,
                    _ => false,
                };
                if follows {
                    self.dirty[i] = true;
                }
            }
        }
        self.px = px;
        self.packed_view = view;

        for i in 0..self.entries.len() {
            if !std::mem::take(&mut self.dirty[i]) {
                continue;
            }
            let s = &self.meta.series[i];
            if s.kind.is_grid() {
                continue;
            }
            let packed = scene::pack_series(s, &self.data[i], &sp, px, view, false);
            self.stats.packed += 1;
            let mags;
            let c = if s.kind == Kind::Vectors && s.by_magnitude {
                let d = &self.data[i];
                let st = (dims as usize).max(1);
                mags = (0..d.f0.len().min(d.f1.len()) / st)
                    .map(|k| (0..st).map(|j| d.f1[k * st + j].powi(2)).sum::<f32>().sqrt())
                    .collect::<Vec<f32>>();
                self.entries[i].c_stale = true;
                &mags
            } else {
                &self.data[i].c
            };
            let wants_c = (matches!(s.kind, Kind::Line | Kind::Points) || s.by_magnitude) && !c.is_empty();
            let e = &mut self.entries[i];
            let mut fresh_tex = false;
            if wants_c {
                let n = c.len() as u32;
                let w = n.clamp(1, 2048);
                let h = n.div_ceil(w);
                let resized = !matches!(&e.ctex, Some(t) if t.w == w && t.h == h);
                if resized || e.c_stale {
                    let mut v = c.clone();
                    v.resize((w * h) as usize, f32::NAN);
                    let (lo, hi) = sanitize_grid(&mut v);
                    if resized {
                        let tex = self.gpu.grid_texture(w, h);
                        let view = tex.create_view(&Default::default());
                        e.ctex = Some(CTex {
                            _tex: tex,
                            view,
                            w,
                            h,
                            lo,
                            hi,
                        });
                        fresh_tex = true;
                    }
                    let t = e.ctex.as_mut().expect("set above");
                    self.gpu.write_grid(&t._tex, w, h, &v);
                    (t.lo, t.hi) = (lo, hi);
                    self.stats.uploaded += v.len() as u64 * 4;
                }
                e.c_stale = false;
            } else if e.ctex.take().is_some() {
                fresh_tex = true;
            }
            e.bounds = scene::bounds(&packed);
            let same = !fresh_tex
                && e.batches.len() == packed.len()
                && e.batches
                    .iter()
                    .zip(&packed)
                    .all(|(a, b)| role_pipe(a.0) == role_pipe(b.role));
            if !same {
                let cview = e.ctex.as_ref().map(|t| &t.view);
                let vectors = s.kind == Kind::Vectors;
                e.batches = packed
                    .iter()
                    .map(|b| {
                        let pipe = role_pipe(b.role);
                        let tex = if matches!(pipe, Pipe::Line | Pipe::Point) || vectors {
                            cview
                        } else {
                            None
                        };
                        (b.role, self.gpu.batch(pipe, tex))
                    })
                    .collect();
            }
            for ((role, batch), p) in e.batches.iter_mut().zip(&packed) {
                *role = p.role;
                self.stats.uploaded += batch.upload(&self.gpu, p.geo.bytes(), p.geo.len() as u32) as u64;
            }
            self.id_stale = true;
        }

        // Frame: grid panes and box in 3D, grid lines across the window in 2D.
        if dims == 3 {
            let ev = self.nav.eye();
            let back = [ev.x, ev.y, ev.z].map(|c| if c > 0.0 { -1i8 } else { 1 });
            let key = format!("3{back:?}");
            if key != self.frame_key {
                self.frame_key = key;
                let t: Vec<Vec<f64>> = (0..3).map(|a| labels::grid_ticks_3d(&self.meta, a)).collect();
                let (grid, edges) = scene::pack_frame3([&t[0], &t[1], &t[2]], back);
                self.set_frame(vec![
                    (Role::GridMajor, Geo::Lines(grid)),
                    (Role::BoxEdge, Geo::Lines(edges)),
                ]);
            }
        } else if let (Some(l), Some(v)) = (&self.layout, view) {
            let key = format!("2{:?}{:?}", self.win, l.rect);
            if key != self.frame_key {
                self.frame_key = key;
                let pick = |ticks: &[crate::math::Tick], axis: usize, minor: bool| -> Vec<f64> {
                    ticks
                        .iter()
                        .filter(|t| t.minor == minor)
                        .map(|t| sp.ax[axis].world_w(t.w))
                        .collect()
                };
                let minor = scene::pack_grid2(v, &pick(&l.tx, 0, true), &pick(&l.ty, 1, true));
                let major = scene::pack_grid2(v, &pick(&l.tx, 0, false), &pick(&l.ty, 1, false));
                self.set_frame(vec![
                    (Role::GridMinor, Geo::Lines(minor)),
                    (Role::GridMajor, Geo::Lines(major)),
                ]);
            }
        }
    }

    fn set_frame(&mut self, parts: Vec<(Role, Geo)>) {
        if self.frame.len() != parts.len() {
            self.frame = parts
                .iter()
                .map(|(r, _)| (*r, self.gpu.batch(Pipe::Line, None)))
                .collect();
        }
        for ((role, batch), (r, geo)) in self.frame.iter_mut().zip(&parts) {
            *role = *r;
            batch.upload(&self.gpu, geo.bytes(), geo.len() as u32);
        }
    }

    fn dimmed(&self, i: usize) -> bool {
        matches!(self.meta.hovered, Some(h) if h != i && !self.meta.is_hidden(h) && h < self.meta.series.len())
    }

    fn restyle(&mut self) {
        let m = &self.meta;
        let sp = m.space();
        let d3 = m.dims == 3;
        for (role, b) in &mut self.frame {
            let (_, u) = style(*role, m.dims, [0.0; 3], &m.theme, false, false);
            b.style(&self.gpu, &u);
        }
        for i in 0..self.entries.len() {
            let s = &m.series[i];
            let hot = m.hovered == Some(i);
            let dim = self.dimmed(i);
            let color = scene::rgb(&s.color);
            let e = &mut self.entries[i];
            let tint = e.ctex.as_ref().map(|c| {
                let row = colormap::row(s.colormap.as_deref());
                let (lo, hi) = fixed_or(s.c_range, c.lo, c.hi, colormap::diverging(row));
                ([c.w as f32, 0.0, 0.0, 0.0], [lo, hi, row as f32, 1.0])
            });
            for (role, b) in &mut e.batches {
                let (pipe, mut u) = style(*role, m.dims, color, &m.theme, hot, dim);
                u.ids[0] = i as u32 + 1;
                if matches!(role, Role::Line { .. } | Role::Shaft) {
                    if let Some(w) = s.width.filter(|w| w.is_finite() && *w > 0.0) {
                        u.p[0][0] = w as f32 * if hot { 1.5 } else { 1.0 };
                    }
                    u.p[0][0] *= self.quality.line_width;
                    u.p[1][0] = self.quality.line_glow;
                    if let (Some([f0, f1]), Role::Line { .. }) = (s.fade, role) {
                        u.p[1][1] = f0.clamp(0.0, 1.0) as f32;
                        u.p[1][2] = f1.clamp(0.0, 1.0) as f32;
                        u.p[1][3] = 1.0;
                    }
                }
                if let Some(o) = s.opacity.filter(|o| o.is_finite()) {
                    u.color[3] *= o.clamp(0.0, 1.0) as f32;
                }
                let vectors = s.kind == Kind::Vectors;
                if let Some((a, b6)) = tint
                    && (matches!(pipe, Pipe::Line | Pipe::Point) || vectors)
                {
                    (u.p[5], u.p[6]) = (a, b6);
                    if vectors {
                        // One color per arrow: shafts don't blend toward the next arrow, and
                        // heads find their arrow from the vertex index.
                        u.p[5][1] = 1.0;
                        u.p[1][1] = scene::head_verts(m.dims) as f32;
                    }
                }
                b.style(&self.gpu, &u);
            }
            let Some(g) = &mut e.grid else { continue };
            let fade = if !dim {
                1.0
            } else if d3 {
                0.22
            } else {
                0.3
            };
            let mut u = DrawUniform {
                color: [1.0, 1.0, 1.0, fade],
                p: [[0.0; 4]; 7],
                lv: [[0.0; 4]; 4],
                ids: [i as u32 + 1, 0, 0, 0],
            };
            let levels: Vec<f32> = s
                .contours
                .iter()
                .filter(|v| v.is_finite())
                .take(16)
                .map(|&v| v as f32)
                .collect();
            for (k, v) in levels.iter().enumerate() {
                u.lv[k / 4][k % 4] = *v;
            }
            u.ids[1] = levels.len() as u32;
            let axis = |k: usize| {
                let a = sp.ax[k];
                let span = a.e1 - a.e0;
                [
                    a.e0 as f32,
                    (1.0 / if span == 0.0 { 1.0 } else { span }) as f32,
                    (a.scale == crate::math::Scale::Log) as u8 as f32,
                    a.half as f32,
                ]
            };
            (u.p[1], u.p[2], u.p[3]) = (axis(0), axis(1), axis(2));
            let row = colormap::row(s.colormap.as_deref()) as f32;
            let (clo, chi) = color_range(Some(s), g.lo, g.hi);
            let (wx0, wx1) = (sp.ax[0].world(s.x[0]), sp.ax[0].world(s.x[1]));
            let (wy0, wy1) = (sp.ax[1].world(s.y[0]), sp.ax[1].world(s.y[1]));
            let drawable = [wx0, wx1, wy0, wy1].iter().all(|v| v.is_finite());
            if s.kind == Kind::Surface && d3 {
                let stride = if self.coarse { lod_stride(g.nx, g.ny) } else { 1 };
                let (cx, cy) = ((g.nx.max(2) - 1) as f64, (g.ny.max(2) - 1) as f64);
                u.p[0] = [
                    s.x[0] as f32,
                    ((s.x[1] - s.x[0]) / cx) as f32,
                    s.y[0] as f32,
                    ((s.y[1] - s.y[0]) / cy) as f32,
                ];
                u.p[4] = [g.nx as f32, g.ny as f32, stride as f32, row];
                u.p[5] = [clo, chi, hot as u8 as f32, 0.0];
                u.p[6] = [
                    wx0 as f32,
                    ((wx1 - wx0) / cx) as f32,
                    wy0 as f32,
                    ((wy1 - wy0) / cy) as f32,
                ];
                g.batch.pipe = Pipe::Surface;
                let cols = (g.nx - 1).div_ceil(stride) + 1;
                let rows = (g.ny - 1).div_ceil(stride) + 1;
                g.batch.count = if drawable && g.nx > 1 && g.ny > 1 { cols * 2 } else { 0 };
                g.batch.strips = rows - 1;
            } else {
                let smooth = self.smooth_grids || g.nx as u64 * g.ny as u64 >= 40_000;
                u.p[0] = [s.x[0] as f32, s.x[1] as f32, s.y[0] as f32, s.y[1] as f32];
                u.p[4] = [g.nx as f32, g.ny as f32, smooth as u8 as f32, row];
                u.p[5] = [
                    clo,
                    chi,
                    hot as u8 as f32,
                    if d3 { (-HALF[2] + 0.002) as f32 } else { 0.0 },
                ];
                u.p[6] = [wx0 as f32, wx1 as f32, wy0 as f32, wy1 as f32];
                g.batch.pipe = Pipe::Heatmap;
                g.batch.count = if drawable { 4 } else { 0 };
            }
            g.batch.style(&self.gpu, &u);
        }
    }

    fn view_proj(&self) -> DMat4 {
        if self.meta.dims == 3 {
            return self.nav.view_proj(self.aspect());
        }
        let mut v = self.meta.space().window_world(&self.win);
        if self.meta.reverse.x {
            v.swap(0, 1);
        }
        if self.meta.reverse.y {
            v.swap(2, 3);
        }
        let (sx, sy) = (v[1] - v[0], v[3] - v[2]);
        DMat4::from_cols(
            DVec4::new(2.0 / sx, 0.0, 0.0, 0.0),
            DVec4::new(0.0, 2.0 / sy, 0.0, 0.0),
            DVec4::ZERO,
            DVec4::new(-(v[1] + v[0]) / sx, -(v[3] + v[2]) / sy, 0.5, 1.0),
        )
    }

    /// The pass viewport in device pixels: the whole target in 3D, the data area in 2D.
    fn viewport(&self) -> [f32; 4] {
        let (pw, ph) = self.size_px();
        match (&self.layout, self.meta.dims) {
            (Some(l), 2) => {
                let d = self.dpr;
                let x0 = (l.rect.x * d).round().clamp(0.0, pw as f64 - 1.0);
                let y0 = (l.rect.y * d).round().clamp(0.0, ph as f64 - 1.0);
                let x1 = ((l.rect.x + l.rect.w) * d).round().clamp(x0 + 1.0, pw as f64);
                let y1 = ((l.rect.y + l.rect.h) * d).round().clamp(y0 + 1.0, ph as f64);
                [x0 as f32, y0 as f32, (x1 - x0) as f32, (y1 - y0) as f32]
            }
            _ => [0.0, 0.0, pw as f32, ph as f32],
        }
    }

    fn write_globals(&self) {
        let vp = self.view_proj().as_mat4();
        let v = self.viewport();
        let (right, up, back, eye, ortho) = if self.meta.dims == 3 {
            let b = self.nav.basis();
            (b.right, b.up, b.back, self.nav.eye(), self.nav.ortho)
        } else {
            (
                glam::DVec3::X,
                glam::DVec3::Y,
                glam::DVec3::Z,
                glam::DVec3::Z * 10.0,
                true,
            )
        };
        let f = |d: glam::DVec3, w: f32| [d.x as f32, d.y as f32, d.z as f32, w];
        let lk = &self.look;
        let (az, el) = (lk.light.azimuth.to_radians(), lk.light.elevation.to_radians());
        // A studio key that follows the camera: azimuth from the view axis toward the right.
        let key = (back * (el.cos() * az.cos()) + right * (el.cos() * az.sin()) + up * el.sin()).normalize();
        let c = |x: f64| x.clamp(0.0, 1.0) as f32;
        let mut g = Globals {
            view_proj: vp.to_cols_array_2d(),
            cam_right: f(right, 0.0),
            cam_up: f(up, 0.0),
            cam_back: f(back, ortho as u8 as f32),
            eye: f(eye, 1.0),
            viewport: [v[2], v[3], self.dpr as f32, 0.0],
            misc: [
                colormap::LUT_H as f32,
                self.wire as u8 as f32,
                self.contours as f32,
                0.0,
            ],
            light: [
                lk.light.intensity.clamp(0.0, 4.0) as f32,
                c(lk.light.softness),
                lk.light.ambient.clamp(0.0, 2.0) as f32,
                0.0,
            ],
            key: f(key, 0.0),
            room: [self.dark_room() as u8 as f32, 0.0, 0.0, 0.0],
            mat: [
                c(lk.material.shine),
                c(lk.material.metal),
                lk.material.glow.clamp(0.0, 2.0) as f32,
                c(lk.material.glass),
            ],
        };
        self.gpu
            .queue
            .write_buffer(&self.globals.buf, 0, bytemuck::bytes_of(&g));
        g.viewport[3] = PICK_PAD;
        g.misc[3] = 1.0;
        self.gpu
            .queue
            .write_buffer(&self.globals_id.buf, 0, bytemuck::bytes_of(&g));
    }

    /// Brings buffers, uniforms and layout up to date with the scene and view.
    pub fn prepare(&mut self) {
        self.ensure_layout();
        self.repack();
        self.restyle();
        self.write_globals();
    }

    /// Batches in draw order; `frame` adds the grid and box.
    /// A dark background turns on the dim room: low fill, colored rims.
    fn dark_room(&self) -> bool {
        let c = scene::rgb(&self.meta.theme.bg);
        0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] < 0.3
    }

    /// True for marks the look shades: surfaces, solid meshes and arrow heads, 3D sphere points.
    fn lit(&self, role: Option<Role>) -> bool {
        self.meta.dims == 3 && matches!(role, None | Some(Role::Solid) | Some(Role::Points { .. }))
    }

    /// Draw order, with whether each batch draws as glass.
    fn draw_list(&self, frame: bool) -> Vec<(&Batch, bool)> {
        let glass = frame && self.meta.dims == 3 && self.look.is_glass();
        let mut out: Vec<(&Batch, bool)> = Vec::new();
        if frame && (self.show_box || self.meta.dims == 2) {
            out.extend(self.frame.iter().map(|(_, b)| (b, false)));
        }
        let visible: Vec<usize> = (0..self.entries.len()).filter(|&i| !self.meta.is_hidden(i)).collect();
        if self.meta.dims == 2 {
            out.extend(
                visible
                    .iter()
                    .filter_map(|&i| self.entries[i].grid.as_ref().map(|g| (&g.batch, false))),
            );
            for &i in &visible {
                let mut b: Vec<&(Role, Batch)> = self.entries[i].batches.iter().collect();
                // Washes go under a 2D series' own strokes.
                b.sort_by_key(|(r, _)| {
                    if matches!(r, Role::Wash { .. }) {
                        0
                    } else {
                        layer(*r) + 1
                    }
                });
                out.extend(b.into_iter().map(|(_, b)| (b, false)));
            }
            return out;
        }
        // Glass: everything opaque first, then the lit marks far to near, depth writes off.
        let skip = |r: Option<Role>| glass && self.lit(r);
        // 3D: solid things first, see-through ones after, so blending has something behind it.
        for dim in [false, true] {
            let group: Vec<usize> = visible.iter().copied().filter(|&i| self.dimmed(i) == dim).collect();
            for &i in &group {
                if let Some(g) = &self.entries[i].grid
                    && !skip(None)
                {
                    out.push((&g.batch, false));
                }
            }
            for l in 0..3u8 {
                for &i in &group {
                    out.extend(
                        self.entries[i]
                            .batches
                            .iter()
                            .filter(|(r, _)| layer(*r) == l && !skip(Some(*r)))
                            .map(|(_, b)| (b, false)),
                    );
                }
            }
        }
        if glass {
            let eye = self.nav.eye();
            let mut order: Vec<(f64, usize)> = visible
                .iter()
                .map(|&i| {
                    let c = self.entries[i]
                        .bounds
                        .or_else(|| self.grid_bounds(i))
                        .map(|(c, _)| glam::DVec3::from(c))
                        .unwrap_or(glam::DVec3::ZERO);
                    (-(c - eye).length_squared(), i)
                })
                .collect();
            order.sort_by(|a, b| a.0.total_cmp(&b.0));
            for (_, i) in order {
                let e = &self.entries[i];
                if let Some(g) = &e.grid {
                    out.push((&g.batch, true));
                }
                for l in 0..3u8 {
                    out.extend(
                        e.batches
                            .iter()
                            .filter(|(r, _)| layer(*r) == l && self.lit(Some(*r)))
                            .map(|(_, b)| (b, true)),
                    );
                }
            }
        }
        for &i in &visible {
            out.extend(
                self.entries[i]
                    .batches
                    .iter()
                    .filter(|(r, _)| layer(*r) == 3)
                    .map(|(_, b)| (b, false)),
            );
        }
        out
    }

    fn encode(
        &self,
        enc: &mut wgpu::CommandEncoder,
        t: &Targets,
        resolve: &wgpu::TextureView,
        pipes: &Pipelines,
        id: bool,
    ) {
        let c = if id { [0.0; 4] } else { self.clear };
        let ops = wgpu::Operations {
            load: wgpu::LoadOp::Clear(wgpu::Color {
                r: c[0],
                g: c[1],
                b: c[2],
                a: c[3],
            }),
            store: if t.color.is_some() {
                wgpu::StoreOp::Discard
            } else {
                wgpu::StoreOp::Store
            },
        };
        let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
            label: Some(if id { "ids" } else { "plot" }),
            color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                view: t.color.as_ref().unwrap_or(resolve),
                depth_slice: None,
                resolve_target: t.color.as_ref().map(|_| resolve),
                ops,
            })],
            depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment {
                view: &t.depth,
                depth_ops: Some(wgpu::Operations {
                    load: wgpu::LoadOp::Clear(1.0),
                    store: wgpu::StoreOp::Discard,
                }),
                stencil_ops: None,
            }),
            timestamp_writes: None,
            occlusion_query_set: None,
            multiview_mask: None,
        });
        let v = self.viewport();
        pass.set_viewport(v[0], v[1], v[2], v[3], 0.0, 1.0);
        pass.set_scissor_rect(v[0] as u32, v[1] as u32, v[2] as u32, v[3] as u32);
        pass.set_bind_group(0, if id { &self.globals_id.bind } else { &self.globals.bind }, &[]);
        for (b, glass) in self.draw_list(!id) {
            b.draw(&mut pass, pipes, glass);
        }
    }

    /// Draws the scene into `target` (a single-sample view of `format`), through 4x MSAA unless
    /// antialiasing is off.
    pub fn render(&mut self, target: &wgpu::TextureView, format: wgpu::TextureFormat) {
        self.prepare();
        let (w, h) = self.size_px();
        let samples = if self.quality.aa { SAMPLES } else { 1 };
        if !self.targets.as_ref().is_some_and(|t| t.matches(w, h, format, samples)) {
            self.targets = Some(Targets::new(&self.gpu, w, h, format, samples));
        }
        let pipes = self.gpu.pipelines(format, samples, false);
        let mut enc = self.gpu.device.create_command_encoder(&Default::default());
        self.encode(&mut enc, self.targets.as_ref().unwrap(), target, &pipes, false);
        self.gpu.queue.submit([enc.finish()]);
    }

    /// Renders the current view off screen and starts reading it back as RGBA8.
    pub fn snapshot(&mut self) -> Readback {
        let (w, h) = self.size_px();
        let tex = readable_texture(&self.gpu, w, h, SNAPSHOT_FORMAT);
        let view = tex.create_view(&Default::default());
        self.render(&view, SNAPSHOT_FORMAT);
        let mut enc = self.gpu.device.create_command_encoder(&Default::default());
        let rb = Readback::copy(&self.gpu, &mut enc, &tex, 0, 0, w, h);
        self.gpu.queue.submit([enc.finish()]);
        rb
    }

    /// Starts a pick at a CSS-pixel position: draws element ids if the scene or view changed,
    /// then reads the few pixels around the cursor. Decode the result with `decode_pick`.
    pub fn pick(&mut self, x: f64, y: f64) -> Option<Readback> {
        let (w, h) = self.size_px();
        let (px, py) = ((x * self.dpr).floor(), (y * self.dpr).floor());
        if px < 0.0 || py < 0.0 || px >= w as f64 || py >= h as f64 {
            return None;
        }
        self.prepare();
        if !self.id.as_ref().is_some_and(|(t, _)| t.matches(w, h, ID_FORMAT, 1)) {
            self.id = Some((
                Targets::new(&self.gpu, w, h, ID_FORMAT, 1),
                readable_texture(&self.gpu, w, h, ID_FORMAT),
            ));
            self.id_stale = true;
        }
        let mut enc = self.gpu.device.create_command_encoder(&Default::default());
        let (targets, tex) = self.id.as_ref().unwrap();
        if self.id_stale {
            let pipes = self.gpu.pipelines(ID_FORMAT, 1, true);
            let view = tex.create_view(&Default::default());
            self.encode(&mut enc, targets, &view, &pipes, true);
        }
        let half = PICK_BOX / 2;
        let x0 = (px as u32).saturating_sub(half).min(w.saturating_sub(PICK_BOX));
        let y0 = (py as u32).saturating_sub(half).min(h.saturating_sub(PICK_BOX));
        let rb = Readback::copy(&self.gpu, &mut enc, tex, x0, y0, PICK_BOX.min(w), PICK_BOX.min(h));
        self.gpu.queue.submit([enc.finish()]);
        self.id_stale = false;
        Some(rb)
    }

    /// Frees the big render targets of a viewport that is off screen.
    pub fn suspend(&mut self) {
        self.targets = None;
        self.id = None;
        self.id_stale = true;
    }
}

fn color_range(s: Option<&SeriesMeta>, lo: f32, hi: f32) -> (f32, f32) {
    let div = s.is_some_and(|s| colormap::diverging(colormap::row(s.colormap.as_deref())));
    fixed_or(s.and_then(|s| s.range), lo, hi, div)
}

/// A fixed range when it is usable, else the data's; diverging maps keep zero in the middle.
fn fixed_or(fixed: Option<[f64; 2]>, lo: f32, hi: f32, diverging: bool) -> (f32, f32) {
    match fixed {
        Some([a, b]) if a.is_finite() && b.is_finite() && a != b => (a.min(b) as f32, a.max(b) as f32),
        _ if diverging => {
            let m = lo.abs().max(hi.abs()).max(1e-30);
            (-m, m)
        }
        _ => (lo, hi),
    }
}

fn bits_eq(a: &[f64], b: &[f64]) -> bool {
    bytemuck::cast_slice::<f64, u8>(a) == bytemuck::cast_slice::<f64, u8>(b)
}

/// The hit nearest the middle of a pick readback: (series index, element index).
pub fn decode_pick(rgba: &[u8], w: u32, h: u32) -> Option<(u32, u32)> {
    let (cx, cy) = (w as i32 / 2, h as i32 / 2);
    let mut best: Option<(i32, u32, u32)> = None;
    for j in 0..h as i32 {
        for i in 0..w as i32 {
            let p = &rgba[((j * w as i32 + i) * 4) as usize..][..4];
            if p[0] == 0 {
                continue;
            }
            let d = (i - cx).pow(2) + (j - cy).pow(2);
            if best.is_none_or(|b| d < b.0) {
                best = Some((
                    d,
                    p[0] as u32 - 1,
                    p[1] as u32 | (p[2] as u32) << 8 | (p[3] as u32) << 16,
                ));
            }
        }
    }
    best.map(|b| (b.1, b.2))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_fixed_range_overrides_the_data_range() {
        let mut s = SeriesMeta::default();
        assert_eq!(color_range(Some(&s), -1.0, 3.0), (-1.0, 3.0));
        s.range = Some([2.0, -2.0]);
        assert_eq!(color_range(Some(&s), -1.0, 3.0), (-2.0, 2.0));
        s.range = Some([1.0, 1.0]);
        assert_eq!(color_range(Some(&s), -1.0, 3.0), (-1.0, 3.0));
    }

    #[test]
    fn a_diverging_map_without_a_fixed_range_keeps_zero_in_the_middle() {
        let s = SeriesMeta {
            colormap: Some("magenta-green".into()),
            ..SeriesMeta::default()
        };
        assert_eq!(color_range(Some(&s), -0.5, 2.0), (-2.0, 2.0));
        assert_eq!(fixed_or(None, -0.5, 2.0, false), (-0.5, 2.0));
    }

    #[test]
    fn pick_decodes_the_hit_nearest_the_cursor() {
        let mut px = vec![0u8; 9 * 9 * 4];
        let mut put = |x: usize, y: usize, series: u8, element: u32| {
            let k = (y * 9 + x) * 4;
            px[k] = series + 1;
            px[k + 1] = element as u8;
            px[k + 2] = (element >> 8) as u8;
            px[k + 3] = (element >> 16) as u8;
        };
        put(0, 0, 2, 5);
        put(5, 4, 1, 70_000);
        assert_eq!(decode_pick(&px, 9, 9), Some((1, 70_000)));
        assert_eq!(decode_pick(&[0u8; 9 * 9 * 4], 9, 9), None);
    }

    #[test]
    fn styles_follow_role_dims_and_hover() {
        let th = Theme::default();
        let (p, u) = style(Role::Line { dashed: true }, 2, [1.0, 0.0, 0.0], &th, false, false);
        assert_eq!(p, Pipe::Line);
        assert_eq!(u.p[0], [2.0, 6.0, 4.0, 0.0]);
        assert_eq!(u.color, [1.0, 0.0, 0.0, 1.0]);
        // Hover thickens, another series' hover fades.
        assert_eq!(
            style(Role::Line { dashed: false }, 2, [0.0; 3], &th, true, false).1.p[0][0],
            2.75
        );
        assert_eq!(
            style(Role::Line { dashed: false }, 3, [0.0; 3], &th, false, true)
                .1
                .color[3],
            0.22
        );
        // 3D points are world sized and lit; 2D ones are pixel sized, measured ones outlined.
        let p3 = style(
            Role::Points {
                size: 4.0,
                measured: false,
            },
            3,
            [0.0; 3],
            &th,
            false,
            false,
        )
        .1;
        assert_eq!((p3.p[0][0], p3.p[0][3]), (0.03, 1.0));
        let p2 = style(
            Role::Points {
                size: 4.0,
                measured: true,
            },
            2,
            [0.0; 3],
            &th,
            false,
            false,
        )
        .1;
        assert_eq!((p2.p[0][1], p2.p[0][2], p2.p[1][3]), (4.0, 1.0, 1.0));
        assert_eq!(
            style(Role::Wash { alpha: 0.1 }, 3, [0.0; 3], &th, false, false).1.color[3],
            0.1
        );
    }

    #[test]
    fn fills_draw_before_marks_before_lines_before_washes() {
        let order = [
            Role::Solid,
            Role::Points {
                size: 1.0,
                measured: false,
            },
            Role::Line { dashed: false },
            Role::Wash { alpha: 0.1 },
        ];
        let l: Vec<u8> = order.iter().map(|r| layer(*r)).collect();
        assert!(l.windows(2).all(|w| w[0] < w[1]), "{l:?}");
    }
}

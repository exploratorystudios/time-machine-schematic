//! Blender-style turntable navigation (Z up) and the 2D pan/zoom window. Pure math: no GPU.

use glam::{DMat4, DVec3, DVec4, Mat4};

pub const FOV_DEG: f64 = 35.0;
const HALF_PI: f64 = std::f64::consts::FRAC_PI_2;
/// Radians of orbit per pixel of drag.
pub const ORBIT_SPEED: f64 = 0.008;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum View {
    User,
    Front,
    Back,
    Right,
    Left,
    Top,
    Bottom,
}

impl View {
    pub fn index(self) -> u8 {
        self as u8
    }
    pub fn from_index(i: u8) -> View {
        [
            View::User,
            View::Front,
            View::Back,
            View::Right,
            View::Left,
            View::Top,
            View::Bottom,
        ]
        .get(i as usize)
        .copied()
        .unwrap_or(View::User)
    }
    pub fn parse(s: &str) -> View {
        match s {
            "front" => View::Front,
            "back" => View::Back,
            "right" => View::Right,
            "left" => View::Left,
            "top" => View::Top,
            "bottom" => View::Bottom,
            _ => View::User,
        }
    }
    /// (yaw, pitch) of a named view.
    pub fn angles(self) -> Option<(f64, f64)> {
        Some(match self {
            View::User => return None,
            View::Front => (-HALF_PI, 0.0),
            View::Back => (HALF_PI, 0.0),
            View::Right => (0.0, 0.0),
            View::Left => (std::f64::consts::PI, 0.0),
            View::Top => (-HALF_PI, HALF_PI),
            View::Bottom => (-HALF_PI, -HALF_PI),
        })
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Nav {
    pub target: [f64; 3],
    /// Radians around world Z; 0 looks from +X, -π/2 from -Y (Blender's Front).
    pub yaw: f64,
    /// Radians above the XY plane, clamped to ±π/2.
    pub pitch: f64,
    pub dist: f64,
    pub ortho: bool,
    /// Ortho was switched on by a numpad view, so the next orbit returns to perspective.
    pub auto_ortho: bool,
    pub view: View,
}

pub struct Basis {
    pub right: DVec3,
    pub up: DVec3,
    pub back: DVec3,
}

/// Camera distance that fits a sphere of `radius`, by the narrower of the two fields of view.
pub fn fit_dist(radius: f64, aspect: f64) -> f64 {
    let v = (FOV_DEG / 2.0).to_radians();
    let half = if aspect < 1.0 { (v.tan() * aspect).atan() } else { v };
    radius / half.sin() * 1.02
}

impl Nav {
    pub fn home(radius: f64, aspect: f64) -> Nav {
        Nav {
            target: [0.0; 3],
            yaw: -HALF_PI + 0.65,
            pitch: 0.42,
            dist: fit_dist(radius, aspect),
            ortho: false,
            auto_ortho: false,
            view: View::User,
        }
    }

    /// Unit vector from the target toward the camera.
    pub fn eye_dir(&self) -> DVec3 {
        let c = self.pitch.cos();
        DVec3::new(c * self.yaw.cos(), c * self.yaw.sin(), self.pitch.sin())
    }

    /// Right, up and back (toward the camera). Well defined at the poles.
    pub fn basis(&self) -> Basis {
        let back = self.eye_dir();
        let right = DVec3::new(-self.yaw.sin(), self.yaw.cos(), 0.0);
        Basis {
            right,
            up: back.cross(right),
            back,
        }
    }

    pub fn eye(&self) -> DVec3 {
        DVec3::from(self.target) + self.eye_dir() * self.dist
    }

    /// World height visible at the target plane: perspective and ortho frame the same.
    pub fn frustum_height(&self) -> f64 {
        2.0 * self.dist * (FOV_DEG / 2.0).to_radians().tan()
    }

    pub fn orbit(&self, dx: f64, dy: f64) -> Nav {
        Nav {
            yaw: self.yaw - dx * ORBIT_SPEED,
            pitch: (self.pitch + dy * ORBIT_SPEED).clamp(-HALF_PI, HALF_PI),
            ortho: if self.auto_ortho { false } else { self.ortho },
            auto_ortho: false,
            view: View::User,
            ..*self
        }
    }

    /// Pan by screen pixels (`h` = viewport height in px).
    pub fn pan(&self, dx: f64, dy: f64, h: f64) -> Nav {
        let k = self.frustum_height() / h.max(1.0);
        let b = self.basis();
        let t = DVec3::from(self.target) - (b.right * dx - b.up * dy) * k;
        Nav {
            target: t.into(),
            ..*self
        }
    }

    /// Zoom by `factor` (<1 zooms in) about the point under the cursor on the target plane, in
    /// normalized device coords: a homothety centered there, so that point stays put.
    pub fn zoom_at(&self, factor: f64, ndc_x: f64, ndc_y: f64, aspect: f64) -> Nav {
        let f = factor.clamp(0.05, 20.0);
        let hh = self.frustum_height() / 2.0;
        let b = self.basis();
        let t = DVec3::from(self.target);
        let p = t + b.right * (ndc_x * hh * aspect) + b.up * (ndc_y * hh);
        let dist = (self.dist * f).clamp(1e-4, 1e4);
        let g = dist / self.dist;
        Nav {
            dist,
            target: (p + (t - p) * g).into(),
            ..*self
        }
    }

    pub fn snap(&self, v: View) -> Nav {
        let Some((yaw, pitch)) = v.angles() else { return *self };
        Nav {
            yaw,
            pitch,
            view: v,
            ortho: true,
            auto_ortho: if !self.ortho { true } else { self.auto_ortho },
            ..*self
        }
    }

    pub fn toggle_ortho(&self) -> Nav {
        Nav {
            ortho: !self.ortho,
            auto_ortho: false,
            ..*self
        }
    }

    pub fn frame(&self, center: [f64; 3], radius: f64, aspect: f64) -> Nav {
        Nav {
            target: center,
            dist: fit_dist(radius, aspect),
            ..*self
        }
    }

    /// Numpad (and top-row digits, Blender's Emulate Numpad) to a nav change.
    pub fn key(&self, code: &str, ctrl: bool) -> Option<KeyAction> {
        let k = code
            .strip_prefix("Numpad")
            .or_else(|| code.strip_prefix("Digit"))
            .unwrap_or(code);
        let step = std::f64::consts::PI / 12.0;
        Some(KeyAction::Nav(match k {
            "1" => self.snap(if ctrl { View::Back } else { View::Front }),
            "3" => self.snap(if ctrl { View::Left } else { View::Right }),
            "7" => self.snap(if ctrl { View::Bottom } else { View::Top }),
            "5" => self.toggle_ortho(),
            "4" => Nav {
                yaw: self.yaw + step,
                ..self.orbit(0.0, 0.0)
            },
            "6" => Nav {
                yaw: self.yaw - step,
                ..self.orbit(0.0, 0.0)
            },
            "8" => self.orbit(0.0, step / ORBIT_SPEED),
            "2" => self.orbit(0.0, -step / ORBIT_SPEED),
            "9" => Nav {
                yaw: self.yaw + std::f64::consts::PI,
                view: View::User,
                ..*self
            },
            "Decimal" | "Period" => return Some(KeyAction::FrameSelected),
            "Home" => return Some(KeyAction::FrameAll),
            _ => return None,
        }))
    }

    pub fn view_matrix(&self) -> DMat4 {
        let b = self.basis();
        let e = self.eye();
        DMat4::from_cols(
            DVec4::new(b.right.x, b.up.x, b.back.x, 0.0),
            DVec4::new(b.right.y, b.up.y, b.back.y, 0.0),
            DVec4::new(b.right.z, b.up.z, b.back.z, 0.0),
            DVec4::new(-b.right.dot(e), -b.up.dot(e), -b.back.dot(e), 1.0),
        )
    }

    /// Right-handed, depth 0..1 (wgpu clip space).
    pub fn proj_matrix(&self, aspect: f64) -> DMat4 {
        if self.ortho {
            let hh = self.frustum_height() / 2.0;
            let (r, t) = (hh * aspect, hh);
            let (n, f) = (-self.dist * 4.0 - 20.0, self.dist * 4.0 + 20.0);
            DMat4::from_cols(
                DVec4::new(1.0 / r, 0.0, 0.0, 0.0),
                DVec4::new(0.0, 1.0 / t, 0.0, 0.0),
                DVec4::new(0.0, 0.0, -1.0 / (f - n), 0.0),
                DVec4::new(0.0, 0.0, -n / (f - n), 1.0),
            )
        } else {
            let (n, f) = ((self.dist * 0.01).max(0.001), self.dist * 20.0 + 20.0);
            let k = 1.0 / (FOV_DEG.to_radians() / 2.0).tan();
            DMat4::from_cols(
                DVec4::new(k / aspect, 0.0, 0.0, 0.0),
                DVec4::new(0.0, k, 0.0, 0.0),
                DVec4::new(0.0, 0.0, f / (n - f), -1.0),
                DVec4::new(0.0, 0.0, n * f / (n - f), 0.0),
            )
        }
    }

    pub fn view_proj(&self, aspect: f64) -> DMat4 {
        self.proj_matrix(aspect) * self.view_matrix()
    }

    /// Flat form for the bridge: target xyz, yaw, pitch, dist, ortho, autoOrtho, view index.
    pub fn to_array(&self) -> [f64; 9] {
        [
            self.target[0],
            self.target[1],
            self.target[2],
            self.yaw,
            self.pitch,
            self.dist,
            self.ortho as u8 as f64,
            self.auto_ortho as u8 as f64,
            self.view.index() as f64,
        ]
    }

    pub fn from_array(a: &[f64]) -> Option<Nav> {
        if a.len() < 9 || a[..6].iter().any(|v| !v.is_finite()) || a[5] <= 0.0 {
            return None;
        }
        Some(Nav {
            target: [a[0], a[1], a[2]],
            yaw: a[3],
            pitch: a[4].clamp(-HALF_PI, HALF_PI),
            dist: a[5],
            ortho: a[6] != 0.0,
            auto_ortho: a[7] != 0.0,
            view: View::from_index(a[8] as u8),
        })
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum KeyAction {
    Nav(Nav),
    FrameAll,
    FrameSelected,
}

/// Screen position (px, top-left origin) and clip-space depth of a world point.
pub fn project(vp: &DMat4, p: DVec3, w: f64, h: f64) -> [f64; 3] {
    let c = *vp * p.extend(1.0);
    let iw = if c.w.abs() > 1e-12 { 1.0 / c.w } else { 0.0 };
    [(c.x * iw * 0.5 + 0.5) * w, (-c.y * iw * 0.5 + 0.5) * h, c.z * iw]
}

pub fn to_f32(m: &DMat4) -> Mat4 {
    m.as_mat4()
}

fn smooth(t: f64) -> f64 {
    let t = t.clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

/// A timed move from one view to another (Blender's Smooth View).
#[derive(Clone, Copy, Debug)]
pub struct NavAnim {
    pub from: Nav,
    pub to: Nav,
    pub t0: f64,
    pub dur: f64,
}

impl NavAnim {
    /// The view at time `now` (ms) and whether the move has finished.
    pub fn at(&self, now: f64) -> (Nav, bool) {
        let raw = if self.dur <= 0.0 {
            1.0
        } else {
            (now - self.t0) / self.dur
        };
        if raw >= 1.0 {
            return (self.to, true);
        }
        let k = smooth(raw);
        let (a, b) = (self.from, self.to);
        // Shortest way round for yaw.
        let tau = std::f64::consts::TAU;
        let dyaw = (b.yaw - a.yaw + std::f64::consts::PI).rem_euclid(tau) - std::f64::consts::PI;
        let lerp = |x: f64, y: f64| x + (y - x) * k;
        let nav = Nav {
            target: [
                lerp(a.target[0], b.target[0]),
                lerp(a.target[1], b.target[1]),
                lerp(a.target[2], b.target[2]),
            ],
            yaw: a.yaw + dyaw * k,
            pitch: lerp(a.pitch, b.pitch),
            dist: (lerp(a.dist.ln(), b.dist.ln())).exp(),
            // Leaving ortho happens at once, entering it at the end, so the turn reads in perspective.
            ortho: a.ortho && b.ortho,
            auto_ortho: b.auto_ortho,
            view: View::User,
        };
        (nav, false)
    }
}

/// The visible 2D window in working space (log10 on log axes).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Window2D {
    pub x: [f64; 2],
    pub y: [f64; 2],
}

impl Window2D {
    /// Pan by pixels inside a plot rect of `w` x `h` px.
    pub fn pan(&self, dx: f64, dy: f64, w: f64, h: f64) -> Window2D {
        let kx = (self.x[1] - self.x[0]) / w.max(1.0);
        let ky = (self.y[1] - self.y[0]) / h.max(1.0);
        Window2D {
            x: [self.x[0] - dx * kx, self.x[1] - dx * kx],
            y: [self.y[0] + dy * ky, self.y[1] + dy * ky],
        }
    }

    /// Zoom by `k` (<1 zooms in) about a working-space point; either axis can be held.
    pub fn zoom(&self, cx: f64, cy: f64, k: f64, zoom_x: bool, zoom_y: bool) -> Window2D {
        let k = k.clamp(1e-3, 1e3);
        let z = |r: [f64; 2], c: f64| {
            let n = [c + (r[0] - c) * k, c + (r[1] - c) * k];
            // Stop before f64 runs out of digits or the window turns inside out.
            if (n[1] - n[0]).abs() < 1e-12 * (c.abs() + 1.0) || !(n[0].is_finite() && n[1].is_finite()) {
                r
            } else {
                n
            }
        };
        Window2D {
            x: if zoom_x { z(self.x, cx) } else { self.x },
            y: if zoom_y { z(self.y, cy) } else { self.y },
        }
    }

    pub fn lerp(&self, to: &Window2D, k: f64) -> Window2D {
        let l = |a: f64, b: f64| a + (b - a) * k;
        Window2D {
            x: [l(self.x[0], to.x[0]), l(self.x[1], to.x[1])],
            y: [l(self.y[0], to.y[0]), l(self.y[1], to.y[1])],
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn nav() -> Nav {
        Nav::home(1.6, 1.5)
    }
    fn close(a: f64, b: f64) -> bool {
        (a - b).abs() < 1e-9
    }

    #[test]
    fn basis_is_orthonormal_even_at_the_poles() {
        for pitch in [0.0, 0.42, HALF_PI, -HALF_PI] {
            let b = Nav { pitch, ..nav() }.basis();
            for v in [b.right, b.up, b.back] {
                assert!(close(v.length(), 1.0));
            }
            assert!(close(b.right.dot(b.up), 0.0));
            assert!(close(b.right.dot(b.back), 0.0));
            assert!(close(b.up.dot(b.back), 0.0));
        }
    }

    #[test]
    fn front_view_looks_along_plus_y_with_z_up() {
        let n = nav().snap(View::Front);
        let b = n.basis();
        assert!(close(n.eye_dir().y, -1.0));
        assert!(close(b.up.z, 1.0));
        assert!(close(b.right.x, 1.0));
        assert!(n.ortho && n.auto_ortho && n.view == View::Front);
    }

    #[test]
    fn top_view_keeps_x_to_the_right() {
        let b = nav().snap(View::Top).basis();
        assert!(close(b.right.x, 1.0));
        assert!(close(b.up.y, 1.0));
        assert!(close(b.back.z, 1.0));
    }

    #[test]
    fn orbit_clamps_pitch_and_leaves_auto_ortho() {
        let n = nav().snap(View::Right).orbit(10.0, 1e6);
        assert!(close(n.pitch, HALF_PI));
        assert!(!n.ortho && !n.auto_ortho && n.view == View::User);
        // Ortho chosen by hand survives an orbit.
        assert!(nav().toggle_ortho().orbit(5.0, 5.0).ortho);
    }

    #[test]
    fn pan_moves_the_target_in_the_view_plane() {
        let n = nav();
        let p = n.pan(30.0, -12.0, 600.0);
        let d = DVec3::from(p.target) - DVec3::from(n.target);
        assert!(close(d.dot(n.basis().back), 0.0));
        assert!(d.length() > 0.0);
        assert!(close(p.dist, n.dist));
    }

    #[test]
    fn zoom_keeps_the_cursor_point_fixed() {
        let n = nav();
        let aspect = 1.5;
        let (ndc_x, ndc_y) = (0.4, -0.3);
        let world_under = |m: &Nav| {
            let hh = m.frustum_height() / 2.0;
            let b = m.basis();
            DVec3::from(m.target) + b.right * (ndc_x * hh * aspect) + b.up * (ndc_y * hh)
        };
        let z = n.zoom_at(0.5, ndc_x, ndc_y, aspect);
        assert!(close(z.dist, n.dist * 0.5));
        assert!((world_under(&z) - world_under(&n)).length() < 1e-9);
    }

    #[test]
    fn projection_centers_the_target() {
        for ortho in [false, true] {
            let n = Nav {
                ortho,
                target: [0.3, -0.2, 0.1],
                ..nav()
            };
            let p = project(&n.view_proj(1.5), DVec3::from(n.target), 900.0, 600.0);
            assert!(close(p[0], 450.0) && close(p[1], 300.0), "{p:?}");
            assert!(p[2] > 0.0 && p[2] < 1.0);
        }
    }

    #[test]
    fn perspective_and_ortho_frame_the_same_height() {
        let n = nav();
        let top = DVec3::from(n.target) + n.basis().up * (n.frustum_height() / 2.0);
        for ortho in [false, true] {
            let p = project(&Nav { ortho, ..n }.view_proj(1.0), top, 100.0, 100.0);
            assert!(p[1].abs() < 1e-6, "{p:?}");
        }
    }

    #[test]
    fn fit_uses_the_narrow_side() {
        assert!(fit_dist(1.0, 0.5) > fit_dist(1.0, 1.0));
        assert!(close(fit_dist(1.0, 2.0), fit_dist(1.0, 1.0)));
    }

    #[test]
    fn numpad_keys_map_like_blender() {
        let n = nav();
        let got = |code: &str, ctrl: bool| match n.key(code, ctrl) {
            Some(KeyAction::Nav(m)) => m,
            other => panic!("{other:?}"),
        };
        assert_eq!(got("Numpad1", false).view, View::Front);
        assert_eq!(got("Numpad1", true).view, View::Back);
        assert_eq!(got("Digit3", false).view, View::Right);
        assert_eq!(got("Numpad3", true).view, View::Left);
        assert_eq!(got("Numpad7", false).view, View::Top);
        assert_eq!(got("Numpad7", true).view, View::Bottom);
        assert!(got("Numpad5", false).ortho);
        assert!(close(got("Numpad4", false).yaw - n.yaw, std::f64::consts::PI / 12.0));
        assert!(close(
            got("Numpad8", false).pitch - n.pitch,
            std::f64::consts::PI / 12.0
        ));
        assert_eq!(n.key("NumpadDecimal", false), Some(KeyAction::FrameSelected));
        assert_eq!(n.key("Period", false), Some(KeyAction::FrameSelected));
        assert_eq!(n.key("Home", false), Some(KeyAction::FrameAll));
        assert_eq!(n.key("KeyQ", false), None);
    }

    #[test]
    fn nav_round_trips_through_the_bridge_array() {
        let n = nav().snap(View::Left);
        assert_eq!(Nav::from_array(&n.to_array()), Some(n));
        assert_eq!(Nav::from_array(&[0.0; 4]), None);
    }

    #[test]
    fn smooth_view_takes_the_short_way_and_lands_exactly() {
        let a = Nav { yaw: 3.0, ..nav() };
        let b = Nav { yaw: -3.0, ..nav() }.snap(View::Top);
        let anim = NavAnim {
            from: a,
            to: b,
            t0: 0.0,
            dur: 200.0,
        };
        let (mid, done) = anim.at(100.0);
        assert!(!done && !mid.ortho);
        // Front's yaw is -π/2; from 3.0 the short way is increasing through π.
        assert!(mid.yaw > 3.0, "{}", mid.yaw);
        let (end, done) = anim.at(200.0);
        assert!(done);
        assert_eq!(end, b);
    }

    #[test]
    fn window_zoom_keeps_the_anchor_and_pan_is_linear() {
        let w = Window2D {
            x: [0.0, 10.0],
            y: [-1.0, 1.0],
        };
        let z = w.zoom(2.0, 0.5, 0.5, true, true);
        assert!(close(z.x[0], 1.0) && close(z.x[1], 6.0));
        // The anchor keeps its relative position.
        assert!(close((2.0 - z.x[0]) / (z.x[1] - z.x[0]), 0.2));
        let only_y = w.zoom(2.0, 0.0, 0.5, false, true);
        assert_eq!(only_y.x, w.x);
        let p = w.pan(100.0, 50.0, 1000.0, 500.0);
        assert!(close(p.x[0], -1.0) && close(p.y[0], -0.8));
    }

    #[test]
    fn window_zoom_stops_before_collapsing() {
        let mut w = Window2D {
            x: [1.0, 2.0],
            y: [1.0, 2.0],
        };
        for _ in 0..200 {
            w = w.zoom(1.5, 1.5, 0.01, true, true);
        }
        assert!(w.x[1] > w.x[0] && w.y[1] > w.y[0]);
    }
}

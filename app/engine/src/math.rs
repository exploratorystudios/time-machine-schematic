//! Axis scales, tick layout and number formatting. The same rules as `src/plot/scale.ts`, which
//! still lays out the vector (SVG/PDF) exports; `tests` pin the two together on shared cases.

#[derive(Clone, Copy, Debug, PartialEq, Eq, Default)]
pub enum Scale {
    #[default]
    Linear,
    Log,
}

impl Scale {
    pub fn parse(s: Option<&str>) -> Self {
        if s == Some("log") { Scale::Log } else { Scale::Linear }
    }
    /// Data value to the axis' working space (log10 on log axes; non-positive goes NaN there).
    pub fn fwd(self, v: f64) -> f64 {
        match self {
            Scale::Linear => v,
            Scale::Log => {
                if v > 0.0 {
                    v.log10()
                } else {
                    f64::NAN
                }
            }
        }
    }
    pub fn inv(self, w: f64) -> f64 {
        match self {
            Scale::Linear => w,
            Scale::Log => 10f64.powf(w),
        }
    }
}

#[derive(Clone, Debug, PartialEq)]
pub struct Tick {
    /// Position in working space.
    pub w: f64,
    pub value: f64,
    pub label: String,
    /// Log decades: "10" with this exponent, drawn raised.
    pub sup: Option<String>,
    pub minor: bool,
}

fn nice_step(span: f64, target: usize) -> f64 {
    let raw = span / target.max(1) as f64;
    let mag = 10f64.powf(raw.log10().floor());
    let n = raw / mag;
    (if n < 1.5 {
        1.0
    } else if n < 3.0 {
        2.0
    } else if n < 7.0 {
        5.0
    } else {
        10.0
    }) * mag
}

pub fn to_sup(s: &str) -> String {
    s.chars()
        .map(|c| match c {
            '-' => '⁻',
            '0' => '⁰',
            '1' => '¹',
            '2' => '²',
            '3' => '³',
            '4' => '⁴',
            '5' => '⁵',
            '6' => '⁶',
            '7' => '⁷',
            '8' => '⁸',
            '9' => '⁹',
            c => c,
        })
        .collect()
}

/// Shortest decimal for `v`, the way JavaScript prints a number that was rounded with toFixed.
fn trim_fixed(v: f64, dec: usize) -> String {
    let mut s = format!("{v:.dec$}");
    if s.contains('.') {
        while s.ends_with('0') {
            s.pop();
        }
        if s.ends_with('.') {
            s.pop();
        }
    }
    if s == "-0" { "0".into() } else { s }
}

fn to_precision3(m: f64) -> String {
    if m == 0.0 {
        return "0".into();
    }
    let e = m.abs().log10().floor() as i32;
    let dec = (2 - e).max(0) as usize;
    trim_fixed(m, dec)
}

/// Readable number: trims float noise, switches to a×10ⁿ outside 1e-3..1e5.
pub fn format_number(v: f64, step: Option<f64>) -> String {
    if !v.is_finite() {
        return if v.is_nan() {
            "NaN".into()
        } else if v > 0.0 {
            "Infinity".into()
        } else {
            "-Infinity".into()
        };
    }
    if v == 0.0 {
        return "0".into();
    }
    let a = v.abs();
    if !(1e-3..1e5).contains(&a) {
        let e = a.log10().floor();
        let m = v / 10f64.powf(e);
        let ms = to_precision3(m);
        let head = match ms.as_str() {
            "1" => String::new(),
            "-1" => "-".into(),
            _ => format!("{ms}×"),
        };
        return format!("{head}10{}", to_sup(&format!("{}", e as i64)));
    }
    let dec = match step {
        Some(st) if st > 0.0 => (-(st.log10() + 1e-9).floor()).clamp(0.0, 8.0) as usize,
        _ => 4,
    };
    trim_fixed(v, dec)
}

/// Ticks over working-space [w0, w1]: nice linear steps, or decades (+ 2..9 minors) on log axes.
pub fn ticks(w0: f64, w1: f64, scale: Scale, target: usize) -> Vec<Tick> {
    let lo = w0.min(w1);
    let hi = w0.max(w1);
    let mut out = Vec::new();
    if !lo.is_finite() || !hi.is_finite() || hi - lo <= 0.0 {
        return out;
    }
    if scale == Scale::Log {
        let span = hi - lo;
        let every = if span > target as f64 * 2.0 {
            (span / target as f64).ceil() as i64
        } else {
            1
        };
        let mut e = lo.ceil() as i64;
        while e as f64 <= hi.floor() {
            if e % every == 0 {
                out.push(Tick {
                    w: e as f64,
                    value: 10f64.powi(e as i32),
                    label: format!("10{}", to_sup(&e.to_string())),
                    sup: Some(e.to_string()),
                    minor: false,
                });
            }
            e += 1;
        }
        if span < 1.2 || out.len() < 2 {
            // Under a decade: linear ticks on the values themselves.
            let v0 = 10f64.powf(lo);
            let v1 = 10f64.powf(hi);
            let st = nice_step(v1 - v0, target);
            let mut v = (v0 / st).ceil() * st;
            while v <= v1 + st * 1e-9 {
                if v > 0.0 {
                    out.push(Tick {
                        w: v.log10(),
                        value: v,
                        label: format_number(v, Some(st)),
                        sup: None,
                        minor: false,
                    });
                }
                v += st;
            }
        } else if span <= 6.0 {
            let mut e = lo.floor();
            while e <= hi {
                for m in 2..=9 {
                    let w = e + (m as f64).log10();
                    if w >= lo && w <= hi {
                        out.push(Tick {
                            w,
                            value: 10f64.powf(w),
                            label: String::new(),
                            sup: None,
                            minor: true,
                        });
                    }
                }
                e += 1.0;
            }
        }
        out.sort_by(|a, b| a.w.total_cmp(&b.w));
        return out;
    }
    let st = nice_step(hi - lo, target);
    let mut v = (lo / st - 1e-9).ceil() * st;
    while v <= hi + st * 1e-9 {
        let r = if v.abs() < st * 1e-9 { 0.0 } else { v };
        out.push(Tick {
            w: r,
            value: r,
            label: format_number(r, Some(st)),
            sup: None,
            minor: false,
        });
        v += st;
    }
    out
}

/// "#rrggbb" to sRGB 0..1; anything else is mid gray.
pub fn hex(s: &str) -> [f32; 3] {
    let b = s.as_bytes();
    if b.len() == 7 && b[0] == b'#' {
        let p = |i: usize| u8::from_str_radix(&s[i..i + 2], 16).ok();
        if let (Some(r), Some(g), Some(bl)) = (p(1), p(3), p(5)) {
            return [r as f32 / 255.0, g as f32 / 255.0, bl as f32 / 255.0];
        }
    }
    [0.53, 0.53, 0.5]
}

#[cfg(test)]
mod tests {
    use super::*;

    fn labels(t: &[Tick]) -> Vec<&str> {
        t.iter().filter(|k| !k.minor).map(|k| k.label.as_str()).collect()
    }

    #[test]
    fn linear_ticks_are_nice() {
        assert_eq!(
            labels(&ticks(0.0, 1.0, Scale::Linear, 5)),
            ["0", "0.2", "0.4", "0.6", "0.8", "1"]
        );
        assert_eq!(labels(&ticks(-3.0, 7.0, Scale::Linear, 5)), ["-2", "0", "2", "4", "6"]);
        assert_eq!(
            labels(&ticks(0.0, 0.03, Scale::Linear, 3)),
            ["0", "0.01", "0.02", "0.03"]
        );
    }

    #[test]
    fn zero_tick_is_exactly_zero() {
        let t = ticks(-0.3, 0.3, Scale::Linear, 6);
        assert!(t.iter().any(|k| k.w == 0.0 && k.label == "0"));
    }

    #[test]
    fn log_ticks_are_decades_with_minors() {
        let t = ticks(0.0, 3.0, Scale::Log, 6);
        assert_eq!(labels(&t), ["10⁰", "10¹", "10²", "10³"]);
        assert_eq!(t.iter().filter(|k| k.minor).count(), 24);
        assert_eq!(t[0].sup.as_deref(), Some("0"));
    }

    #[test]
    fn wide_log_ranges_skip_decades() {
        let t = ticks(-30.0, 10.0, Scale::Log, 6);
        let l = labels(&t);
        assert!(l.len() <= 7, "{l:?}");
        assert!(l.contains(&"10⁻²⁸"));
    }

    #[test]
    fn narrow_log_ranges_fall_back_to_values() {
        let t = ticks(2f64.log10(), 5f64.log10(), Scale::Log, 4);
        assert_eq!(labels(&t), ["2", "3", "4", "5"]);
    }

    #[test]
    fn degenerate_ranges_give_no_ticks() {
        assert!(ticks(1.0, 1.0, Scale::Linear, 5).is_empty());
        assert!(ticks(f64::NAN, 1.0, Scale::Linear, 5).is_empty());
    }

    #[test]
    fn numbers_format_like_the_app() {
        assert_eq!(format_number(0.0, None), "0");
        assert_eq!(format_number(1234.5, None), "1234.5");
        assert_eq!(format_number(0.30000000000000004, Some(0.1)), "0.3");
        assert_eq!(format_number(1e6, None), "10⁶");
        assert_eq!(format_number(-1e6, None), "-10⁶");
        assert_eq!(format_number(2.5e-7, None), "2.5×10⁻⁷");
        assert_eq!(format_number(123456.0, None), "1.23×10⁵");
        assert_eq!(format_number(0.5, Some(0.25)), "0.5");
    }

    #[test]
    fn log_scale_rejects_non_positive() {
        assert!(Scale::Log.fwd(0.0).is_nan());
        assert!(Scale::Log.fwd(-1.0).is_nan());
        assert!((Scale::Log.inv(Scale::Log.fwd(42.0)) - 42.0).abs() < 1e-9);
    }

    #[test]
    fn hex_parses() {
        assert_eq!(hex("#ff0080"), [1.0, 0.0, 128.0 / 255.0]);
    }
}

//! Colormaps as evenly spaced stops (sampled from matplotlib's tables), baked into one LUT
//! texture: 256 texels per map, one row each.

pub const NAMES: [&str; 13] = [
    "viridis",
    "magma",
    "inferno",
    "plasma",
    "cividis",
    "coolwarm",
    "turbo",
    "magenta-green",
    "field-temporal",
    "field-gravity",
    "field-magnetic",
    "field-stacks",
    "wave-blue-gold",
];
const STOPS: [&str; 13] = [
    "440154 482475 414487 355f8d 2a788e 21918c 22a884 44bf70 7ad151 bddf26 fde725",
    "000004 140e36 3b0f70 641a80 8c2981 b73779 de4968 f7705c fe9f6d fecf92 fcfdbf",
    "000004 160b39 420a68 6a176e 932667 bc3754 dd513a f37819 fca50a f6d746 fcffa4",
    "0d0887 41049d 6a00a8 8f0da4 b12a90 cc4778 e16462 f2844b fca636 fcce25 f0f921",
    "00224e 123570 3b496c 575d6d 707173 8a8678 a59c74 c3b369 e1cc55 fee838 fee838",
    "3b4cc0 5977e3 7b9ff9 9ebeff c0d4f5 dddcdc f2cbb7 f7ac8e ee8468 d65244 b40426",
    "30123b 4662d7 36aaf9 1ae4b6 72fe5e c8ef34 faba39 f66b19 ca2a04 7a0403 7a0403",
    // Austin's signed interference colours (lab/viewer.js:585-601): green below zero, magenta above.
    "ccffe0 befad7 aff5ce a1f0c5 92ebbc 84e6b3 76e0aa 67dba1 59d698 4ad18f 3ccc86 38bf7e 35b377 31a66f 2e9a68 2a8d60 268058 237451 1f6749 1c5b42 4a2460 57296b 642e77 723282 7f378e 8c3c99 9941a4 a646b0 b44abb c14fc7 ce54d2 d35fd6 d86ada dd76df e281e3 e78ce7 eb97eb f0a2ef f5aef4 fab9f8 ffc4fc",
    // Austin's field-layer palettes, lab/viewer.js:585-592 (three stops each).
    "143aaa 18b2a0 ffd078",
    "603612 de9238 ffecb2",
    "102a74 34aaec dcf8ff",
    "28185c 8c5ce6 ffd696",
    // Austin's signed wave colours (lab/toolkit.js:260): P + (col − P)·0.9|v|, P = #0c1929, gold
    // #ffd18c below zero, blue #79c8fb above. Linear in |v| each side, so three stops are exact.
    "e7bf82 0c1929 6eb6e6",
];

/// Maps whose middle means zero: an unfixed range is made symmetric about it.
pub fn diverging(row: u32) -> bool {
    matches!(
        NAMES.get(row as usize),
        Some(&"magenta-green") | Some(&"wave-blue-gold")
    )
}
pub const LUT_W: u32 = 256;
pub const LUT_H: u32 = NAMES.len() as u32;
/// Non-finite values: the app's BAD red, never a symbol's color.
pub const BAD: [u8; 3] = [0xE2, 0x4B, 0x4A];

/// Row of a colormap in the LUT; unknown names are viridis.
pub fn row(name: Option<&str>) -> u32 {
    name.and_then(|n| NAMES.iter().position(|m| *m == n)).unwrap_or(0) as u32
}

fn stops(row: u32) -> Vec<[f32; 3]> {
    STOPS[row as usize % STOPS.len()]
        .split(' ')
        .map(|h| {
            let p = |i: usize| u8::from_str_radix(&h[i..i + 2], 16).unwrap_or(0) as f32 / 255.0;
            [p(0), p(2), p(4)]
        })
        .collect()
}

/// t in [0,1] (clamped; NaN gives a neutral gray) to sRGB 0..1, linear between stops.
pub fn sample(row: u32, t: f32) -> [f32; 3] {
    if !t.is_finite() {
        return [0.5, 0.5, 0.5];
    }
    let s = stops(row);
    let x = t.clamp(0.0, 1.0) * (s.len() - 1) as f32;
    let i = (x.floor() as usize).min(s.len() - 2);
    let f = x - i as f32;
    let (a, b) = (s[i], s[i + 1]);
    [
        a[0] + (b[0] - a[0]) * f,
        a[1] + (b[1] - a[1]) * f,
        a[2] + (b[2] - a[2]) * f,
    ]
}

/// RGBA8 texels for the LUT texture, row-major.
pub fn lut_rgba() -> Vec<u8> {
    let mut out = Vec::with_capacity((LUT_W * LUT_H * 4) as usize);
    for r in 0..LUT_H {
        let s = stops(r);
        for k in 0..LUT_W {
            let x = k as f32 / (LUT_W - 1) as f32 * (s.len() - 1) as f32;
            let i = (x.floor() as usize).min(s.len() - 2);
            let f = x - i as f32;
            for c in 0..3 {
                out.push(((s[i][c] + (s[i + 1][c] - s[i][c]) * f) * 255.0).round() as u8);
            }
            out.push(255);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_named_map_has_a_row() {
        for (i, n) in NAMES.iter().enumerate() {
            assert_eq!(row(Some(n)), i as u32);
        }
        assert_eq!(row(Some("nope")), 0);
        assert_eq!(row(None), 0);
    }

    #[test]
    fn lut_ends_match_the_tables() {
        let lut = lut_rgba();
        assert_eq!(lut.len(), (LUT_W * LUT_H * 4) as usize);
        // viridis: 440154 .. fde725
        assert_eq!(&lut[0..4], &[0x44, 0x01, 0x54, 255]);
        let end = (LUT_W as usize - 1) * 4;
        assert_eq!(&lut[end..end + 4], &[0xfd, 0xe7, 0x25, 255]);
        // coolwarm's middle is its neutral gray.
        let mid = sample(row(Some("coolwarm")), 0.5);
        assert!((mid[0] - 0xdd as f32 / 255.0).abs() < 1e-6);
    }

    #[test]
    fn wave_blue_gold_is_his_formula() {
        // P + (col − P)·0.9|v| at v = −1, 0, 0.5, 1.
        let p = [0x0c as f32, 0x19 as f32, 0x29 as f32];
        let his = |col: [f32; 3], v: f32| {
            p.map(|_| 0.0)
                .iter()
                .enumerate()
                .map(|(c, _)| (p[c] + (col[c] - p[c]) * 0.9 * v.abs()) / 255.0)
                .collect::<Vec<_>>()
        };
        let r = row(Some("wave-blue-gold"));
        let blue = [0x79 as f32, 0xc8 as f32, 0xfb as f32];
        let gold = [0xff as f32, 0xd1 as f32, 0x8c as f32];
        for (t, want) in [
            (0.0, his(gold, -1.0)),
            (0.5, his(blue, 0.0)),
            (0.75, his(blue, 0.5)),
            (1.0, his(blue, 1.0)),
        ] {
            let got = sample(r, t);
            for c in 0..3 {
                assert!((got[c] - want[c]).abs() < 1.0 / 255.0, "t {t}: {got:?} vs {want:?}");
            }
        }
        assert!(diverging(r));
    }

    #[test]
    fn sampling_clamps_and_flags_nan() {
        let r = row(Some("magma"));
        assert_eq!(sample(r, -3.0), sample(r, 0.0));
        assert_eq!(sample(r, 9.0), sample(r, 1.0));
        assert_eq!(sample(r, f32::NAN), [0.5, 0.5, 0.5]);
    }

    #[test]
    fn lut_is_monotone_in_luminance_for_viridis() {
        let lut = lut_rgba();
        let lum =
            |k: usize| 0.2126 * lut[k * 4] as f32 + 0.7152 * lut[k * 4 + 1] as f32 + 0.0722 * lut[k * 4 + 2] as f32;
        for k in 1..LUT_W as usize {
            assert!(lum(k) + 0.6 >= lum(k - 1), "viridis darkens at {k}");
        }
    }
}

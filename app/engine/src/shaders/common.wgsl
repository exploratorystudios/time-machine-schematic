// Shared by every pipeline. Colors are sRGB-encoded in and out; lighting happens in linear.
struct Globals {
  view_proj: mat4x4<f32>,
  cam_right: vec4<f32>,
  cam_up: vec4<f32>,
  // xyz toward the camera; w = 1 for an orthographic view.
  cam_back: vec4<f32>,
  eye: vec4<f32>,
  // width, height (px), device pixel ratio, extra pick radius (px).
  viewport: vec4<f32>,
  // x = colormap rows in the LUT, y = wireframe, z = contour count, w = 1 when drawing ids.
  misc: vec4<f32>,
  // Look: key intensity, softness (wrap), ambient, 0.
  light: vec4<f32>,
  // Toward the key light, world space.
  key: vec4<f32>,
  // Look: shine, metal, glow, glass.
  mat: vec4<f32>,
  // x = 1 in a dark room.
  room: vec4<f32>,
};

struct Draw {
  // sRGB rgb, alpha.
  color: vec4<f32>,
  p0: vec4<f32>,
  p1: vec4<f32>,
  p2: vec4<f32>,
  p3: vec4<f32>,
  p4: vec4<f32>,
  p5: vec4<f32>,
  p6: vec4<f32>,
  // Contour levels on grids.
  lv: array<vec4<f32>, 4>,
  // x = series index + 1, y = contour level count.
  ids: vec4<u32>,
};

@group(0) @binding(0) var<uniform> G: Globals;
@group(0) @binding(1) var lut: texture_2d<f32>;
@group(0) @binding(2) var lut_samp: sampler;
@group(1) @binding(0) var<uniform> D: Draw;
@group(1) @binding(1) var grid: texture_2d<f32>;

const BAD_BELOW: f32 = -1.0e38;
const BAD_COLOR: vec3<f32> = vec3<f32>(0.886, 0.294, 0.290);

fn to_linear(c: vec3<f32>) -> vec3<f32> {
  return pow(max(c, vec3<f32>(0.0)), vec3<f32>(2.2));
}
fn to_srgb(c: vec3<f32>) -> vec3<f32> {
  return pow(clamp(c, vec3<f32>(0.0), vec3<f32>(1.0)), vec3<f32>(1.0 / 2.2));
}

// Series index and element index packed into an RGBA8 id texel.
fn id_color(element: u32) -> vec4<f32> {
  let e = element & 0xffffffu;
  return vec4<f32>(
    f32(D.ids.x & 0xffu),
    f32(e & 0xffu),
    f32((e >> 8u) & 0xffu),
    f32((e >> 16u) & 0xffu),
  ) / 255.0;
}

fn view_dir(pos: vec3<f32>) -> vec3<f32> {
  if (G.cam_back.w > 0.5) {
    return G.cam_back.xyz;
  }
  return normalize(G.eye.xyz - pos);
}

fn hash3(p: vec3<f32>) -> f32 {
  let q = fract(p * vec3<f32>(0.1031, 0.1030, 0.0973));
  let r = q + dot(q, q.yzx + 33.33);
  return fract((r.x + r.y) * r.z);
}

fn noise3(p: vec3<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  let n000 = hash3(i);
  let n100 = hash3(i + vec3<f32>(1.0, 0.0, 0.0));
  let n010 = hash3(i + vec3<f32>(0.0, 1.0, 0.0));
  let n110 = hash3(i + vec3<f32>(1.0, 1.0, 0.0));
  let n001 = hash3(i + vec3<f32>(0.0, 0.0, 1.0));
  let n101 = hash3(i + vec3<f32>(1.0, 0.0, 1.0));
  let n011 = hash3(i + vec3<f32>(0.0, 1.0, 1.0));
  let n111 = hash3(i + vec3<f32>(1.0, 1.0, 1.0));
  return mix(
    mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y),
    mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y),
    u.z,
  );
}

const SKY: vec3<f32> = vec3<f32>(0.92, 0.95, 1.0);
const GROUND: vec3<f32> = vec3<f32>(0.30, 0.28, 0.27);
// The dark room: a dim blue sky, a black floor.
const SKY_DARK: vec3<f32> = vec3<f32>(0.20, 0.24, 0.34);
const GROUND_DARK: vec3<f32> = vec3<f32>(0.015, 0.015, 0.02);

// The look: soft wrapped key, hemisphere fill, GGX specular, metal, glow and glass.
// `base` is linear; `grain` scales the grit micro-normal (0 for impostors). Returns linear rgb
// and an alpha multiplier (below 1 only for glass).
fn look(n_in: vec3<f32>, base: vec3<f32>, pos: vec3<f32>, grain: f32) -> vec4<f32> {
  let shine = G.mat.x;
  let metal = G.mat.y;
  let glow = G.mat.z;
  let glass = G.mat.w;
  let v = view_dir(pos);
  var n = normalize(n_in);
  if (dot(n, v) < 0.0) {
    n = -n;
  }
  // Grit: a fine procedural bump that fades out where it would alias.
  let grit = smoothstep(0.3, 0.0, shine) * grain;
  if (grit > 0.01) {
    let q = pos * 90.0;
    let fade = clamp(1.6 - length(fwidth(q)), 0.0, 1.0);
    let g = vec3<f32>(noise3(q), noise3(q + 17.3), noise3(q + 41.7)) - 0.5;
    n = normalize(n + g * (grit * 0.5 * fade));
  }
  let dark = G.room.x;
  let sky = mix(SKY, SKY_DARK, dark);
  let ground = mix(GROUND, GROUND_DARK, dark);
  let l = G.key.xyz;
  let w = G.light.y;
  let ndl_raw = dot(n, l);
  let wrap = max((ndl_raw + w) / (1.0 + w), 0.0);
  let key = G.light.x * wrap * (1.0 - 0.3 * w);
  let fill = mix(ground, sky, n.z * 0.5 + 0.5) * G.light.z;
  // GGX with Schlick Fresnel and Smith visibility.
  let rough = mix(0.85, 0.05, shine);
  let a = rough * rough;
  let a2 = a * a;
  let h = normalize(l + v);
  let ndl = max(ndl_raw, 0.0);
  let ndv = max(dot(n, v), 1.0e-3);
  let ndh = max(dot(n, h), 0.0);
  let vdh = max(dot(v, h), 0.0);
  let dd = ndh * ndh * (a2 - 1.0) + 1.0;
  let ggx = a2 / (3.14159265 * dd * dd);
  let k = a * 0.5;
  let vis = 0.25 / ((ndl * (1.0 - k) + k) * (ndv * (1.0 - k) + k));
  let f0 = mix(vec3<f32>(0.04), base, metal);
  let fres = f0 + (vec3<f32>(1.0) - f0) * pow(1.0 - vdh, 5.0);
  let spec = fres * (ggx * vis * ndl * G.light.x);
  // What reflections see: a procedural studio, whatever the background. A soft horizon, a top
  // light and a softbox around the key, all blurrier as the surface gets rougher.
  let r = reflect(-v, n);
  let rz = dot(r, G.cam_up.xyz) * 0.5 + r.z * 0.5;
  let horizon = mix(0.05, 0.45, smoothstep(-0.5, 0.7, rz));
  let top = smoothstep(mix(0.55, 0.1, rough), 0.95, rz) * 0.7;
  let soft = smoothstep(mix(0.8, 0.2, rough), 1.0, dot(r, l)) * mix(2.2, 0.7, rough);
  let studio = vec3<f32>(0.92, 0.95, 1.0) * (horizon + top + soft * G.light.x);
  let env = studio * mix(0.45, 1.0, shine);
  let f_env = f0 + (vec3<f32>(1.0) - f0) * pow(1.0 - ndv, 5.0) * shine;
  var col = base * (1.0 - metal) * (fill + vec3<f32>(key)) + spec + env * f_env * (0.3 + 0.7 * metal) * (0.5 + G.light.z);
  // Glow: self-lit in the series color, with the shading flattened toward it.
  col = mix(col, base, glow * 0.4) + base * glow * 1.2;
  let rim = pow(1.0 - ndv, 3.0);
  // In the dark room the edges catch a soft light in their own color; glow turns it into neon.
  let tint = base / max(max(base.r, max(base.g, base.b)), 0.05);
  col += tint * (rim * dark * (0.45 + 1.6 * glow) * G.light.z * 2.0);
  // Glass: a tinted body that never vanishes, a bright Fresnel rim, the studio and a sharp highlight.
  let fg = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
  let refl = studio * (fg * 1.4 + 0.06) * glass;
  col = mix(col, base * 1.15, 0.25 * glass) + refl + mix(sky, tint, 0.4) * (rim * glass * 0.8);
  let lum = dot(spec, vec3<f32>(0.333)) * 2.0 + dot(refl, vec3<f32>(0.333));
  let alpha = clamp(mix(1.0, 0.28 + rim * 0.9, glass) + lum * glass, 0.0, 1.0);
  return vec4<f32>(col, alpha);
}

// Data value to world along one axis; a = (extent lo, 1 / extent span, log flag, box half size).
fn axis_world(v: f32, a: vec4<f32>) -> f32 {
  var w = v;
  if (a.z > 0.5) {
    w = log(max(v, 1.0e-38)) * 0.4342944819;
  }
  return ((w - a.x) * a.y * 2.0 - 1.0) * a.w;
}

// Per-point colormap value k of a line or point series (p5.x = texture width, p6 = lo, hi, row, on),
// sRGB; non-finite values are the BAD red.
fn point_tint(k: u32, fallback: vec3<f32>) -> vec3<f32> {
  if (D.p6.w < 0.5) {
    return fallback;
  }
  let w = u32(D.p5.x);
  let c = textureLoad(grid, vec2<i32>(i32(k % w), i32(k / w)), 0).r;
  if (c < BAD_BELOW) {
    return BAD_COLOR;
  }
  return colormap((c - D.p6.x) / max(D.p6.y - D.p6.x, 1.0e-30), D.p6.z);
}

// Coverage of the explicit contour levels at grid value `v`, about `width` px wide.
fn level_lines(v: f32, width: f32) -> f32 {
  let n = D.ids.y;
  if (n == 0u) {
    return 0.0;
  }
  let fw = max(fwidth(v), 1.0e-30);
  // Next to a missing value the field jumps to the sentinel: no level crosses there.
  if (fw > 1.0e30) {
    return 0.0;
  }
  var m = 0.0;
  for (var k = 0u; k < n; k++) {
    let d = abs(v - D.lv[k / 4u][k % 4u]) / fw;
    m = max(m, 1.0 - clamp(d - width * 0.5 + 0.5, 0.0, 1.0));
  }
  return m;
}

// A contour line that reads on any colour: dark over light, light over dark (sRGB or linear in,
// same space out).
fn contour_ink(c: vec3<f32>) -> vec3<f32> {
  let l = dot(c, vec3<f32>(0.2126, 0.7152, 0.0722));
  return mix(c * 0.15, mix(c, vec3<f32>(1.0), 0.85), smoothstep(0.45, 0.2, l));
}

fn colormap(t: f32, row: f32) -> vec3<f32> {
  let u = clamp(t, 0.0, 1.0) * (255.0 / 256.0) + 0.5 / 256.0;
  return textureSampleLevel(lut, lut_samp, vec2<f32>(u, (row + 0.5) / G.misc.x), 0.0).rgb;
}

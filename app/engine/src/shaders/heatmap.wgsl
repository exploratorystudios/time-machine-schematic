// A grid of values as a flat, unlit image: exact colormap colors, non-finite cells in BAD red.
//
// p0 = data x0, x1, y0, y1          p1, p2 = x, y axis maps (log axes invert per fragment)
// p4 = nx, ny, smooth, colormap row p5 = value lo, hi, hot, world z
// p6 = world x0, x1, y0, y1

struct V {
  @builtin(position) clip: vec4<f32>,
  @location(0) uv: vec2<f32>,
  @location(1) world: vec2<f32>,
};

@vertex
fn vs(@builtin(vertex_index) vi: u32) -> V {
  let c = vec2<f32>(f32(vi & 1u), f32(vi >> 1u));
  var o: V;
  o.uv = c;
  o.world = vec2<f32>(mix(D.p6.x, D.p6.y, c.x), mix(D.p6.z, D.p6.w, c.y));
  o.clip = G.view_proj * vec4<f32>(o.world, D.p5.w, 1.0);
  return o;
}

// World coordinate back to a 0..1 position across the grid, on a log axis.
fn log_uv(world: f32, a: vec4<f32>, d0: f32, d1: f32) -> f32 {
  let w = (world / a.w * 0.5 + 0.5) / a.y + a.x;
  return (pow(10.0, w) - d0) / (d1 - d0);
}

fn grid_uv(v: V) -> vec2<f32> {
  var uv = v.uv;
  if (D.p1.z > 0.5) {
    uv.x = log_uv(v.world.x, D.p1, D.p0.x, D.p0.y);
  }
  if (D.p2.z > 0.5) {
    uv.y = log_uv(v.world.y, D.p2, D.p0.z, D.p0.w);
  }
  return uv;
}

fn texel(p: vec2<i32>) -> f32 {
  let n = vec2<i32>(i32(D.p4.x), i32(D.p4.y));
  return textureLoad(grid, clamp(p, vec2<i32>(0), n - vec2<i32>(1)), 0).r;
}

// Bilinear between cell centers; far out of range where a neighbor is missing, so no level crosses it.
fn smooth_value(uv: vec2<f32>, n: vec2<f32>) -> f32 {
  let q = clamp(uv * n - vec2<f32>(0.5), vec2<f32>(0.0), n - vec2<f32>(1.0));
  let b = vec2<i32>(floor(q));
  let hi = vec2<i32>(n) - vec2<i32>(1);
  let f = q - floor(q);
  let a00 = texel(b);
  let a10 = texel(min(b + vec2<i32>(1, 0), hi));
  let a01 = texel(min(b + vec2<i32>(0, 1), hi));
  let a11 = texel(min(b + vec2<i32>(1, 1), hi));
  if (min(min(a00, a10), min(a01, a11)) <= BAD_BELOW) {
    return 3.0e38;
  }
  return mix(mix(a00, a10, f.x), mix(a01, a11, f.x), f.y);
}

@fragment
fn fs(v: V) -> @location(0) vec4<f32> {
  let uv = grid_uv(v);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    discard;
  }
  let n = vec2<f32>(D.p4.x, D.p4.y);
  var val = texel(vec2<i32>(uv * n));
  if (D.p4.z > 0.5 && val > BAD_BELOW) {
    // Big grids: bilinear between cell centers, unless a neighbor is missing.
    let q = uv * n - vec2<f32>(0.5);
    let b = vec2<i32>(floor(q));
    let f = q - floor(q);
    let a00 = texel(b);
    let a10 = texel(b + vec2<i32>(1, 0));
    let a01 = texel(b + vec2<i32>(0, 1));
    let a11 = texel(b + vec2<i32>(1, 1));
    if (min(min(a00, a10), min(a01, a11)) > BAD_BELOW) {
      val = mix(mix(a00, a10, f.x), mix(a01, a11, f.x), f.y);
    }
  }
  var rgb = BAD_COLOR;
  if (val > BAD_BELOW) {
    rgb = colormap((val - D.p5.x) / max(D.p5.y - D.p5.x, 1.0e-30), D.p4.w);
  }
  rgb = mix(rgb, vec3<f32>(1.0), 0.08 * D.p5.z);
  // Contour levels follow the smooth field even where cells are drawn flat.
  let lines = level_lines(smooth_value(uv, n), 1.3);
  rgb = mix(rgb, contour_ink(rgb), lines * 0.9);
  return vec4<f32>(rgb, D.color.a);
}

@fragment
fn fs_id(v: V) -> @location(0) vec4<f32> {
  let uv = grid_uv(v);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    discard;
  }
  let p = min(vec2<u32>(uv * vec2<f32>(D.p4.x, D.p4.y)), vec2<u32>(u32(D.p4.x) - 1u, u32(D.p4.y) - 1u));
  return id_color(p.y * u32(D.p4.x) + p.x);
}

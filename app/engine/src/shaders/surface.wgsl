// A height field drawn straight from its texture: one triangle strip per grid row (instanced),
// no vertex or index buffers. Heights, positions and normals are derived in the vertex stage, so
// an update is one texture upload.
//
// p0 = data x0, dx per column, y0, dy per row (log axes)   p1, p2, p3 = x, y, z axis maps
// p4 = nx, ny, stride, colormap row                         p5 = value lo, hi, hot, 0
// p6 = world x0, dx per column, y0, dy per row (linear axes)

struct V {
  @builtin(position) clip: vec4<f32>,
  @location(0) world: vec3<f32>,
  @location(1) normal: vec3<f32>,
  // value, validity, grid column, grid row
  @location(2) data: vec4<f32>,
  @location(3) @interpolate(flat) cell: u32,
};

fn col_world(i: i32) -> f32 {
  if (D.p1.z > 0.5) {
    return axis_world(D.p0.x + D.p0.y * f32(i), D.p1);
  }
  return D.p6.x + D.p6.y * f32(i);
}
fn row_world(j: i32) -> f32 {
  if (D.p2.z > 0.5) {
    return axis_world(D.p0.z + D.p0.w * f32(j), D.p2);
  }
  return D.p6.z + D.p6.w * f32(j);
}
fn ok(z: f32) -> bool {
  return z > BAD_BELOW && (D.p3.z < 0.5 || z > 0.0);
}
fn height(i: i32, j: i32, fallback: f32) -> f32 {
  let z = textureLoad(grid, vec2<i32>(i, j), 0).r;
  if (ok(z)) {
    return axis_world(z, D.p3);
  }
  return fallback;
}

@vertex
fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) strip: u32) -> V {
  let nx = i32(D.p4.x);
  let ny = i32(D.p4.y);
  let stride = i32(D.p4.z);
  let i = min(i32(vi >> 1u) * stride, nx - 1);
  let j = min((i32(strip) + i32(vi & 1u)) * stride, ny - 1);
  let z = textureLoad(grid, vec2<i32>(i, j), 0).r;
  let valid = ok(z);
  var wz = 0.0;
  if (valid) {
    wz = axis_world(z, D.p3);
  }
  let il = max(i - stride, 0);
  let ir = min(i + stride, nx - 1);
  let jd = max(j - stride, 0);
  let ju = min(j + stride, ny - 1);
  let ddx = vec3<f32>(col_world(ir) - col_world(il), 0.0, height(ir, j, wz) - height(il, j, wz));
  let ddy = vec3<f32>(0.0, row_world(ju) - row_world(jd), height(i, ju, wz) - height(i, jd, wz));
  var o: V;
  o.world = vec3<f32>(col_world(i), row_world(j), wz);
  o.normal = cross(ddx, ddy);
  o.data = vec4<f32>(z, f32(valid), f32(i), f32(j));
  o.cell = u32(j * nx + i);
  o.clip = G.view_proj * vec4<f32>(o.world, 1.0);
  return o;
}

// 1 on a line every `every` units of `x`, antialiased to about a pixel.
fn line_mask(x: f32, every: f32, width: f32) -> f32 {
  let g = x / every;
  let d = abs(fract(g - 0.5) - 0.5) / max(fwidth(g), 1.0e-6);
  return 1.0 - clamp(d - width * 0.5 + 0.5, 0.0, 1.0);
}

@fragment
fn fs(v: V) -> @location(0) vec4<f32> {
  if (v.data.y < 0.999) {
    discard;
  }
  let span = max(D.p5.y - D.p5.x, 1.0e-30);
  let t = (v.data.x - D.p5.x) / span;
  var base = to_linear(colormap(t, D.p4.w));
  let shaded = look(v.normal, base, v.world, 1.0);
  var lit = shaded.rgb;
  if (G.misc.y > 0.5) {
    let every = max(1.0, ceil(max(D.p4.x, D.p4.y) / 48.0));
    let m = max(line_mask(v.data.z, every, 1.0), line_mask(v.data.w, every, 1.0));
    lit = mix(lit, lit * 0.35, m * 0.8);
  }
  if (G.misc.z > 0.5) {
    lit = mix(lit, lit * 0.25, line_mask(t, 1.0 / G.misc.z, 1.2) * 0.85);
  }
  let lines = level_lines(v.data.x, 1.3);
  lit = mix(lit, contour_ink(lit), lines * 0.9);
  lit += vec3<f32>(0.05) * D.p5.z;
  return vec4<f32>(to_srgb(lit), D.color.a * shaded.a);
}

@fragment
fn fs_id(v: V) -> @location(0) vec4<f32> {
  if (v.data.y < 0.999) {
    discard;
  }
  return id_color(v.cell);
}

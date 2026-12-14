// Instanced round markers: camera-facing discs shaded as spheres in 3D, flat discs or diamonds
// in 2D.
//
// p0 = world radius, pixel radius (the larger wins), shape (0 disc, 1 diamond), lit
// p1 = outline rgb, outline width (px)

struct V {
  @builtin(position) clip: vec4<f32>,
  @location(0) corner: vec2<f32>,
  // radius in px
  @location(1) radius: f32,
  @location(2) world: vec3<f32>,
  @location(3) @interpolate(flat) element: u32,
  @location(4) @interpolate(flat) tint: vec3<f32>,
};

struct Inst {
  @location(0) pos: vec3<f32>,
  @location(1) element: u32,
};

@vertex
fn vs(@builtin(vertex_index) vi: u32, s: Inst) -> V {
  let corner = vec2<f32>(f32(vi & 1u), f32(vi >> 1u)) * 2.0 - 1.0;
  let c = G.view_proj * vec4<f32>(s.pos, 1.0);
  // World radius to pixels at this depth, by projecting a step along the camera's up vector.
  let e = G.view_proj * vec4<f32>(s.pos + G.cam_up.xyz * D.p0.x, 1.0);
  let r_world_px = length((e.xy / max(e.w, 1.0e-6) - c.xy / max(c.w, 1.0e-6)) * G.viewport.xy * 0.5);
  let r = max(r_world_px, D.p0.y * G.viewport.z) + G.viewport.w;
  let ext = r + 1.0;
  var o: V;
  o.clip = vec4<f32>(c.xy + corner * ext * 2.0 / G.viewport.xy * c.w, c.z, c.w);
  o.corner = corner * ext;
  o.radius = r;
  o.world = s.pos;
  o.element = s.element;
  o.tint = point_tint(s.element, D.color.rgb);
  return o;
}

fn sdf(v: V) -> f32 {
  if (D.p0.z > 0.5) {
    return (abs(v.corner.x) + abs(v.corner.y)) * 0.7071 - v.radius * 0.92;
  }
  return length(v.corner) - v.radius;
}

@fragment
fn fs(v: V) -> @location(0) vec4<f32> {
  let d = sdf(v);
  let a = clamp(0.5 - d, 0.0, 1.0) * D.color.a;
  if (a < 0.004) {
    discard;
  }
  var rgb = v.tint;
  var alpha = a;
  if (D.p0.w > 0.5) {
    let q = v.corner / v.radius;
    let h = sqrt(max(1.0 - dot(q, q), 0.0));
    let n = G.cam_right.xyz * q.x + G.cam_up.xyz * q.y + G.cam_back.xyz * h;
    let lit = look(n, to_linear(rgb), v.world, 0.0);
    rgb = to_srgb(lit.rgb);
    alpha = a * lit.a;
  }
  if (D.p1.w > 0.0) {
    rgb = mix(rgb, D.p1.rgb, clamp(d + D.p1.w * G.viewport.z + 0.5, 0.0, 1.0));
  }
  return vec4<f32>(rgb, alpha);
}

@fragment
fn fs_id(v: V) -> @location(0) vec4<f32> {
  if (sdf(v) > 0.0) {
    discard;
  }
  return id_color(v.element);
}

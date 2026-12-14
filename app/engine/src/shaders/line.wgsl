// Screen-space thick lines: one instanced quad per segment, shaped into a round-capped capsule
// in the fragment stage, with dashes measured along the line.
//
// p0 = width (px), dash on, dash off (0 = solid; same units as the instance distances), depth bias
// p1 = glow (0..1), fade start, fade end (alpha), 1 = fade along each run (0 = no fade)
// p5.y = 1: one tint per segment (arrows), not blended toward the next point

struct V {
  @builtin(position) clip: vec4<f32>,
  // along, across (px from the segment start / axis), segment length (px), half width (px)
  @location(0) local: vec4<f32>,
  @location(1) dist: f32,
  @location(2) @interpolate(flat) element: u32,
  // sRGB; the series color, or the per-point colormap blended along the segment.
  @location(3) tint: vec3<f32>,
  @location(4) fade: f32,
  // depth change along the segment, so caps can sit just behind the neighbouring segment
  @location(5) @interpolate(flat) dz: f32,
};

struct Inst {
  @location(0) p0: vec4<f32>,
  @location(1) p1: vec4<f32>,
  @location(2) element: u32,
  // position of each end along its unbroken run, 0..1
  @location(3) run: vec2<f32>,
};

@vertex
fn vs(@builtin(vertex_index) vi: u32, s: Inst) -> V {
  var a = G.view_proj * vec4<f32>(s.p0.xyz, 1.0);
  var b = G.view_proj * vec4<f32>(s.p1.xyz, 1.0);
  var da = s.p0.w;
  var db = s.p1.w;
  // Clip against the near plane so a segment through the camera does not fold over.
  let near = 1.0e-4;
  if (a.w < near && b.w < near) {
    var o: V;
    o.clip = vec4<f32>(2.0, 2.0, 2.0, 1.0);
    return o;
  }
  if (a.w < near) {
    let t = (near - a.w) / (b.w - a.w);
    a = mix(a, b, t);
    da = mix(da, db, t);
  } else if (b.w < near) {
    let t = (near - b.w) / (a.w - b.w);
    b = mix(b, a, t);
    db = mix(db, da, t);
  }
  let half_vp = G.viewport.xy * 0.5;
  let sa = a.xy / a.w * half_vp;
  let sb = b.xy / b.w * half_vp;
  let delta = sb - sa;
  let len = length(delta);
  var dir = vec2<f32>(1.0, 0.0);
  if (len > 1.0e-5) {
    dir = delta / len;
  }
  let nrm = vec2<f32>(-dir.y, dir.x);
  let hw = D.p0.x * G.viewport.z * 0.5 + G.viewport.w;
  let ext = hw + 1.0 + glow_px(hw);
  let end = f32(vi & 1u);
  let side = f32(vi >> 1u) * 2.0 - 1.0;
  let along = mix(-ext, len + ext, end);
  let pos = sa + dir * along + nrm * side * ext;
  let t = clamp(along / max(len, 1.0e-5), 0.0, 1.0);
  let w = mix(a.w, b.w, t);
  let z = mix(a.z / a.w, b.z / b.w, t);
  var o: V;
  o.clip = vec4<f32>(pos / half_vp * w, (z - D.p0.w) * w, w);
  o.local = vec4<f32>(along, side * ext, len, hw);
  o.dist = mix(da, db, along / max(len, 1.0e-5));
  o.element = s.element;
  o.dz = abs(b.z / b.w - a.z / a.w);
  if (D.p5.y > 0.5) {
    o.tint = point_tint(s.element, D.color.rgb);
  } else {
    o.tint = mix(point_tint(s.element, D.color.rgb), point_tint(s.element + 1u, D.color.rgb), t);
  }
  o.fade = 1.0;
  if (D.p1.w > 0.0) {
    o.fade = mix(D.p1.y, D.p1.z, clamp(mix(s.run.x, s.run.y, t), 0.0, 1.0));
  }
  return o;
}

// How far past the stroke the glow reaches (px).
fn glow_px(hw: f32) -> f32 {
  return D.p1.x * (hw * 2.5 + 5.0 * G.viewport.z);
}

fn dash(v: V) -> f32 {
  let period = D.p0.y + D.p0.z;
  if (D.p0.z > 0.0 && period > 0.0) {
    let m = v.dist - floor(v.dist / period) * period;
    let fw = max(fwidth(v.dist), 1.0e-6);
    return clamp((D.p0.y - m) / fw + 0.5, 0.0, 1.0) * clamp(m / fw + 0.5, 0.0, 1.0);
  }
  return 1.0;
}

// Distance (px) from the stroke's edge; negative inside.
fn edge(v: V) -> f32 {
  let along = v.local.x;
  let off = vec2<f32>(max(max(-along, along - v.local.z), 0.0), v.local.y);
  return length(off) - v.local.w;
}

fn coverage(v: V) -> f32 {
  return clamp(0.5 - edge(v), 0.0, 1.0) * dash(v);
}

fn coverage_glow(v: V, see_through: bool) -> f32 {
  var d = edge(v);
  // See-through strokes would double up where round caps overlap: cut them square instead.
  if (see_through) {
    d = max(abs(v.local.y) - v.local.w, max(-v.local.x, v.local.x - v.local.z));
  }
  var a = clamp(0.5 - d, 0.0, 1.0);
  let r = glow_px(v.local.w);
  // The halo only runs alongside the segment: round ends would stack up at every joint.
  let inside = v.local.x >= 0.0 && v.local.x <= v.local.z;
  if (r > 0.0 && inside) {
    let t = clamp((abs(v.local.y) - v.local.w) / r, 0.0, 1.0);
    a = max(a, 0.5 * D.p1.x * (1.0 - t) * (1.0 - t));
  }
  return a * dash(v);
}

struct Out {
  @location(0) color: vec4<f32>,
  @builtin(frag_depth) depth: f32,
};

@fragment
fn fs(v: V) -> Out {
  let alpha = D.color.a * v.fade;
  let a = coverage_glow(v, alpha < 0.999) * alpha;
  if (a < 0.004) {
    discard;
  }
  var o: Out;
  o.color = vec4<f32>(v.tint, a);
  // A cap's soft edge would win the depth test over the next segment's body and leave a notch
  // at every joint; pushed back, the body draws over it.
  let cap = v.local.x < 0.0 || v.local.x > v.local.z;
  o.depth = min(v.clip.z + select(0.0, 2.0 * v.dz + 1.0e-6, cap), 1.0);
  return o;
}

@fragment
fn fs_id(v: V) -> @location(0) vec4<f32> {
  if (coverage(v) < 0.5) {
    discard;
  }
  return id_color(v.element);
}

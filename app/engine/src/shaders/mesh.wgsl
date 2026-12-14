// Triangles with a normal per corner: meshes, arrow heads, hline planes.
//
// p0 = lit, 0, hover emissive, 0
// p1.y = head corners per arrow when arrows are tinted by magnitude (p5, p6 as in point_tint)

struct V {
  @builtin(position) clip: vec4<f32>,
  @location(0) world: vec3<f32>,
  @location(1) normal: vec3<f32>,
  @location(2) tint: vec3<f32>,
};

@vertex
fn vs(@builtin(vertex_index) vi: u32, @location(0) pos: vec3<f32>, @location(1) normal: vec3<f32>) -> V {
  var o: V;
  o.tint = D.color.rgb;
  if (D.p1.y > 0.5) {
    o.tint = point_tint(vi / u32(D.p1.y), D.color.rgb);
  }
  o.world = pos;
  o.normal = normal;
  o.clip = G.view_proj * vec4<f32>(pos, 1.0);
  return o;
}

@fragment
fn fs(v: V) -> @location(0) vec4<f32> {
  var rgb = v.tint;
  var alpha = D.color.a;
  if (D.p0.x > 0.5) {
    let lin = to_linear(rgb);
    let lit = look(v.normal, lin, v.world, 1.0);
    rgb = to_srgb(lit.rgb + lin * D.p0.z);
    alpha *= lit.a;
  }
  return vec4<f32>(rgb, alpha);
}

@fragment
fn fs_id(v: V) -> @location(0) vec4<f32> {
  return id_color(0u);
}

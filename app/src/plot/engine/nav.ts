// The 3D view as the UI sees it. The camera itself lives in the Rust engine (engine/src/camera.rs),
// which does the orbit, pan, zoom and view transitions; this is the shape it reports back, plus
// the little math the gizmo and the exporter need.

export type V3 = [number, number, number];

export interface Nav {
  target: V3;
  /** Radians around world Z; 0 looks from +X, -π/2 from -Y (Blender's Front). */
  yaw: number;
  /** Radians above the XY plane, clamped to ±π/2. */
  pitch: number;
  dist: number;
  ortho: boolean;
  /** Ortho was switched on by a numpad view, so the next orbit goes back to perspective (Auto Perspective). */
  autoOrtho: boolean;
  view: ViewName | "user";
}

export type ViewName = "front" | "back" | "right" | "left" | "top" | "bottom";
export const FOV = 35;
const HALF = Math.PI / 2;
/** Order matches the engine's `View` enum. */
const VIEW_ORDER: Nav["view"][] = ["user", "front", "back", "right", "left", "top", "bottom"];
/** The named views, as Blender labels them. Angles live in the engine. */
export const VIEWS: Record<ViewName, { label: string }> = {
  front: { label: "Front" },
  back: { label: "Back" },
  right: { label: "Right" },
  left: { label: "Left" },
  top: { label: "Top" },
  bottom: { label: "Bottom" },
};
const LABEL: Record<Nav["view"], string> = {
  user: "User",
  front: "Front",
  back: "Back",
  right: "Right",
  left: "Left",
  top: "Top",
  bottom: "Bottom",
};

/** Half sizes of the 3D plot box in world units, as in engine/src/scene.rs. */
export const BOX_HALF: V3 = [1, 1, 0.72];
export const unitBoxRadius = Math.hypot(...BOX_HALF);

/** Camera distance that fits a sphere of `radius`, by the narrower of the two fields of view. */
export function fitDist(radius: number, aspect = 1): number {
  const v = ((FOV / 2) * Math.PI) / 180;
  const half = aspect < 1 ? Math.atan(Math.tan(v) * aspect) : v;
  return (radius / Math.sin(half)) * 1.02;
}

export function defaultNav(radius = unitBoxRadius, aspect = 1): Nav {
  return {
    target: [0, 0, 0],
    yaw: -HALF + 0.65,
    pitch: 0.42,
    dist: fitDist(radius, aspect),
    ortho: false,
    autoOrtho: false,
    view: "user",
  };
}

/** Camera basis: right, up, and back (toward the camera). Well defined at the poles. */
export function basis(n: Pick<Nav, "yaw" | "pitch">): { right: V3; up: V3; back: V3 } {
  const c = Math.cos(n.pitch);
  const back: V3 = [c * Math.cos(n.yaw), c * Math.sin(n.yaw), Math.sin(n.pitch)];
  const right: V3 = [-Math.sin(n.yaw), Math.cos(n.yaw), 0];
  const up: V3 = [
    back[1] * right[2] - back[2] * right[1],
    back[2] * right[0] - back[0] * right[2],
    back[0] * right[1] - back[1] * right[0],
  ];
  return { right, up, back };
}

export function viewLabel(n: Nav): string {
  return `${LABEL[n.view]} ${n.ortho ? "Orthographic" : "Perspective"}`;
}

/** The engine's flat form: target xyz, yaw, pitch, dist, ortho, autoOrtho, view index. */
export function navToArray(n: Nav): Float64Array {
  return Float64Array.of(
    ...n.target,
    n.yaw,
    n.pitch,
    n.dist,
    n.ortho ? 1 : 0,
    n.autoOrtho ? 1 : 0,
    Math.max(0, VIEW_ORDER.indexOf(n.view)),
  );
}

export function navFromArray(a: ArrayLike<number>): Nav {
  return {
    target: [a[0]!, a[1]!, a[2]!],
    yaw: a[3]!,
    pitch: a[4]!,
    dist: a[5]!,
    ortho: !!a[6],
    autoOrtho: !!a[7],
    view: VIEW_ORDER[a[8]!] ?? "user",
  };
}

export function sameNav(a: Nav, b: Nav): boolean {
  return (
    a.yaw === b.yaw &&
    a.pitch === b.pitch &&
    a.dist === b.dist &&
    a.ortho === b.ortho &&
    a.autoOrtho === b.autoOrtho &&
    a.view === b.view &&
    a.target[0] === b.target[0] &&
    a.target[1] === b.target[1] &&
    a.target[2] === b.target[2]
  );
}

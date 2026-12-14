import { useRef } from "react";
import { cn } from "@/lib/utils";
import type { AxisKey } from "./data";
import { basis, type Nav, type V3, type ViewName } from "./engine";

const DEFAULT: Record<AxisKey, string> = { x: "#e06c75", y: "#8fbf3f", z: "#4a90d9" };
const AXES: { k: AxisKey; v: V3; pos: ViewName; neg: ViewName }[] = [
  { k: "x", v: [1, 0, 0], pos: "right", neg: "left" },
  { k: "y", v: [0, 1, 0], pos: "back", neg: "front" },
  { k: "z", v: [0, 0, 1], pos: "top", neg: "bottom" },
];
const R = 34;

/** Blender's navigation gizmo: click an axis ball to look down it, drag to orbit; hand, zoom, ortho, frame below. */
export function Gizmo({
  nav,
  axisColor,
  onSnap,
  onOrbit,
  onPan,
  onZoom,
  onToggleOrtho,
  onFrame,
  onDragState,
  wireframe,
  onWireframe,
  contours,
  onContours,
  autoRotate,
  onAutoRotate,
  onHome,
  onNextView,
  box,
  onBox,
}: {
  nav: Nav;
  axisColor: Partial<Record<AxisKey, string>>;
  onSnap: (v: ViewName) => void;
  onOrbit: (dx: number, dy: number) => void;
  onPan: (dx: number, dy: number) => void;
  onZoom: (dy: number) => void;
  onToggleOrtho: () => void;
  onFrame: () => void;
  onDragState: (on: boolean) => void;
  wireframe?: boolean;
  onWireframe?: () => void;
  contours?: boolean;
  onContours?: () => void;
  autoRotate?: boolean;
  onAutoRotate?: () => void;
  /** Back to the opening three-quarter view. */
  onHome?: () => void;
  /** Steps through front, right, back, left, top. */
  onNextView?: () => void;
  box?: boolean;
  onBox?: () => void;
}) {
  const { right, up, back } = basis(nav);
  const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const balls = AXES.flatMap((a) =>
    [1, -1].map((s) => {
      const v: V3 = [a.v[0] * s, a.v[1] * s, a.v[2] * s];
      return {
        key: `${a.k}${s}`,
        label: a.k.toUpperCase(),
        pos: s > 0,
        x: dot(v, right) * (R - 10),
        y: -dot(v, up) * (R - 10),
        z: dot(v, back),
        color: axisColor[a.k] ?? DEFAULT[a.k],
        view: s > 0 ? a.pos : a.neg,
      };
    }),
  ).sort((a, b) => a.z - b.z);

  return (
    <div className="pointer-events-none absolute top-2 right-2 flex flex-col items-center gap-1">
      <DragSurface
        onDrag={onOrbit}
        onDragState={onDragState}
        className="pointer-events-auto rounded-full hover:bg-ink/8"
      >
        <svg
          width={R * 2}
          height={R * 2}
          viewBox={`${-R} ${-R} ${R * 2} ${R * 2}`}
          role="img"
          aria-label="View gizmo"
        >
          {balls
            .filter((b) => b.pos)
            .map((b) => (
              <line
                key={`l${b.key}`}
                x1={0}
                y1={0}
                x2={b.x}
                y2={b.y}
                stroke={b.color}
                strokeWidth={2}
                opacity={b.z < -0.2 ? 0.55 : 1}
              />
            ))}
          {balls.map((b) => (
            // biome-ignore lint/a11y/useSemanticElements: an SVG hit target inside the gizmo
            <g
              key={b.key}
              role="button"
              tabIndex={-1}
              aria-label={`View from ${b.pos ? "+" : "-"}${b.label}`}
              className="cursor-pointer"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onSnap(b.view)}
            >
              <circle
                cx={b.x}
                cy={b.y}
                r={b.pos ? 7.5 : 6}
                fill={b.pos ? b.color : "transparent"}
                stroke={b.color}
                strokeWidth={b.pos ? 0 : 1.5}
                opacity={b.pos ? 1 : 0.7}
              />
              {b.pos && (
                <text
                  x={b.x}
                  y={b.y}
                  dy="0.35em"
                  textAnchor="middle"
                  fontSize={9}
                  fontWeight={700}
                  fill="#1b1b1a"
                  className="select-none"
                >
                  {b.label}
                </text>
              )}
            </g>
          ))}
        </svg>
      </DragSurface>
      <div className="pointer-events-auto flex flex-col gap-1.5" data-viewport-tools>
        <Tip label="Zoom: drag up or down">
          <DragSurface
            onDrag={(_, dy) => onZoom(dy)}
            onDragState={onDragState}
            label="Drag to zoom"
            className={BTN}
          >
            <ZoomGlyph />
          </DragSurface>
        </Tip>
        <Tip label="Pan: drag">
          <DragSurface
            onDrag={(dx, dy) => onPan(dx, dy)}
            onDragState={onDragState}
            label="Drag to pan"
            className={BTN}
          >
            <HandGlyph />
          </DragSurface>
        </Tip>
        <Tool
          label={
            nav.ortho ? "Orthographic: switch to perspective (5)" : "Perspective: switch to orthographic (5)"
          }
          onClick={onToggleOrtho}
        >
          {nav.ortho ? <OrthoGlyph /> : <PerspGlyph />}
        </Tool>
        <Tool label="Frame all (. or Home)" onClick={onFrame}>
          <FrameGlyph />
        </Tool>
        {onAutoRotate && (
          <Tool label="Auto-rotate (R)" on={!!autoRotate} onClick={onAutoRotate}>
            <SpinGlyph />
          </Tool>
        )}
        {onHome && (
          <Tool label="Three-quarter view" onClick={onHome}>
            <IsoGlyph />
          </Tool>
        )}
        {onNextView && (
          <Tool label="Next view: front, right, back, left, top" onClick={onNextView}>
            <CameraGlyph />
          </Tool>
        )}
        {onBox && (
          <Tool label="Shape only: hide box, walls, axes (Shift B)" on={!box} onClick={onBox}>
            <ShapeGlyph />
          </Tool>
        )}
        {onWireframe && (
          <Tool label="Wireframe on surfaces (Shift Z)" on={!!wireframe} onClick={onWireframe}>
            <WireGlyph />
          </Tool>
        )}
        {onContours && (
          <Tool label="Contour lines on surfaces (Shift C)" on={!!contours} onClick={onContours}>
            <ContourGlyph />
          </Tool>
        )}
      </div>
    </div>
  );
}

const BTN =
  "grid size-9 place-items-center rounded-control bg-surface-raised/80 text-ink-muted shadow-sm backdrop-blur hover:bg-surface-raised hover:text-ink cursor-pointer [&_svg]:size-[18px]";

const ON = "bg-accent/25 text-ink ring-1 ring-accent/50";

/** A label that slides out to the left of a viewport tool on hover or focus. */
function Tip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="group/tip relative">
      {children}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-full mr-2 -translate-y-1/2 rounded-control bg-ink px-2 py-1 text-xs whitespace-nowrap text-surface opacity-0 shadow-popover transition-opacity delay-150 group-focus-within/tip:opacity-100 group-hover/tip:opacity-100"
      >
        {label}
      </span>
    </div>
  );
}

function Tool({
  label,
  on,
  onClick,
  children,
}: {
  label: string;
  on?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Tip label={label}>
      <button
        type="button"
        aria-label={label}
        aria-pressed={on}
        className={cn(BTN, on && ON)}
        onClick={onClick}
      >
        {children}
      </button>
    </Tip>
  );
}

function DragSurface({
  onDrag,
  onDragState,
  className,
  label,
  children,
}: {
  onDrag: (dx: number, dy: number) => void;
  onDragState: (on: boolean) => void;
  className?: string;
  label?: string;
  children: React.ReactNode;
}) {
  const last = useRef<{ x: number; y: number } | null>(null);
  return (
    <div
      className={cn("touch-none select-none", className)}
      onPointerDown={(e) => {
        e.stopPropagation();
        if ((e.target as Element).closest("[role=button]")) return;
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
        last.current = { x: e.clientX, y: e.clientY };
        onDragState(true);
      }}
      onPointerMove={(e) => {
        if (!last.current) return;
        onDrag(e.clientX - last.current.x, e.clientY - last.current.y);
        last.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={() => {
        if (last.current) onDragState(false);
        last.current = null;
      }}
    >
      {children}
      {label && <span className="sr-only">{label}</span>}
    </div>
  );
}

const G = {
  width: 14,
  height: 14,
  viewBox: "0 0 16 16",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;
const ZoomGlyph = () => (
  <svg {...G} aria-hidden="true">
    <circle cx="7" cy="7" r="4.5" />
    <path d="M10.5 10.5 14 14M5 7h4M7 5v4" />
  </svg>
);
const HandGlyph = () => (
  <svg {...G} aria-hidden="true">
    <path d="M5 8V3.5a1 1 0 0 1 2 0V7m0-4.5v-.5a1 1 0 0 1 2 0V7m0-4a1 1 0 0 1 2 0v4.5m0-2.5a1 1 0 0 1 2 0V10a4.5 4.5 0 0 1-8 2.8L3 10.5a1.1 1.1 0 0 1 1.7-1.4L5 9.5" />
  </svg>
);
const PerspGlyph = () => (
  <svg {...G} aria-hidden="true">
    <path d="M5 4h6l3 9H2z" />
  </svg>
);
const OrthoGlyph = () => (
  <svg {...G} aria-hidden="true">
    <rect x="3" y="4" width="10" height="9" />
  </svg>
);
const FrameGlyph = () => (
  <svg {...G} aria-hidden="true">
    <path d="M2 5V2h3M11 2h3v3M14 11v3h-3M5 14H2v-3" />
    <circle cx="8" cy="8" r="2" />
  </svg>
);
const SpinGlyph = () => (
  <svg {...G} aria-hidden="true">
    <path d="M13 8a5 5 0 1 1-1.5-3.6M13 2.5v2.4h-2.4" />
  </svg>
);
const IsoGlyph = () => (
  <svg {...G} aria-hidden="true">
    <path d="M8 2.5 13 5v6l-5 2.5L3 11V5zM3 5l5 2.5L13 5M8 7.5v6" />
  </svg>
);
const CameraGlyph = () => (
  <svg {...G} aria-hidden="true">
    <rect x="2" y="5" width="9" height="7" rx="1" />
    <path d="m11 7.5 3-1.5v5l-3-1.5" />
  </svg>
);
const ShapeGlyph = () => (
  <svg {...G} aria-hidden="true">
    <rect x="1.5" y="1.5" width="13" height="13" strokeDasharray="2 2" opacity=".45" />
    <path d="M8 4 12 6.5v3.5L8 12.5 4 10V6.5z" fill="currentColor" fillOpacity=".35" />
  </svg>
);
const WireGlyph = () => (
  <svg {...G} aria-hidden="true">
    <path d="M2 5.5 8 3l6 2.5v5L8 13l-6-2.5zM2 5.5 8 8l6-2.5M8 8v5" />
  </svg>
);
const ContourGlyph = () => (
  <svg {...G} aria-hidden="true">
    <ellipse cx="8" cy="8" rx="6" ry="4.5" />
    <ellipse cx="8" cy="8" rx="3" ry="2" />
  </svg>
);

// Loads Austin's lab scripts, unmodified, in the order time_machine.html loads them.
// They are classic scripts that declare globals (`const fieldLab = ...`), so they run as <script>
// tags, and their top-level consts are read back through an indirect eval in global scope.
export const LAB_SCRIPTS = [
  "lab/model.js",
  "lab/camera.js",
  "lab/orbit-model.js",
  "lab/level8-model.js",
  "lab/clock-designs.js",
  "lab/temporal-sources.js",
  "lab/lab-readings.js",
  "lab/temporal-research.js",
  "lab/chamber-beam.js",
  "lab/emitted-pulse.js",
  "lab/temporal-crystal.js",
  "lab/designed-structures.js",
  "lab/stasis-wave.js",
  "lab/stasis-shells.js",
  "lab/stasis-focus.js",
  "lab/stasis-search.js",
  "lab/clock-rate-sweep-data.js",
  "lab/calm-chamber-data.js",
  "lab/calm-chamber.js",
] as const;

// viewer.js, clock-rate-experiments.js, layout.js and toolkit.js drive time_machine.html's DOM, so
// pages that want them embed the original page instead (see tmPage()).

export const tmUrl = (path: string) => `/tm/${path}`;
export const tmPage = (page: "index.html" | "temporal-mechanics.html" | "time_machine.html", hash = "") =>
  `${tmUrl(page)}${hash ? `#${hash}` : ""}`;

let loading: Promise<void> | null = null;

function inject(src: string) {
  return new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = tmUrl(src);
    s.async = false;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`failed to load ${src}`));
    document.head.appendChild(s);
  });
}

export function loadResearch(): Promise<void> {
  loading ??= LAB_SCRIPTS.reduce((p, src) => p.then(() => inject(src)), Promise.resolve());
  return loading;
}

/** A global declared by one of the lab scripts, e.g. research<"fieldLab">("fieldLab"). */
export function research<T = unknown>(name: string): T {
  // biome-ignore lint/security/noGlobalEval: reading a top-level const from a classic script
  const globalEval = eval;
  return globalEval(name) as T;
}

// Run from any directory with node tests/temporal-geometry.cjs.
// Prescribed slow sources, common time at infinity, leading material
// potential and ideal exterior magnet fields. All dimensions are SI.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = vm.createContext({});
const source = path.join(__dirname, 'temporal-field-lab', 'model.js');
vm.runInContext(fs.readFileSync(source, 'utf8'), root);
const L = vm.runInContext('fieldLab', root);
vm.runInContext(fs.readFileSync(path.join(path.dirname(source), 'chamber-beam.js'), 'utf8'), root);
const beam = vm.runInContext('chamberBeam', root);
const { G, C, TAU } = L;
const kg = L.chamberMass;
const clearance = 2 * 5 * L.envelope + .2;
const hourFactor = 3600 * G / C ** 2;
const origin = [0, 0, 0];
const mean = values => values.reduce((a, x) => a + x, 0) / values.length;
const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);
const add = (a, b) => a.map((x, i) => x + b[i]);
const sub = (a, b) => a.map((x, i) => x - b[i]);
const scale = (a, k) => a.map(x => k * x);
const length = a => Math.hypot(...a);
const unit = a => scale(a, 1 / length(a));
const distance = (a, b) => length(sub(a, b));
const rx = ([x, y, z], a) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
const rz = ([x, y, z], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];
const circle = (radius, a) => [radius * Math.cos(a), radius * Math.sin(a), 0];

function nearest(points) {
  return Math.min(...points.flatMap((p, i) => points.slice(i + 1).map(q => distance(p, q))));
}

function directions() {
  const signs = [-1, 1];
  const cube = signs.flatMap(x => signs.flatMap(y => signs.map(z => [x, y, z])));
  const q = 1 / Math.sqrt(2);
  const height = Math.sqrt(q / (2 + q)), horizontal = Math.sqrt(1 - height ** 2);
  const antiprism = Array.from({ length: 8 }, (_, i) => {
    const [x, y] = circle(horizontal, TAU * (i % 4) / 4 + (i >= 4 ? TAU / 8 : 0));
    return [x, y, i < 4 ? height : -height];
  });
  return { cube: cube.map(unit), ico: beam.directions, antiprism };
}

function shapeBodies(n, type, t) {
  const local = L.chamberLocal(t, 5);
  return n.flatMap((center, i) => local.map(({ p, r, share }) => {
    let offset = p;
    if (type === 'cube') offset = p.map((x, j) => x * Math.sign(center[j]));
    if (type === 'antiprism') offset = rz([p[0], p[1], p[2] * (i < 4 ? 1 : -1)], TAU * (i % 4) / 4 + (i < 4 ? 0 : TAU / 8));
    return { p: add(center, offset), r, m: share * kg };
  }));
}

function well(bodies, target) {
  let raw = 0, gap = Infinity;
  for (const { p, r, m } of bodies) {
    const d = distance(p, target);
    gap = Math.min(gap, d - r);
    if (d <= r) throw Error('A clock intersects a solid source.');
    raw += m / d;
  }
  return { lag: hourFactor * raw, gap };
}

function tidalNorm(points) {
  const tensor = [0, 1, 2].flatMap(i => [0, 1, 2].map(j => points.reduce((sum, p) => {
    const r = length(p);
    return sum + G * kg * (3 * p[i] * p[j] / r ** 2 - Number(i === j)) / r ** 3;
  }, 0)));
  return length(tensor);
}

function compareStatic(samples) {
  const { cube, antiprism } = directions();
  const baseline = L.configuration(2, 0);
  return ['research cube', 'fixed cube', 'square antiprism'].map((label, index) => {
    const geometry = index === 2 ? antiprism : cube;
    const R = clearance / nearest(geometry);
    const positions = geometry.map(p => scale(p, R));
    let gap = Infinity, centerGap = Infinity;
    const lag = [];
    for (let k = 0; k < samples; k++) {
      const t = 50 * k / samples;
      const bodies = index ? shapeBodies(positions, index === 2 ? 'antiprism' : 'cube', t) : L.snapshot(baseline, t / baseline.period).bodies;
      const center = well(bodies, origin);
      gap = Math.min(gap, nearest(index ? positions : L.placements(baseline, t).map(item => item.c)) - 2 * L.envelope * 5);
      centerGap = Math.min(centerGap, center.gap);
      lag.push(center.lag);
    }
    return { design: label, massKg: kg * 8, R: index ? R : undefined, minEnvelopeGap: gap,
      actualMinClockClearance: centerGap, mean: mean(lag), swingPP: Math.max(...lag) - Math.min(...lag),
      monopoleTidalFrobenius: index ? tidalNorm(positions) : undefined };
  });
}

function orthogonalProjection(rows) {
  const basis = [];
  for (const row of rows) {
    const residual = basis.reduce((x, q) => sub(x, scale(q, dot(x, q))), row);
    if (length(residual) > 1e-10) basis.push(unit(residual));
  }
  return value => basis.reduce((x, q) => sub(x, scale(q, dot(x, q))), value);
}

function summarizeExposure(lagChanges, period) {
  const extraLagPerHour = mean(lagChanges);
  // Integrate the periodic rate after removing its mean. The mean is the
  // part of the clock offset that accumulates on each repetition.
  const secondsPerSample = period / lagChanges.length;
  let offset = 0, minimum = 0, maximum = 0;
  for (const [i, rate] of lagChanges.entries()) {
    const next = lagChanges[(i + 1) % lagChanges.length];
    offset += ((rate + next) / 2 - extraLagPerHour) * secondsPerSample / 3600;
    minimum = Math.min(minimum, offset);
    maximum = Math.max(maximum, offset);
  }
  return { extraLagPerHour, extraLagPerCycle: extraLagPerHour * period / 3600,
    accumulatedOscillationPeakToPeak: maximum - minimum };
}

const ROCKING_PERIOD = 50;
const rotateShell = beam.directionAt;

function quietCenterConstraints(directions) {
  return [directions.map(() => 1), ...[0, 1, 2].map(j => directions.map(n => n[j])),
    ...[[0, 0], [1, 1], [0, 1], [0, 2], [1, 2]].map(([i, j]) => directions.map(n => n[i] * n[j]))];
}

function phaseShell(samples) {
  const { ico } = directions();
  const stroke = .25, R = clearance / nearest(ico) + stroke;
  const angular = TAU / 5, rClock = .43 * R;
  const period = ROCKING_PERIOD;
  const rows = quietCenterConstraints(ico);
  const project = orthogonalProjection(rows);
  const steps = Array.from({ length: samples }, (_, i) => period * i / samples);
  const path = t => circle(rClock, angular * t);
  const templates = steps.map(t => {
    const target = path(t);
    return ico.map(n => {
      const direction = rotateShell(n, t), delta = sub(target, scale(direction, R));
      return dot(delta, direction) / length(delta) ** 3;
    });
  });
  let best;
  for (let m = 1; m <= 6; m++) {
    const basis = [Math.cos, Math.sin].map(trig => project(ico.map((_, i) => mean(templates.map((row, k) =>
      row[i] * trig(m * angular * steps[k]))))));
    const score = Math.hypot(...basis.flat());
    if (!best || score > best.score) best = { order: m, score, weights: basis.map(row => scale(row, stroke / score)) };
  }
  const { order, score, weights: [a, b] } = best;
  let gap = Infinity, clear = Infinity;
  const addition = [], center = [], fixed = [], unphased = [];
  const nearPoint = [rClock, 0, 0], farPoint = [10 * R, 0, 0];
  const nearExposure = [], farExposure = [], movingExposure = [];
  const remoteProbes = [[0, rClock, 0], [0, 0, rClock], [2 * R, 0, 0], [5 * R, 0, 0], [10 * R, 0, 0]]
    .map(point => ({ point, values: [] }));
  for (const t of steps) {
    const c = Math.cos(order * angular * t), s = Math.sin(order * angular * t);
    const positions = sign => ico.map((n, i) => scale(rotateShell(n, t), R + sign * (a[i] * c + b[i] * s)));
    const forward = shapeBodies(positions(1), 'ico', t), reverse = shapeBodies(positions(-1), 'ico', t);
    const control = shapeBodies(positions(0), 'ico', t);
    const p = path(t), wPlus = well(forward, p), wMinus = well(reverse, p);
    const cPlus = well(forward, origin), cMinus = well(reverse, origin);
    const fPlus = well(forward, nearPoint), fMinus = well(reverse, nearPoint);
    nearExposure.push(fPlus.lag - well(control, nearPoint).lag);
    farExposure.push(well(forward, farPoint).lag - well(control, farPoint).lag);
    movingExposure.push(wPlus.lag - well(control, p).lag);
    addition.push((wPlus.lag - wMinus.lag) / 2);
    center.push((cPlus.lag - cMinus.lag) / 2);
    fixed.push((fPlus.lag - fMinus.lag) / 2);
    for (const probe of remoteProbes) probe.values.push((well(forward, probe.point).lag - well(reverse, probe.point).lag) / 2);
    unphased.push((wPlus.lag + wMinus.lag) / 2);
    gap = Math.min(gap, nearest(positions(1)) - 2 * L.envelope * 5, nearest(positions(-1)) - 2 * L.envelope * 5);
    clear = Math.min(clear, wPlus.gap, wMinus.gap, cPlus.gap, cMinus.gap, fPlus.gap, fMinus.gap);
  }
  return { design: 'phase-driven icosahedron', samples, radius: R, clockRadius: rClock, clockSpeed: rClock * angular,
    harmonic: order, frequencyHz: order / 5, maxIndividualStroke: Math.max(...a.map((x, i) => Math.hypot(x, b[i]))),
    minChamberEnvelopeGap: gap, minClockSolidGap: clear, materialPotentialLag: mean(unphased),
    fixedClockSignedMean: mean(fixed), centerSignedMean: mean(center), fixedClockSwingPP: Math.max(...fixed) - Math.min(...fixed),
    matchedClockSignedMean: mean(addition), phaseReversedClockDifference: 2 * mean(addition),
    sustainedExposure: { periodSeconds: period, nearHeld: { distance: rClock, ...summarizeExposure(nearExposure, period) },
      farHeld: { distance: 10 * R, ...summarizeExposure(farExposure, period) },
      phaseFollowing: { radius: rClock, ...summarizeExposure(movingExposure, period) } },
    firstOrderMonopolePrediction: hourFactor * kg * stroke * score,
    otherFixedProbes: remoteProbes.map(({ point, values }) => ({ positionM: point, swingPP: Math.max(...values) - Math.min(...values) })),
    linearMomentResidualM: Math.max(...rows.flatMap(row => [Math.abs(dot(a, row)), Math.abs(dot(b, row))])),
    coefficientsM: [a, b] };
}

// Target one Fourier component of the held-clock reading at a specified
// position and place nulls in that component at two off-axis clocks. Keep
// the original stroke budget and the linear center moment constraints.
function heldClockFocus(samples, prior) {
  const { ico } = directions(), R = prior.radius, count = ico.length, period = ROCKING_PERIOD;
  const target = [2 * R, 0, 0], controlY = [0, 2 * R, 0], controlZ = [0, 0, 2 * R];
  const frames = Array.from({ length: samples }, (_, j) => {
    const t = period * j / samples, angle = TAU * prior.frequencyHz * t;
    return { t, cos: Math.cos(angle), sin: Math.sin(angle), directions: ico.map(n => rotateShell(n, t)) };
  });
  function response(point) {
    const real = Array(2 * count).fill(0), imaginary = Array(2 * count).fill(0);
    for (const { cos, sin, directions } of frames) {
      for (const [j, direction] of directions.entries()) {
        const delta = sub(point, scale(direction, R));
        const k = dot(delta, direction) / length(delta) ** 3;
        real[j] += k * cos * cos;
        real[j + count] += k * sin * cos;
        imaginary[j] += k * cos * sin;
        imaginary[j + count] += k * sin * sin;
      }
    }
    return [scale(real, 2 / samples), scale(imaginary, 2 / samples)];
  }
  const zeros = Array(count).fill(0);
  const constraints = quietCenterConstraints(ico).flatMap(row => [[...row, ...zeros], [...zeros, ...row]]);
  constraints.push(...response(controlY), ...response(controlZ));
  const project = orthogonalProjection(constraints);
  const [real, imaginary] = response(target).map(project);
  const angle = .5 * Math.atan2(2 * dot(real, imaginary), dot(real, real) - dot(imaginary, imaginary));
  const weights = scale(unit(add(scale(real, Math.cos(angle)), scale(imaginary, Math.sin(angle)))), .25);
  const coefficients = [weights.slice(0, count), weights.slice(count)];
  const probes = [target, controlY, controlZ, [10 * R, 0, 0]];
  // Every solid moves by at most the allowed chamber stroke. The reverse
  // triangle inequality bounds its change in 1/d for every choice of phase.
  const minimumQuietDistance = length(target) - R - 5 * L.envelope;
  const maximumTargetRateChange = hourFactor * count * kg * .25 / (minimumQuietDistance * (minimumQuietDistance - .25));
  function trial([a, b]) {
    const history = probes.map(() => []);
    let clearanceM = Infinity;
    for (const { t, cos, sin, directions } of frames) {
      const positions = directions.map((n, i) => scale(n, R + a[i] * cos + b[i] * sin));
      const active = shapeBodies(positions, 'ico', t);
      const baseline = shapeBodies(directions.map(n => scale(n, R)), 'ico', t);
      clearanceM = Math.min(clearanceM, nearest(positions) - 2 * L.envelope * 5);
      for (const [i, probe] of probes.entries()) history[i].push(well(active, probe).lag - well(baseline, probe).lag);
    }
    return { clearanceM, readings: history.map((values, i) => ({ positionM: probes[i],
      amplitudeAtDriveFrequency: 2 * Math.hypot(mean(values.map((v, j) => v * frames[j].cos)),
        mean(values.map((v, j) => v * frames[j].sin))), ...summarizeExposure(values, period) })) };
  }
  return { frequencyHz: prior.frequencyHz, maximumTargetRateChange, coefficientsM: coefficients,
    retuned: trial(coefficients), originalPhasing: trial(prior.coefficientsM) };
}

function frequencySweep(samples, shell, focus, frequenciesHz, rotate = rotateShell) {
  const { ico } = directions();
  const period = ROCKING_PERIOD;
  const probes = [[2 * shell.radius, 0, 0], [shell.clockRadius, 0, 0]];
  const bodies = L.chamberLocal(0, 5);
  const bodyFactors = bodies.map(({ share }) => hourFactor * kg * share);
  const frameSize = ico.length * bodies.length;
  const probeGeometry = probes.map(point => ({ point, distances: new Float64Array(samples * frameSize),
    radialOffsets: new Float64Array(samples * frameSize) }));

  for (let i = 0; i < samples; i++) {
    const time = period * i / samples;
    const local = L.chamberLocal(time, 5);
    for (const [j, vertex] of ico.entries()) {
      const direction = rotate(vertex, time);
      const center = scale(direction, shell.radius);
      for (const [k, body] of local.entries()) {
        const index = i * frameSize + j * bodies.length + k;
        const position = add(center, body.p);
        for (const { point, distances, radialOffsets } of probeGeometry) {
          const offset = sub(position, point);
          distances[index] = length(offset);
          radialOffsets[index] = dot(offset, direction);
        }
      }
    }
  }

  const [a, b] = focus.coefficientsM;
  const maxStrokeM = Math.max(...a.map((value, i) => Math.hypot(value, b[i])));
  const readings = frequenciesHz.map(frequencyHz => {
    if (Math.abs(frequencyHz * period - Math.round(frequencyHz * period)) > 1e-10) {
      throw Error('Sweep frequencies must repeat with the array over one window.');
    }
    const results = probeGeometry.map(({ point, distances, radialOffsets }) => {
      let total = 0, reversed = 0, cosine = 0, sine = 0;
      for (let i = 0; i < samples; i++) {
        const angle = TAU * frequencyHz * period * i / samples;
        const cos = Math.cos(angle), sin = Math.sin(angle);
        let on = 0, opposite = 0;
        for (let j = 0; j < ico.length; j++) {
          const shift = a[j] * cos + b[j] * sin;
          for (let k = 0; k < bodies.length; k++) {
            const index = i * frameSize + j * bodies.length + k;
            const d0 = distances[index];
            on += bodyFactors[k] * beam.inverseDistanceChange(d0, radialOffsets[index], shift);
            opposite += bodyFactors[k] * beam.inverseDistanceChange(d0, radialOffsets[index], -shift);
          }
        }
        total += on;
        reversed += opposite;
        cosine += on * cos;
        sine += on * sin;
      }
      return { positionM: point, extraLagPerHour: total / samples,
        phaseReversedExtraLagPerHour: reversed / samples,
        amplitudeAtDriveFrequency: 2 * Math.hypot(cosine, sine) / samples };
    });
    return { frequencyHz, target: results[0], inside: results[1] };
  });
  return { periodSeconds: period, samples, maxStrokeM, readings };
}

// An imposed clock law, q=sqrt(1-2 A cos(w t)), paired at opposite
// phases. Rationalization keeps its O(A^2) mean above roundoff at tiny A.
function hypotheticalClockWave(frequencyHz, amplitudeFromArray) {
  function meanLag(amplitude) {
    return 3600 * mean(Array.from({ length: 2048 }, (_, j) => {
      const z = 2 * amplitude * Math.cos(TAU * (j + .5) / 2048);
      const product = Math.sqrt(1 - z * z);
      const pairedRate = Math.sqrt((1 + product) / 2);
      return z * z / (2 * (1 + product) * (1 + pairedRate));
    }));
  }
  function amplitudeFor(lag) {
    let lo = 0, hi = .5;
    for (let j = 0; j < 54; j++) {
      const mid = (lo + hi) / 2;
      if (meanLag(mid) < lag) lo = mid;
      else hi = mid;
    }
    return hi;
  }
  // Scalar Helmholtz Bessel mode at 30 degrees, J0(k_perp rho).
  const firstBesselZero = 2.404825557695773;
  const radialWaveNumber = TAU * frequencyHz * Math.sin(Math.PI / 6) / C;
  return { frequencyHz, wavelengthM: C / frequencyHz, conicalModeAngleDegrees: 30,
    firstZeroRadiusM: firstBesselZero / radialWaveNumber,
    lowestFirstZeroRadiusMAsConeApproachesNinetyDegrees: firstBesselZero * C / (TAU * frequencyHz),
    firstZeroRadiusOneMetreRequiresHzAtThirtyDegrees: firstBesselZero * C / (TAU * Math.sin(Math.PI / 6)),
    additionalLagAtArrayAmplitudeIfSquareRootLawApplies: meanLag(amplitudeFromArray),
    additionalLagForLinearClockLaw: 0,
    amplitudeForOneSecondLagPerHour: amplitudeFor(1), amplitudeForOneMinuteLagPerHour: amplitudeFor(60) };
}

// Positive-pressure isotropic fluid with p = epsilon - epsilon_0. In
// dimensionless units G = c = epsilon_0 = 1. Integrate to p = 0; across
// the surface the exterior is Schwarzschild. The central lapse follows
// from the exact enthalpy integral for this equation of state.
function causalStar(pc, step) {
  let r = step / 4;
  let state = [4 * Math.PI * (1 + pc) * r ** 3 / 3, pc - 2 * Math.PI * (1 + 2 * pc) * (1 + 4 * pc) * r * r / 3];
  let maxCompactness = 2 * state[0] / r;
  function slope(radius, [mass, pressure]) {
    const f = 1 - 2 * mass / radius;
    if (f <= 0) throw Error('TOV step crossed 2m/r = 1.');
    return [4 * Math.PI * radius * radius * (1 + pressure),
      -(1 + 2 * pressure) * (mass + 4 * Math.PI * radius ** 3 * pressure) / (radius * radius * f)];
  }
  function advance(h) {
    const a = slope(r, state), b = slope(r + h / 2, add(state, scale(a, h / 2)));
    const c = slope(r + h / 2, add(state, scale(b, h / 2))), d = slope(r + h, add(state, scale(c, h)));
    return state.map((value, i) => value + h * (a[i] + 2 * b[i] + 2 * c[i] + d[i]) / 6);
  }
  while (state[1] > 0 && r < 1) {
    const next = advance(step);
    let h = step;
    if (next[1] <= 0) {
      let low = 0, high = step;
      for (let i = 0; i < 48; i++) {
        const middle = (high + low) / 2;
        if (advance(middle)[1] > 0) low = middle;
        else high = middle;
      }
      h = high;
    }
    state = h === step ? next : advance(h);
    r += h;
    maxCompactness = Math.max(maxCompactness, 2 * state[0] / r);
  }
  const mass = state[0], surface = 2 * mass / r;
  return { pc, mass, radius: r, surface, maxCompactness, centralSecondsPerHour: 3600 * Math.sqrt((1 - surface) / (1 + 2 * pc)) };
}

// Compare the same compactness at each spherical boundary. This exact
// static Israel-shell example is a redshift check, not a claim of stability
// to angular perturbations of the support structure.
function heldShells(count, u=.6, radiusRatio=2, soundSpeedSquared=.8) {
  const fOutside = 1 - u;
  const interfaces = Array.from({ length: count }, (_, i) => {
    const insideCompactness = i ? u / radiusRatio : 0, fInside = 1 - insideCompactness;
    const a = Math.sqrt(fInside), b = Math.sqrt(fOutside);
    const stressRatio = (1 / (a * b) - 1) / 4;
    const jump = a - b, massDifference = (u - insideCompactness) / 2;
    // Surface conservation gives m_s'=-8 pi r p. Differentiate
    // V=1-(m_-+m_+)/r-(m_s/2r)^2-(Delta m/m_s)^2 at r=R=1.
    const first = -2 * stressRatio * jump;
    const second = jump * (-2 * stressRatio + 4 * soundSpeedSquared * (1 + stressRatio));
    const curvature = -u - insideCompactness - ((first - jump) ** 2 + jump * (second - 2 * first + 2 * jump)) / 2
      - (massDifference / jump) ** 2 * (6 * (first / jump) ** 2 - 2 * second / jump);
    return { lapseMultiplier: b / a, stressRatio, curvature };
  });
  return { count, maximum2GMOverRc2: u, minMetricF: fOutside,
    largestPressureToSurfaceEnergy: Math.max(...interfaces.map(shell => shell.stressRatio)),
    minRadialStabilityCurvature: Math.min(...interfaces.map(shell => shell.curvature)),
    centralSecondsPerHour: 3600 * interfaces.reduce((product, shell) => product * shell.lapseMultiplier, 1) };
}

function radicalInverse(value, base) {
  let multiplier = 1 / base, result = 0;
  for (; value > 0; value = Math.floor(value / base), multiplier /= base) result += (value % base) * multiplier;
  return result;
}

function magneticPair(samples) {
  const mu0 = 1.25663706212e-6, r = .07 * Math.cbrt(2 / 3), pole = 1.4;
  const p = [[-.35, 0, 0], [.35, 0, 0]], target = [0, .10, 0];
  const orientations = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], bFactor = .5 * pole * r ** 3;
  const weight = 3600 * G / (mu0 * C ** 4);
  const self = [0, 0, 0], cross = Array(9).fill(0);
  function fields(offset, distanceToMagnet) {
    const n = scale(offset, 1 / distanceToMagnet), factor = bFactor / distanceToMagnet ** 3;
    return orientations.map(axis => scale(sub(scale(n, 3 * dot(n, axis)), axis), factor));
  }
  for (let j = 1; j <= samples; j++) {
    const radius = r / Math.sqrt(radicalInverse(j, 2));
    const z = 2 * radicalInverse(j, 3) - 1, a = TAU * radicalInverse(j, 5), t = Math.sqrt(1 - z * z);
    const offset = scale([t * Math.cos(a), t * Math.sin(a), z], radius);
    for (const center of p) {
      const x = add(center, offset), offsets = p.map(y => sub(x, y)), distances = offsets.map(length);
      if (distances.some(d => d < r)) continue;
      const pdf = r * r / (4 * Math.PI) * (distances[0] ** -5 + distances[1] ** -5);
      const factor = 1 / (distance(x, target) * pdf);
      const [u, v] = offsets.map((offset, i) => fields(offset, distances[i]));
      for (let k = 0; k < 3; k++) self[k] += (dot(u[k], u[k]) + dot(v[k], v[k])) * factor;
      for (let k = 0; k < 3; k++) for (let l = 0; l < 3; l++) cross[3 * k + l] += 2 * dot(u[k], v[l]) * factor;
    }
  }
  const analytic = orientations.map(axis => p.reduce((sum, center) => sum + 3600 * L.dipoleLag({ p: center, r, axis }, ...target, pole), 0));
  const pair = cross.map(x => x * weight / (2 * samples));
  const axes = self.map(x => x * weight / (2 * samples));
  const overlapFor = (a, b) => sumProducts(a, b, pair);
  const orientationAt = (fx, fz, t, phase = 0) => rz(rx([0, 0, 1], TAU * fx * t + phase), TAU * fz * t);
  const pairedRates = (fx, fz, phase = 0) => mean(Array.from({ length: 1024 }, (_, j) => {
    const t = 2 * j / 1024;
    return overlapFor(orientationAt(2, 2.5, t), orientationAt(fx, fz, t, phase));
  }));
  return { design: 'exterior field of two permanent magnets', samplesPerMagnet: samples, poleT: pole, analyticSelf: analytic, integratedSelf: axes,
    sameFrequencyCrossMean: (pair[0] + pair[8]) / 2, oppositePhaseCrossMean: -(pair[0] + pair[8]) / 2,
    dualAxisSharedHalfHzSideband: pairedRates(3, 3.5), dualAxisSharedSidebandPhaseReversed: pairedRates(3, 3.5, Math.PI),
    dualAxisDisjointSpectra: pairedRates(3, 4), pairHarmonicsMatrix: pair,
    phaseAveragedSelf: (axes[0] + axes[2]) / 2 };
}

function sumProducts(a, b, matrix) {
  return a.reduce((sum, x, i) => sum + x * dot(b, matrix.slice(i * 3, i * 3 + 3)), 0);
}

// Run with --lab-data to regenerate the static browser dataset from this test.
const exportLabData = process.argv.includes('--lab-data');
const fine = Number(process.argv.slice(2).find(arg => arg !== '--lab-data') ?? 4000);
if (!Number.isSafeInteger(fine) || fine < 100 || fine % 2) throw Error('Pass an even sample count of 100 or more.');
const coarseShell = phaseShell(fine / 2), fineShell = phaseShell(fine);
const focus = heldClockFocus(fine, fineShell);
const focusCoarse = heldClockFocus(fine / 2, coarseShell);
const onTarget = focus.retuned.readings[0];
const frequencies = [...Array.from({ length: 50 }, (_, i) => (i + 1) / ROCKING_PERIOD), 2, 5, 10, 20];
const sweepSamples = Math.max(8000, fine);
const sweep = frequencySweep(sweepSamples, fineShell, focus, frequencies);
const sweepCheck = frequencySweep(sweepSamples / 2, fineShell, focus, [.02, .16, .6, 1, 5, 20]);
const sweepWithoutFastRocking = frequencySweep(sweepSamples, fineShell, focus, [.16, .32, .6, 2],
  (vertex, time) => beam.directionAt(vertex, time, false));
const assumedWave = hypotheticalClockWave(focus.frequencyHz, onTarget.amplitudeAtDriveFrequency / 3600);
assert(Math.abs(sweep.readings.find(row => row.frequencyHz === .6).target.extraLagPerHour - onTarget.extraLagPerHour) < 5e-25);
for (const coarse of sweepCheck.readings) {
  const checked = sweep.readings.find(row => row.frequencyHz === coarse.frequencyHz);
  for (const probe of ['target', 'inside']) {
    assert(Math.abs(checked[probe].extraLagPerHour - coarse[probe].extraLagPerHour) <
      Math.max(5e-25, .03 * Math.abs(checked[probe].extraLagPerHour)));
  }
}

if (exportLabData) {
  const source = L.configuration(1, 0, true);
  const data = { ...sweep, without016HzRocking: sweepWithoutFastRocking.readings,
    radiusM: fineShell.radius, coefficientsM: focus.coefficientsM,
    massKg: 12 * kg, widthM: 2 * (fineShell.radius + sweep.maxStrokeM + L.research.s * L.envelope),
    benchMassKg: 12 * source.mass, benchLengthScale: source.scale / L.research.s,
    scalarBeam: { frequencyHz: assumedWave.frequencyHz, firstZeroRadiusM: assumedWave.firstZeroRadiusM,
      amplitudeForOneSecondLagPerHour: assumedWave.amplitudeForOneSecondLagPerHour } };
  fs.writeFileSync(1, '// Generated by node tests/temporal-geometry.cjs --lab-data 8000\n' +
    'const clockRateSweepData = ' + JSON.stringify(data) + ';\n');
  return;
}
const packing = compareStatic(fine);
const fluid = causalStar(1.5, .0001), coarseFluid = causalStar(1.5, .0002);
const turningPoint = Array.from({ length: 101 }, (_, i) => causalStar(.05 + .04 * i, .0004))
  .reduce((best, candidate) => candidate.mass > best.mass ? candidate : best);
const baselineMagnetic = magneticPair(2 ** 18), coarseMagnetic = magneticPair(2 ** 16);
const checks = {
  maximumChamberCompactness: 2 * G * (kg * 40 / 6 / 40.4) / (C ** 2 * (.07 * Math.cbrt(2 / 3) * 5)),
  chamberArrayMassCompactness: 2 * G * 12 * kg / (C ** 2 * fineShell.radius),
  phaseDifferenceRadAt429THz: TAU * 4.29e14 * fineShell.phaseReversedClockDifference,
};
assert(packing[2].mean > packing[1].mean && packing[2].minEnvelopeGap >= .2 - 1e-12);
assert(fineShell.minClockSolidGap > 0 && fineShell.minChamberEnvelopeGap > .2);
assert(focus.retuned.clearanceM >= .2 - 1e-12);
assert(Math.abs(onTarget.extraLagPerHour) <= focus.maximumTargetRateChange);
assert(Math.abs(onTarget.amplitudeAtDriveFrequency / focusCoarse.retuned.readings[0].amplitudeAtDriveFrequency - 1) < .02);
assert(assumedWave.amplitudeForOneSecondLagPerHour > .03 && assumedWave.amplitudeForOneSecondLagPerHour < .04);
assert(Math.abs(fineShell.matchedClockSignedMean / coarseShell.matchedClockSignedMean - 1) < .015);
assert(Math.abs(fineShell.centerSignedMean) < .001 * fineShell.matchedClockSignedMean);
assert(Math.abs(baselineMagnetic.integratedSelf[0] / baselineMagnetic.analyticSelf[0] - 1) < .002);
assert(Math.abs(baselineMagnetic.phaseAveragedSelf / coarseMagnetic.phaseAveragedSelf - 1) < .002);
assert(Math.abs(baselineMagnetic.dualAxisDisjointSpectra) < 1e-4 * Math.abs(baselineMagnetic.dualAxisSharedHalfHzSideband));
assert(Math.abs(baselineMagnetic.dualAxisSharedSidebandPhaseReversed / baselineMagnetic.dualAxisSharedHalfHzSideband + 1) < 1e-5);
assert(Math.abs(fluid.centralSecondsPerHour - coarseFluid.centralSecondsPerHour) < .02);
assert(fluid.maxCompactness < 1 && fluid.pc < turningPoint.pc && Math.abs(turningPoint.mass - .08513) < .00005);
console.log(JSON.stringify({ staticComparisons: packing, phaseDrivenIcosahedron: fineShell,
  stationaryClockFocus: focus, clockWaveFrequencySweep: { ...sweep, without016HzRocking: sweepWithoutFastRocking.readings },
  hypotheticalPropagatingClockWave: assumedWave, checks,
  coarseShellMatchedLag: coarseShell.matchedClockSignedMean, magnetic: baselineMagnetic, coarseMagnetic,
  causalFluidReference: fluid, maximumMassOnScannedFluidSequence: turningPoint,
  exactStaticShellReference: [1, 8, 16].map(n => heldShells(n)) }, null, 2));

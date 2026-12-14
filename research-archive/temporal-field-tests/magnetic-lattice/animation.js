'use strict';

const experiment = ringExperiment;
const play = document.getElementById('play');
const timeInput = document.getElementById('time');
const timeReadout = document.getElementById('time-readout');
const frameSelect = document.getElementById('frame');
const nudgeSelect = document.getElementById('nudge');
const colors = ['#f397a4', '#f5c27a', '#88dccb'];
const descriptions = [
  'Mutual gravity sets the motion.',
  'Each link has a Jupiter-scale dipole cap.',
  'Active links with a much larger dipole cap.',
];
const tau = 2 * Math.PI;
const integer = new Intl.NumberFormat(undefined, {maximumFractionDigits: 0});
let time = 0;
let playing = false;
let lastTick = null;
let animationRequest = null;
let limit;
let maximumPct;

const elements = experiment.cases.map((simulation, index) => {
  const card = document.getElementById('case-template').content.firstElementChild.cloneNode(true);
  card.style.setProperty('--case-color', colors[index]);
  card.querySelector('h3').textContent = simulation.label;
  card.querySelector('header p').textContent = descriptions[index];
  const canvas = card.querySelector('canvas');
  canvas.setAttribute('aria-label', simulation.label + ' orbit animation');
  const metrics = Object.fromEntries([...card.querySelectorAll('[data-metric]')].map(el => [el.dataset.metric, el]));
  document.getElementById('cases').append(card);
  return {simulation, canvas, metrics, status: card.querySelector('.case-state'), color: colors[index]};
});
const chart = document.getElementById('chart');
document.getElementById('radius').textContent = integer.format(experiment.radiusKm) + ' km';
document.getElementById('mass-ratio').textContent = experiment.centralMassRatio + ' to 1';
document.getElementById('period').textContent = experiment.periodHours.toFixed(2) + ' h';
document.getElementById('spacing').textContent = integer.format(experiment.neighborDistanceKm) + ' km';

function writeFinding(heading, message) {
  const item = document.createElement('div');
  const title = document.createElement('h3');
  title.textContent = heading;
  const body = document.createElement('p');
  body.textContent = message;
  item.append(title, body);
  document.getElementById('findings').append(item);
}

function describeOutcome(run) {
  const {firstOverFiveOrbits, endOrbits, maxErrorPct} = run.summary;
  if (run.contact) return 'A pair of body envelopes reached contact at ' + endOrbits.toFixed(2) + ' reference orbits.';
  if (firstOverFiveOrbits !== null) {
    return 'Spacing error passed 5% at ' + firstOverFiveOrbits.toFixed(2) + ' reference orbits.';
  }
  return 'Spacing error peaked at ' + maxErrorPct.toPrecision(3) + '% over ' + endOrbits + ' reference orbits.';
}

function selectExperiment() {
  pause();
  const smaller = nudgeSelect.value === 'small';
  const simulations = smaller ? experiment.smallerCases : experiment.cases;
  elements.forEach((item, index) => { item.simulation = simulations[index]; });
  document.getElementById('start-nudge').textContent = smaller ? experiment.smallerNudgeKm : experiment.nudgeKm;
  limit = Math.max(...simulations.map(item => item.summary.endOrbits));
  maximumPct = 10 ** Math.ceil(Math.log10(Math.max(10, ...simulations.map(run => run.summary.maxErrorPct))));
  timeInput.max = limit;
  time = 0;

  const [gravity, jupiter, ideal] = simulations;
  const gravityEnd = gravity.summary.endOrbits.toFixed(2);
  const jupiterEnd = jupiter.summary.endOrbits.toFixed(2);
  const comparison = gravity.contact && jupiter.contact && gravityEnd === jupiterEnd
    ? 'Both runs reached contact at ' + gravityEnd + ' reference orbits.'
    : 'Gravity alone reached ' + gravityEnd + ' orbits. Jupiter-scale feedback reached ' + jupiterEnd + '.';
  document.getElementById('findings').replaceChildren();
  writeFinding('Jupiter-scale magnets', 'Their capped force at the nominal spacing was ' +
    experiment.jupiterForceRatio.toExponential(2) + ' times the pair’s gravity. ' + comparison);
  writeFinding('Stronger feedback', describeOutcome(ideal) + ' The cap assumed dipole moments ' +
    integer.format(experiment.idealMomentAm2 / experiment.jupiterMomentAm2) + ' times Jupiter’s at each end of a link.');
  writeFinding('The gap clock', 'With idealized feedback its lag ranged from ' +
    ideal.summary.minLagUsPerHour.toFixed(3) + ' to ' + ideal.summary.maxLagUsPerHour.toFixed(3) +
    ' microseconds per distant hour. The clock is held on its assigned path.');
  document.getElementById('convergence').textContent =
    'I halved the RK4 integration step. The largest position differences before the ' +
    '5% spacing threshold or 12 reference orbits were ' +
    simulations.map(run => (run.convergenceKm * 1000).toPrecision(2) + ' m (' + run.label + ')').join(', ') + '.';
  redraw();
}

for (const item of elements) {
  const row = document.createElement('span');
  const stroke = document.createElement('i');
  stroke.style.setProperty('--case-color', item.color);
  if (item.simulation.key === 'jupiter') stroke.classList.add('dotted');
  row.append(stroke, item.simulation.label);
  document.getElementById('legend').append(row);
}

function context(canvas) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const density = Math.min(window.devicePixelRatio || 1, 2);
  const pixelsWide = Math.round(width * density);
  const pixelsHigh = Math.round(height * density);
  if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
    canvas.width = pixelsWide;
    canvas.height = pixelsHigh;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(density, 0, 0, density, 0, 0);
  ctx.clearRect(0, 0, width, height);
  return {ctx, width, height};
}

function getPose(simulation) {
  const frames = simulation.frames;
  const last = frames.at(-1);
  if (time >= last.orbit) return last;
  let right = Math.min(Math.floor(time * 48) + 1, frames.length - 1);
  if (frames[right].orbit < time) right = frames.length - 1;
  const a = frames[right - 1];
  const b = frames[right];
  const t = (time - a.orbit) / (b.orbit - a.orbit);
  const blend = key => a[key] === null || b[key] === null ? null : a[key] + (b[key] - a[key]) * t;
  return {
    positions: a.positions.map(([x, y], i) => [
      x + (b.positions[i][0] - x) * t,
      y + (b.positions[i][1] - y) * t,
    ]),
    orbit: time, errorPct: blend('errorPct'), minGapKm: blend('minGapKm'),
    lagUsPerHour: blend('lagUsPerHour'), elapsedLagUs: blend('elapsedLagUs'),
  };
}

function disk(ctx, x, y, radius, fill, stroke) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, tau);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
}

function drawRing(item) {
  const {simulation, canvas, metrics, status, color} = item;
  const frame = getPose(simulation);
  const {ctx, width, height} = context(canvas);
  const scale = Math.min(width, height) * .38;
  const origin = [width / 2, height / 2];
  const angle = frameSelect.value === 'inertial' ? simulation.rotation * tau * frame.orbit : 0;
  const c = Math.cos(angle), s = Math.sin(angle);
  const project = ([x, y]) => [origin[0] + scale*(c*x-s*y), origin[1] - scale*(s*x+c*y)];
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 5]);
  disk(ctx, ...origin, scale, null, '#4b657b');
  ctx.setLineDash([]);
  for (const point of experiment.nominal) disk(ctx, ...project(point), 4, null, '#526678');
  const central = frame.positions.at(-1);
  disk(ctx, ...project(central), scale*experiment.centralRadiusFraction, '#2f4861', '#8aa9c9');
  const points = frame.positions.slice(0, experiment.bodyCount).map(project);
  ctx.beginPath();
  points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  ctx.strokeStyle = color + '90';
  ctx.stroke();
  points.forEach(([x, y], index) => {
    const radius = Math.max(5, scale * experiment.latticeRadiusFraction);
    disk(ctx, x, y, radius, color, '#edf4ff');
    if (index === 0) disk(ctx, x, y, radius + 4, null, color);
  });
  const [clockX, clockY] = project(experiment.clock);
  if (frame.lagUsPerHour !== null) {
    ctx.fillStyle = '#edf4ff';
    ctx.beginPath();
    ctx.moveTo(clockX, clockY-5);
    ctx.lineTo(clockX+5, clockY);
    ctx.lineTo(clockX, clockY+5);
    ctx.lineTo(clockX-5, clockY);
    ctx.closePath();
    ctx.fill();
  }
  metrics.error.textContent = frame.errorPct.toPrecision(3) + '%';
  metrics.gap.textContent = integer.format(frame.minGapKm) + ' km';
  metrics.rate.textContent = frame.lagUsPerHour === null ? '—' : frame.lagUsPerHour.toFixed(3) + ' µs/h';
  metrics.lag.textContent = frame.elapsedLagUs === null ? '—' : frame.elapsedLagUs.toFixed(2) + ' µs';
  const done = time >= simulation.summary.endOrbits;
  status.textContent = done && simulation.contact ? 'Contact at ' + frame.orbit.toFixed(2) + ' orbits'
    : done ? 'End of test' : '';
}

const minimumPct = .01;
function drawChart() {
  const {ctx, width, height} = context(chart);
  const left = 50, right = width - 15, top = 12, bottom = height - 36;
  const x = orbit => left + (right - left) * orbit / limit;
  const y = percent => bottom - (bottom - top) * Math.log10(Math.max(minimumPct, percent) / minimumPct) / Math.log10(maximumPct / minimumPct);
  ctx.font = '12px system-ui';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#b5c7da';
  for (let percent = minimumPct; percent <= maximumPct * 1.0001; percent *= 10) {
    const py = y(percent);
    ctx.beginPath();
    ctx.moveTo(left, py);
    ctx.lineTo(right, py);
    ctx.strokeStyle = '#304353';
    ctx.stroke();
    ctx.textAlign = 'right';
    ctx.fillText(Number(percent.toPrecision(3)) + '%', left - 8, py);
  }
  ctx.textAlign = 'center';
  for (let orbit = 0; orbit <= limit; orbit += width > 480 ? 3 : 6) {
    ctx.fillText(orbit, x(orbit), bottom + 14);
  }
  ctx.fillText('Reference orbits', (left + right) / 2, height - 7);
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, right - left, bottom - top);
  ctx.clip();
  for (const item of elements) {
    ctx.beginPath();
    item.simulation.frames.forEach(({orbit, errorPct}, index) => {
      if (index) ctx.lineTo(x(orbit), y(errorPct));
      else ctx.moveTo(x(orbit), y(errorPct));
    });
    ctx.lineWidth = 2;
    ctx.setLineDash(item.simulation.key === 'jupiter' ? [5, 6] : []);
    ctx.strokeStyle = item.color;
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#edf4ff';
  ctx.beginPath();
  ctx.moveTo(x(time), top);
  ctx.lineTo(x(time), bottom);
  ctx.stroke();
  ctx.restore();
}

function redraw() {
  timeInput.value = time;
  timeReadout.textContent = time.toFixed(2) + ' orbits';
  elements.forEach(drawRing);
  drawChart();
}

function tick(now) {
  if (!playing) return;
  if (lastTick !== null) time = Math.min(limit, time + .75 * Math.min(.1, (now - lastTick) / 1000));
  lastTick = now;
  if (time >= limit) pause();
  redraw();
  if (playing) animationRequest = requestAnimationFrame(tick);
}

function pause() {
  playing = false;
  play.textContent = 'Play';
  cancelAnimationFrame(animationRequest);
  animationRequest = null;
}

play.addEventListener('click', () => {
  if (playing) pause();
  else {
    if (time >= limit) time = 0;
    lastTick = null;
    playing = true;
    play.textContent = 'Pause';
    animationRequest = requestAnimationFrame(tick);
  }
});
document.getElementById('reset').addEventListener('click', () => {
  time = 0;
  redraw();
});
timeInput.addEventListener('input', () => {
  time = Number(timeInput.value);
  redraw();
});
frameSelect.addEventListener('change', redraw);
nudgeSelect.addEventListener('change', selectExperiment);
selectExperiment();
new ResizeObserver(redraw).observe(document.querySelector('main'));

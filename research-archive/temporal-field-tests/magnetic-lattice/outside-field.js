'use strict';

const G = 6.67430e-11;
const C = 299792458;
const AU = 149597870700;
const TAU = 2 * Math.PI;
const experiment = ringExperiment;
const radiusM = experiment.radiusKm * 1000;
const ring = experiment.smallerCases.find(item => item.key === 'ideal');
const coefficient = 3600e9 * G * experiment.latticeMassKg / C**2;
const massRatio = experiment.centralMassRatio;
const $ = id => document.getElementById(id);
const fixedProbes = {ring: [1.25, 1.5, 2, 3], array: [0, 0.5, 1.25, 2, 3]};
const colors = [[18, 33, 56], [26, 65, 94], [42, 131, 144], [139, 202, 178], [251, 209, 129]];
const outerEdge = Math.max(...ring.frames.flatMap(frame => frame.positions.map(([x, y], index) =>
  Math.hypot(x, y) + (index < experiment.bodyCount ? experiment.latticeRadiusFraction : experiment.centralRadiusFraction))));
const frameUnits = {ring: 'R', array: 'AU'};
const frameLengths = {ring: radiusM, array: AU};
const visualRadius = 3.25;
const ringViews = ring.frames.map(frame => {
  const angle = frame.orbit * ring.rotation * TAU;
  const cosine = Math.cos(angle), sine = Math.sin(angle);
  return frame.positions.map(([x, y], i) => [
    x*cosine-y*sine, x*sine+y*cosine, 0, i < experiment.bodyCount ? 1 : massRatio,
  ]);
});

const arrayCenters = [];
for (const plane of [[0, 1], [1, 2], [2, 0]]) {
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    const center = [0, 0, 0];
    center[plane[0]] = a / Math.SQRT2;
    center[plane[1]] = b / Math.SQRT2;
    arrayCenters.push(center);
  }
}
const arrayBodies = arrayCenters.flatMap(([x, y, z]) => {
  const orientation = Math.sign([x,y,z].find(value => value !== 0));
  const scale = orientation * radiusM / AU;
  return [[x,y,z,massRatio], ...experiment.nominal.map(([u,v])=>[x+u*scale,y+v*scale,z,1])];
});
let mode = 'ring';
let time = 0;
let running = false;
let animationId = null;
let lastTick = null;
let lastMapKey = '';
const raster = document.createElement('canvas');
raster.width = raster.height = 97;

function lagAt(x, y, sources, length) {
  let total = 0, lattices = 0;
  for (const [px, py, pz, mass] of sources) {
    const depth = mass / Math.hypot(x-px, y-py, pz);
    total += depth;
    if (mass === 1) lattices += depth;
  }
  return {total: total * coefficient / length, lattices: lattices * coefficient / length};
}

const boundsByProbe = new Map(fixedProbes.ring.map(position => {
  const all = ringViews.map(points => lagAt(position, 0, points, radiusM));
  return [position, {
    total: [Math.min(...all.map(row=>row.total)), Math.max(...all.map(row=>row.total))],
    lattices: [Math.min(...all.map(row=>row.lattices)), Math.max(...all.map(row=>row.lattices))],
  }];
}));

function fmt(v, precision=3) {
  return v.toLocaleString(undefined, {maximumFractionDigits:precision, minimumFractionDigits:precision});
}

const ringAtTwo = boundsByProbe.get(2).total;
const arrayAtCenter = lagAt(0, 0, arrayBodies, AU);
const arrayAtTwo = lagAt(2, 0, arrayBodies, AU);
$('ring-finding').textContent =
  'At two ring radii, the held clock loses about ' + fmt(ringAtTwo[0]/1000) +
  ' µs per distant hour. Its rate varies by ' + fmt(ringAtTwo[1]-ringAtTwo[0]) +
  ' ns/h over the sampled run.';
$('array-finding').textContent =
  'The empty center loses ' + fmt(arrayAtCenter.total,2) +
  ' ns/h. At 2 AU, outside the entire layout, the lag is ' +
  fmt(arrayAtTwo.total,2) + ' ns/h, of which ' + fmt(arrayAtTwo.lattices,2) +
  ' ns/h comes from the planet-sized lattices.';
const unitMass = experiment.latticeMassKg * (massRatio + experiment.bodyCount);
const aggregateMoment = (experiment.bodyCount + 1) * experiment.jupiterMomentAm2;
const linkForceRatio = 6e-7 * aggregateMoment**2 / (G * unitMass**2 * AU**2);
$('magnetic-finding').textContent =
  'Even assigning eight aligned Jupiter-strength dipoles to each ring gives an ideal peak force of only ' +
  linkForceRatio.toExponential(2) + ' times the mutual gravitational pull between neighboring rings at 1 AU.';

function canvasContext(canvas) {
  const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(window.devicePixelRatio||1,2);
  if (canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)) {
    canvas.width=Math.round(w*d);
    canvas.height=Math.round(h*d);
  }
  const ctx=canvas.getContext('2d');
  ctx.setTransform(d,0,0,d,0,0);
  ctx.clearRect(0,0,w,h);
  return {ctx,w,h};
}

function disk(ctx,x,y,radius,fill,outline) {
  ctx.beginPath();
  // The first layout pass can run before the canvas has a size.
  ctx.arc(x,y,Math.max(0,radius),0,TAU);
  if (fill) { ctx.fillStyle=fill; ctx.fill(); }
  if (outline) { ctx.strokeStyle=outline;ctx.stroke(); }
}

function drawMap(sources, component, position, frameIndex) {
  const {ctx,w,h}=canvasContext($('map'));
  const pad=22, edge=Math.min(w,h)-2*pad, step=edge/(2*visualRadius);
  const left=(w-edge)/2, top=(h-edge)/2;
  const x=value=>left+edge/2+value*step, y=value=>top+edge/2-value*step;
  const cap=mode==='ring'?(component==='total'?10500:900):(component==='total'?360:19);
  const key=[mode,component,frameIndex].join('/');
  const count=raster.width;
  if (key!==lastMapKey) {
    const painter=raster.getContext('2d');
    const image=painter.createImageData(count,count);
    for (let row=0;row<count;row++) for (let col=0;col<count;col++) {
      const localX=((col+.5)/count*2-1)*visualRadius;
      const localY=(1-(row+.5)/count*2)*visualRadius;
      const offset=(row*count+col)*4;
      if (mode==='ring'&&Math.hypot(localX,localY)<outerEdge) {
        image.data.set([12,21,35,255],offset);
        continue;
      }
      const value=lagAt(localX,localY,sources,frameLengths[mode])[component];
      const f=Math.min(1,value/cap)*(colors.length-1);
      const i=Math.min(colors.length-2,Math.floor(f));
      const mix=f-i;
      for (let channel=0;channel<3;channel++) {
        image.data[offset+channel]=colors[i][channel]*(1-mix)+colors[i+1][channel]*mix;
      }
      image.data[offset+3]=255;
    }
    painter.putImageData(image,0,0);
    lastMapKey=key;
  }
  ctx.drawImage(raster,left,top,edge,edge);
  ctx.strokeStyle='#8296ab';
  ctx.strokeRect(left,top,edge,edge);
  ctx.setLineDash([3,5]);
  ctx.beginPath();
  ctx.moveTo(left,y(0));
  ctx.lineTo(left+edge,y(0));
  ctx.moveTo(x(0),top);
  ctx.lineTo(x(0),top+edge);
  ctx.stroke();
  ctx.setLineDash([]);
  if (mode==='ring') {
    disk(ctx,x(0),y(0),step,null,'#425c76');
    for (const [px,py,,mass] of sources) disk(ctx,x(px),y(py),mass===massRatio?8:4,'#6196bd','#e1edfc');
  } else {
    for (const [px,py,pz] of arrayCenters) disk(ctx,x(px),y(py),5,pz===0?'#fff3d2':'#243c52','#f5db9c');
  }
  disk(ctx,x(position),y(0),7,'#ffffff','#182838');
  disk(ctx,x(position),y(0),2,'#152335');
  ctx.fillStyle='#eaf3ff';
  ctx.font='12px system-ui';
  ctx.textAlign='center';
  ctx.textBaseline='top';
  for (const tick of [-3,-2,-1,0,1,2,3]) ctx.fillText(tick,x(tick),top+edge+4);
  ctx.textAlign='right';
  ctx.fillText(frameUnits[mode],left+edge,top-17);
  $('ramp-max').textContent=fmt(cap,0)+'+ ns/h';
}

function drawProfile(sources, component, position) {
  const {ctx,w,h}=canvasContext($('profile'));
  const left=48,right=w-16,top=18,bottom=h-33;
  const start=mode==='ring'?outerEdge:0, end=3.25;
  const samples=Array.from({length:120},(_,i)=>{
    const radius=start+(end-start)*i/119;
    return {radius,...lagAt(radius,0,sources,frameLengths[mode])};
  });
  const minimum=10**Math.floor(Math.log10(Math.min(...samples.map(row=>row.lattices))));
  const maximum=10**Math.ceil(Math.log10(Math.max(...samples.map(row=>row.total))));
  const x=r=>left+(right-left)*(r-start)/(end-start);
  const y=v=>bottom-(bottom-top)*Math.log10(v/minimum)/Math.log10(maximum/minimum);
  ctx.fillStyle='#b7c9dc';
  ctx.font='12px system-ui';
  ctx.textBaseline='middle';
  ctx.textAlign='right';
  for (let lag=minimum;lag<=maximum;lag*=10) {
    const py=y(lag);
    ctx.strokeStyle='#33475c';
    ctx.beginPath();
    ctx.moveTo(left,py);ctx.lineTo(right,py);ctx.stroke();
    ctx.fillText(fmt(lag,0),left-7,py);
  }
  for (const key of ['total','lattices']) {
    ctx.strokeStyle=key==='total'?'#fbd181':'#8ce0cc';
    ctx.lineWidth=key===component?2.5:1.5;
    ctx.beginPath();
    samples.forEach((row,i)=>i?ctx.lineTo(x(row.radius),y(row[key])):ctx.moveTo(x(row.radius),y(row[key])));
    ctx.stroke();
  }
  ctx.lineWidth=1;
  ctx.strokeStyle='#f2f7ff';
  ctx.beginPath();
  ctx.moveTo(x(position),top);ctx.lineTo(x(position),bottom);ctx.stroke();
  const value=lagAt(position,0,sources,frameLengths[mode]);
  disk(ctx,x(position),y(value[component]),4,'#f2f7ff');
  ctx.textAlign='center';
  for (const radius of [0,1,1.25,1.5,2,2.5,3]) {
    if (radius<start || (mode==='array'&&radius===1.25)) continue;
    ctx.fillText(radius,x(radius),bottom+12);
  }
  ctx.fillText('Distance ('+frameUnits[mode]+')',(left+right)/2,h-7);
  return value;
}

function setMode(selected) {
  pause();
  mode=selected;
  $('ring-mode').setAttribute('aria-pressed',String(mode==='ring'));
  $('array-mode').setAttribute('aria-pressed',String(mode==='array'));
  $('timeline').hidden=mode==='array';
  $('probe').replaceChildren(...fixedProbes[mode].map(p=>new Option(p===0?'Empty center':p+' '+frameUnits[mode],p)));
  $('probe').value=2;
  $('map-note').textContent=mode==='ring'
    ? 'Held clocks beyond the outer body envelopes. R is the ring radius.'
    : 'A single snapshot of the 1 AU lattice. Hollow markers project sites off the slice.';
  draw();
}

function draw() {
  const component=$('sources').value;
  const position=Number($('probe').value);
  const index=Math.min(ringViews.length-1,Math.round(time*48));
  const sources=mode==='ring'?ringViews[index]:arrayBodies;
  const frameIndex=mode==='ring'?index:-1;
  drawMap(sources,component,position,frameIndex);
  const value=drawProfile(sources,component,position);
  $('rate-total').textContent=fmt(value.total)+' ns/h';
  $('rate-lattices').textContent=fmt(value.lattices)+' ns/h';
  $('clock-distance').textContent=position===0?'Empty center':fmt(position*frameLengths[mode]/1000,0)+' km from center';
  if (mode==='ring') {
    const [low,high]=boundsByProbe.get(position)[component];
    $('third-label').textContent='Rate variation over 18 orbits';
    $('third-value').textContent=fmt(high-low)+' ns/h peak to peak';
  } else {
    $('third-label').textContent='Lattice spacing';
    $('third-value').textContent='1 AU';
  }
  $('time').value=time;
  $('time-display').textContent=time.toFixed(2)+' orbits';
}

function pause() {
  running=false;
  $('play').textContent='Play';
  cancelAnimationFrame(animationId);
}

function tick(now) {
  if (!running) return;
  if (lastTick!==null) time=Math.min(18,time+.8*Math.min((now-lastTick)/1000,.1));
  lastTick=now;
  if (time===18) pause();
  draw();
  if (running) animationId=requestAnimationFrame(tick);
}

$('ring-mode').addEventListener('click',()=>setMode('ring'));
$('array-mode').addEventListener('click',()=>setMode('array'));
$('sources').addEventListener('change',draw);
$('probe').addEventListener('change',draw);
$('time').addEventListener('input',()=>{
  time=Number($('time').value);
  draw();
});
$('play').addEventListener('click',()=>{
  if (running) pause();
  else {
    if (time>=18) time=0;
    lastTick=null;
    running=true;
    $('play').textContent='Pause';
    animationId=requestAnimationFrame(tick);
  }
});
setMode('ring');
new ResizeObserver(draw).observe(document.querySelector('.views'));

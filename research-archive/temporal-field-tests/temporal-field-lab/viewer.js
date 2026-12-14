'use strict';

const lab=fieldLab, readings=labReadings, designs=clockDesigns, exact=levelEight, sourcesLab=temporalSources;
const element = id => document.getElementById(id);
const colors = {gravity:'#ffd18c', magnetic:'#91dcff', overlap:'#f0a6ff', motion:'#d6b8ff', anchor:'#fff3cc', near:'#f6b8ec', total:'#8ff0c8'};
const names = ['','Chamber','Cube','Network','Planet lattice','Binary','Planet ring','Ring formation','Galactic formation','Einstein cluster','Held well + ring stack','Held well + stability shell'];
const beamLevel=12, crystalSceneLevel=13, stasisSceneLevel=14, chargeSceneLevel=15;
const isBeamLevel=level=>[beamLevel,crystalSceneLevel,stasisSceneLevel,chargeSceneLevel].includes(Number(level));
const probes = ['core','near','far'];
const format = new Intl.NumberFormat(undefined,{maximumSignificantDigits:4});
const rounded = value => format.format(value);
const percentage = fraction => (Math.abs(100*fraction)<.001 && fraction!==0
  ? (100*fraction).toExponential(2) : rounded(100*fraction))+'%';
const params=new URLSearchParams(location.search);
const archive=params.get('original')==='1';
let field='both', phase=0, bearing=0;
let run=null, speedRun=null, lastPaint=0, viewState, data, comparisonKey, projector, updateRequest;
let beamView=null, beamReturnState, beamRunState;
const history=[];
let focusedPart='', peakClocks=[], peakKey='', findingsKey='', ledgerKey='', tunerKey='', clockFrame=null, clockElapsed=0, clockTimestamp=0;
let watchedClock={title:'1% rate benchmark',loss:.99,reference:'Matched reference'};
const alternateCache=new Map();

// ---- Formatting -----------------------------------------------------------
function lag(secondsPerHour) {
  if (secondsPerHour===null||secondsPerHour===undefined||Number.isNaN(secondsPerHour)) return '—';
  if (secondsPerHour===0) return '0 s/h';
  const units=[[1,'s'],[1e-3,'ms'],[1e-6,'µs'],[1e-9,'ns'],[1e-12,'ps'],[1e-15,'fs'],[1e-18,'as']];
  for (const [scale,name] of units) if (Math.abs(secondsPerHour)>=scale) return rounded(secondsPerHour/scale)+' '+name+'/h';
  return secondsPerHour.toExponential(2)+' s/h';
}
const superscript=n=>String(n).replace(/[-0-9]/g,c=>'⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(c)]);
function sci(value,places=1) {
  if(!Number.isFinite(value))return '—';
  if(!value)return '0';
  if(Math.abs(value)>=1e-3&&Math.abs(value)<1e5)return rounded(value);
  const e=Math.floor(Math.log10(Math.abs(value))), m=value/10**e;
  const coefficient=m.toFixed(places);
  return (Number(coefficient)===1?'':coefficient+'×')+'10'+superscript(e);
}
function distanceText(distance) {
  const PC=3.0856775814913673e16;
  if (distance>=1e6*PC) return rounded(distance/(1e6*PC))+' Mpc';
  if (distance>=1e3*PC) return rounded(distance/(1e3*PC))+' kpc';
  if (distance>=1000*lab.LIGHT_DAY) return rounded(distance/PC)+' pc';
  if (distance>=lab.LIGHT_DAY*.995) return rounded(distance/lab.LIGHT_DAY)+(distance===lab.LIGHT_DAY?' light-day':' light-days');
  if (distance>=exact.AU*.05) return rounded(distance/exact.AU)+' AU';
  if (distance>=1e3) return rounded(distance/1000)+' km';
  return rounded(distance)+' m';
}
function duration(seconds) {
  if (seconds===null) return '—';
  const a=Math.abs(seconds), sign=seconds<0?'−':'';
  if (a>=exact.YEAR) return sign+rounded(a/exact.YEAR)+' yr';
  if (a>=lab.DAY) return sign+rounded(a/lab.DAY)+(a===lab.DAY?' day':' days');
  if (a>=3600) return sign+rounded(a/3600)+' h';
  if (a>=60) return sign+rounded(a/60)+' min';
  if (a<.001 && a>0) return sign+a.toExponential(2)+' s';
  return sign+rounded(a)+' s';
}
const signedLag=value=>(value>=0?'+':'−')+lag(Math.abs(value));
const fractionText=value=>value===null?'—':value===0?'1 s/s':Math.abs(value)>1e-6
  ?Number((1-value).toPrecision(9))+' s/s'
  :'(1 '+(value>0?'−':'+')+' '+Math.abs(value).toExponential(3)+') s/s';
const join=exact.join;

function cyclePhase(t, period) {
  if (!period) return 0;
  const cycles=t/period;
  return cycles-Math.floor(cycles);
}
function numeric(control, fallback) {
  const value=element(control).valueAsNumber;
  return Number.isFinite(value)?value:fallback;
}
function nearRadius(config) {
  return Math.min(config.near*25,config.near*Math.exp(numeric('near',0)/100*Math.log(25)));
}
function farRadius(config,near,days) {
  return Math.max(near*1.01,config.extent*(config.level>=8?10:1.01),days*lab.LIGHT_DAY);
}
function nearZone(r,period) {
  return !period || lab.TAU*r/(lab.C*period)<=.15;
}

function series(values,resolved,steadyValue=null) {
  if (!values) return {mean:null,delta:null,peak:null,resolved:false};
  const mean=steadyValue ?? values.slice(0,-1).reduce((sum,v)=>sum+v,0)/Math.max(1,values.length-1);
  const scale=Math.max(Number.MIN_VALUE,Math.abs(mean));
  const delta=resolved ? values.map(v=>v-mean) : null;
  const span=delta ? Math.max(...delta)-Math.min(...delta) : null;
  const peak=span!==null && span<scale*2e-14?0:span;
  return {mean,delta:peak===0?values.map(()=>0):delta,peak,resolved};
}

// ---- Configurations -------------------------------------------------------
function clusterInputs() {
  return {suns:1e12,hole:.01,radius:designs.PC*Math.max(.01,Math.min(1e9,numeric('galactic-radius',2639.728456))),
    unit:Number(element('galactic-unit').value)};
}
function alternateLayouts(beta,source) {
  const compact=element('primary-design').value==='compact', key=[beta,source,compact].join('/');
  if(alternateCache.has(key))return alternateCache.get(key);
  const planet=lab.configuration(4,beta,false,source);
  const planetLoss=lab.gravity(planet,null,.82*planet.extent,0,0);
  const items=designs.alternatives(beta,.03,planetLoss,compact,source);
  if(alternateCache.size>8)alternateCache.clear();
  alternateCache.set(key,items);return items;
}
function einsteinInputs() {
  return {size:Number(element('einstein-size').value),unit:Number(element('einstein-unit').value)};
}
function stackInputs() {
  return {hold:element('stack-hold').value,size:Number(element('stack-size').value),
    layers:Math.max(1,Math.min(40,Math.round(numeric('stack-layers',10)))),step:Number(element('stack-step').value),
    family:element('stack-family').value,frame:element('stack-frame').value,turn:Number(element('stack-turn').value)};
}
// Level 15's first part is the research chamber with its three sphere pairs breathing in sync (temporal-charge design).
const chargePartLevel=()=>Number(element('level').value)===chargeSceneLevel;
const chargePartNames={chamber:'part 1 · new base Time Chamber',hyper:'part 2 · Hyper Time Cube',emitter:'part 3 · Temporal Emitter',laser:'part 4 · Temporal Laser'};
const sceneTag=fallback=>chargePartLevel()?'Level 15 · '+(chargePartNames[element('charge-geometry').value]??'')+' · ':fallback;
function configuration(level,beta,source) {
  // Level 15's parts 1 and 2: one new base chamber, or twelve of them on the Hyper Time Cube's icosahedron.
  if(level===1&&chargePartLevel())return {...lab.configuration(1,beta,false,source,element('charge-geometry').value==='hyper'),pattern:'sync'};
  if(level===10)return readings.stackWell({...stackInputs(),layout:'coaxial'});
  if(level===11)return readings.stackWell({...stackInputs(),layout:'shell'});
  if(level===9)return readings.einstein(einsteinInputs());
  if(level===8)return readings.galaxy(element('galactic-design').value,clusterInputs(),beta,source);
  if(level>=6&&element('inner-layout').value==='alternate'){
    const design=alternateLayouts(beta,source)[level-6];
    return {...design.alternate,coreCenterLoss:design.center};
  }
  return lab.configuration(level,beta,archive&&level===1,source);
}
function hostConfigs(beta,source) {
  if(element('inner-layout').value==='alternate'){
    const [a,b]=alternateLayouts(beta,source);
    return {six:a.alternate,seven:b.alternate};
  }
  return {six:lab.configuration(6,beta,false,source),seven:lab.configuration(7,beta,false,source)};
}
function spinFor(config) {
  const fallback=sourcesLab.defaultSpin(config);
  return Math.max(0,Math.min(1e8,numeric('dipole-frequency',fallback)));
}
const spinMode=()=>false;

function readState() {
  const level=beamView?viewState.level:chargePartLevel()?1:Number(element('level').value), beta=numeric('speed',0)/100;
  const source=element('speed-source').value;
  const config=configuration(level,beta,source), baseline=beta?configuration(level,0,source):config;
  const days=Math.max(1e-9,Math.min(36525000000,numeric('distance',1)));
  const near=nearRadius(config), far=farRadius(config,near,days);
  const tesla=Math.max(0,Math.min(10,numeric('tesla',1)));
  const spin=spinFor(config);
  const limit=Number(element('speed-limit').value)/100;
  const magneticPeriod=spin>0?1/spin:0;
  const macroscopic=config.kind!=='chamber';
  const timescale='orbit';
  let period;
  if(!macroscopic) period=magneticPeriod&&nearZone(config.magnetRadius,magneticPeriod)?Math.min(config.period,4*magneticPeriod):config.period;
  else period=timescale==='spin'?4*magneticPeriod:config.period;
  return {level,beta,days,config,baseline,near,far,tesla,spin,limit,period,magneticPeriod,source,timescale,
    orbitTime:viewState&&viewState.level===level?viewState.orbitTime??0:0,coreMode:element('core-mode').value};
}

// Motion of a clock on one chamber's sphere surface (orbit, breathing,
// tilts, the chamber's two turns and the sphere's spin), or on a magnet.
const riderCache={};
function riderMotion(magnet) {
  // Level 15's Time Chamber: a rider on a charged sphere moves with the real 50 MHz pure-tone stroke (peak k·x·c).
  if(chargePartLevel()&&!magnet){
    if(riderCache.charge)return riderCache.charge;
    const peak=lab.TAU*50e6/lab.C*.05*lab.research.s*lab.C, n=720;   // ±0.25 m stroke
    let loss=0,speed=0;
    for(let i=0;i<n;i++){const v=Math.abs(peak*Math.cos(lab.TAU*(i+.5)/n));speed+=v/n;loss+=lab.deficit(v/lab.C)/n;}
    return riderCache.charge={loss,speed,peak,charge:true};
  }
  const key=magnet?'magnet':'sphere';
  if(riderCache[key])return riderCache[key];
  const c=sourcesLab.block, n=96;
  let loss=0,speed=0,peak=0;
  for(let i=0;i<n;i++){
    const phase=i/n, bodies=lab.snapshot(c,phase,true).bodies, v=lab.velocities(c,phase);
    const k=bodies.findIndex(b=>b.type===(magnet?'magnet':'body')), body=bodies[k];
    let u=v[k];
    if(!magnet){
      const d=body.center.map((x,j)=>(x-body.p[j])*body.r/Math.hypot(...body.center.map((y,m)=>y-body.p[m])));
      const w=body.axis.map(x=>-x*lab.TAU*100/c.scale);
      u=u.map((x,j)=>x+[w[1]*d[2]-w[2]*d[1],w[2]*d[0]-w[0]*d[2],w[0]*d[1]-w[1]*d[0]][j]);
    }
    const s=Math.hypot(...u);speed+=s/n;peak=Math.max(peak,s);loss+=lab.deficit(s/lab.C)/n;
  }
  return riderCache[key]={loss,speed,peak};
}

// Clock readings at the three probes over the displayed window.
function sampled(config,near,far,angle,coreChoice,tesla,steps,spin,window,timescale='orbit',orbitTime=0) {
  const frozen=timescale==='spin'&&config.kind!=='chamber';
  if(config.level>=8){
    const result=readings.levelEightProbes(config,near,far,angle,Math.min(steps,160));
    const scene=readings.frame(config,0), sets=readings.sources(config,0,spin,tesla,scene,true);
    return Object.fromEntries(result.map((probe,i)=>{
      const l=readings.layers(config,scene,sets,probe.point);
      return [probes[i],{gravity:{mean:probe.loss,delta:frozen?null:probe.delta??null,peak:!frozen&&probe.delta?Math.max(...probe.delta)-Math.min(...probe.delta):null,period:window,window:true},
        magnetic:series(null,false,0),overlap:series(null,false,0),magneticMean:l.magnetic,overlapMean:l.overlap,motion:probe.motion??0,radius:Math.hypot(...probe.point)}];
    }));
  }
  const positions=lab.samplePoints(config,cyclePhase(orbitTime,config.period),near,far,angle,coreChoice);
  const radius=Object.fromEntries(probes.map(key=>[key,Math.hypot(...positions[key])]));
  const orbitResolved={core:true,near:nearZone(radius.near,config.period),far:nearZone(radius.far,config.period)};
  const rapid=config.kind==='chamber'&&config.beta>0, partial=rapid&&config.source!=='all';
  const values=Object.fromEntries(probes.map(key=>[key,{gravity:[],magnetic:[],overlap:[]}]));
  const stableRing=config.kind==='ring'?Object.fromEntries(probes.flatMap(key=>{
    if(key==='core'&&(config.level>=6||config.level===5&&coreChoice==='surface'))return [];
    const q=Math.min(radius[key],config.r)/Math.max(radius[key],config.r);
    return q<=.7?[[key,lab.distantRing(config,radius[key])]]:[];
  })):{};
  // The magnetic field at a probe is quasi-static only within a fraction of
  // a wavelength of the nearest magnet. Beyond that, use its average.
  const firstScene=readings.frame(config,frozen?orbitTime:0);
  const firstSet=readings.sources(config,0,spin,tesla,firstScene,false)[0];
  const nearest=key=>Math.min(...firstSet.list.map(s=>Math.hypot(...positions[key].map((v,i)=>v-s.p[i]))));
  const spinResolved=Object.fromEntries(probes.map(key=>[key,(frozen||config.kind==='chamber')&&nearZone(nearest(key),spin?1/spin:0)]));
  for(let i=0;i<=steps;i++){
    const t=i/steps*window, orbitT=frozen?orbitTime:t;
    const points=lab.samplePoints(config,cyclePhase(orbitT,config.period),near,far,angle,coreChoice);
    const scene=readings.frame(config,orbitT);
    const live=readings.sources(config,t,spin,tesla,scene,!frozen);
    const averaged=probes.some(key=>!spinResolved[key])&&(frozen||config.kind==='chamber')?readings.sources(config,t,spin,tesla,scene,true):live;
    for(const key of probes){
      const point=points[key], channel=values[key];
      if(stableRing[key]){
        const azimuth=Math.atan2(point[1],point[0]);
        channel.gravity.push(orbitResolved[key]?stableRing[key].delta(azimuth-scene.angle):0);
      } else if(!orbitResolved[key]&&config.kind==='chamber'&&radius[key]>config.extent*3){
        channel.gravity.push(lab.coefficient*config.mass/radius[key]);
      } else channel.gravity.push(readings.gravity(config,scene,point));
      const l=readings.layers(config,scene,spinResolved[key]?live:averaged,point);
      channel.magnetic.push(l.magnetic);channel.overlap.push(l.overlap);
    }
  }
  return Object.fromEntries(probes.map(key=>{
    const channel=values[key], gravitational=!frozen&&orbitResolved[key]&&(!rapid||partial);
    let grav;
    if(stableRing[key]){
      const delta=gravitational?channel.gravity:null;
      grav={mean:stableRing[key].mean,delta,peak:delta?Math.max(...delta)-Math.min(...delta):null,resolved:gravitational};
    } else grav=series(channel.gravity,gravitational);
    if(frozen){grav.peak=0;grav.delta=channel.gravity.map(()=>0);}
    if(partial&&orbitResolved[key])grav.partial=true;
    grav.period=frozen?0:config.period;
    const live=spinResolved[key]||!frozen&&config.kind!=='chamber';
    const em=series(channel.magnetic,live), ov=series(channel.overlap,live);
    em.period=ov.period=window;em.window=ov.window=true;
    return [key,{gravity:grav,magnetic:em,overlap:ov,radius:radius[key],motion:key==='core'?lab.deficit(positions.speed/lab.C):0,spinResolved:spinResolved[key]}];
  }));
}

function setup() {
  updateRequest=null;
  viewState=readState();
  const {config,beta,near,far,baseline,coreMode,tesla,spin,level,source,limit,period,timescale,orbitTime}=viewState;
  data=sampled(config,near,far,bearing,coreMode,tesla,config.kind==='chamber'&&config.level===3?40:160,spin,period,timescale,orbitTime);
  viewState.base=beta>0?sampled(baseline,near,far,bearing,coreMode,tesla,64,spin,period,timescale,orbitTime):data;
  if(element('trace').value==='speed')
    viewState.limitData=beta===limit?data:sampled(configuration(level,limit,source),near,far,bearing,coreMode,0,48,spin,config.period||period);
  element('speed-value').textContent=beta?rounded(100*beta)+'% of c':'Baseline';
  const magnet=source==='magnets', rider=riderMotion(magnet);
  element('rider-title').textContent=magnet?'Clock riding an orbiting electromagnet':chargePartLevel()?'Clock riding a charged sphere':'Clock riding a heavy sphere';
  element('rider-lag').textContent=lag(3600*(beta?lab.deficit(beta):rider.loss));
  element('rider-frequency').textContent=(rider.charge?'Motion lag per local hour · breathing ±0.25 m at 50 MHz, mean speed '+rounded(rider.speed/lab.C)+'c, peak '+rounded(rider.peak/lab.C)+'c':'Motion lag per local hour in one chamber · '+(beta?rounded(100*beta)+'% of c':'mean speed '+rounded(rider.speed)+' m/s, peak '+rounded(rider.peak)+' m/s')+' · every level contains these chambers');
  element('near-value').textContent=distanceText(near);
  element('core-choice').hidden=level!==5;
  element('dipole-frequency').placeholder=rounded(sourcesLab.defaultSpin(config));
  element('timescale-control').hidden=true;
  element('scope-note').textContent=chargePartLevel()&&level===1?sceneTag('')+(config.hyper?'twelve base chambers on an icosahedron 7 m from the centre, sliding ±0.25 m in step while every chamber’s spheres breathe in sync':'temporal-charged spheres, all three pairs breathing in sync, Core Magnet volume spring')+' · one breath shown per cycle (really 50 MHz) · '+rounded(config.mass/1000)+' t':(level===1?(archive?'Archive chamber · 40.4 kg':'Building-block chamber · '+rounded(config.mass/1000)+' t'):names[level]+' · '+(history.length?'Local frame of the selected component':'Field and motion in the formation frame'));
  element('scope').hidden=Boolean(beamView)||level===1;
  element('play').disabled=!beamView&&!viewState.period;
  element('phase').disabled=element('play').disabled;
  element('slice-control').hidden=element('view').value!=='slices';
  updateDesignControls();
  updateComparison();
  updatePanels();
  paint();
}
function scheduleSetup() {
  if (!updateRequest) updateRequest=requestAnimationFrame(setup);
}

function updateDesignControls() {
  const {level,config,beta,source}=viewState, alternate=element('inner-layout').value==='alternate';
  element('design-controls').hidden=Boolean(beamView)||level<6;
  element('inner-layout-control').hidden=level>=8;
  element('einstein-controls').hidden=level!==9;
  element('stack-controls').hidden=level<10;
  element('stacks-field').hidden=level<10;
  if(level<10&&field==='stacks')element('field-both').click();
  element('primary-choice').hidden=level!==7||!alternate;
  element('galactic-choice').hidden=level!==8;
  element('galactic-controls').hidden=config.kind!=='cluster'||level!==8;
  let summary='';
  if(level>=10){
    const m=config.model;
    summary='Held ball of the planet lattice ('+rounded(m.density)+' kg/m³), '+distanceText(m.ball)+' in radius'+(m.size>1?' plus a held mantle to '+distanceText(m.R):'')+': '+sci(m.mass/exact.SUN)+' suns, 2GM/rc² = '+rounded(m.u)+' at the edge. '
      +'Its mechanism carries tangential stress up to '+rounded(m.peakStress)+'× the energy density. Cavity clocks run at '+rounded(100*m.alpha)+'% speed. '
      +(m.layout==='shell'?'Stability shell: three mirrored pairs of stacks in the X–Y, Y–Z and Z–X planes, 120° apart in phase, each of ':'Two mirrored coaxial stacks of ')+m.layers+' rings, each sliding at '+rounded(m.step)+'c on the one inside it: the top ring moves at γ = '+sci(m.gamma)+' ('+(m.gap<1e-4?'1 − '+sci(m.gap):rounded(m.speeds.at(-1)))+'c) and laps in '+duration(m.lap(m.layers-1))+'. '
      +'Rings sit one cube clearance ('+rounded(m.d)+' m) apart, and each stack has its own band of radii, so cubes never meet; the drawing spreads them out. '
      +'Steadiness: every ring keeps a fixed distance from the center, so held clocks there have no wobble, and riders have constant speed and radius. '
      +'The stacks’ tide at the center is '+sci(m.tide)+' per m²'+(m.layout==='shell'?' (cubic symmetry cancels the rest)':' (cancelled about 10⁷-fold by the stability shell)')+'; net spin is zero. '
      +(m.turn?'Each '+(m.layout==='shell'?'stack':'assembly')+' frame turns on two axes, reaching '+rounded(m.turnSpeed)+'c at the riders’ distance (one turn per '+duration(m.turnPeriod)+'); riders gain by relativistic velocity addition, γ = γ_frame·γ_ring·(1 + u·w/c²), and their rate wobbles by ± '+lag(3600*m.riderWobble)+'. Mirrored stacks turn oppositely, so turning needs no net torque. ':'')
      +'Its rider’s clock runs '+duration(3600*(1-m.riderLoss))+' per hour. The top ring needs tension '+rounded(m.speeds.at(-1)**2)+'× its energy density and must stretch '+sci(m.stretch)+'× along its length while spinning.';
  }else if(level===9){
    const m=config.model, unit=m.unit===2?'cube':m.unit===3?'diamond network':'planet';
    summary='One ring of '+unit+'s per radius, '+distanceText(m.d)+' apart: '+sci(m.rings)+' rings, '+sci(m.cubes)+' '+unit+'s, '+sci(m.mass/exact.SUN)+' suns. '
      +'Lane-filled core to '+distanceText(m.core)+', then every orbit at the stability screen (2GM/rc² = 1/3, 0.5c) out to '+distanceText(m.R)+'. '
      +'Rings never cross, so nothing collides. Space filled: '+sci(m.fill)+'. Tide on a '+unit+' ÷ its own pull: '+sci(m.tide)+'. Outer lap '+duration(m.period(m.R))+'. The 36 rings drawn stand for all of them.';
  }else if(config.kind==='cluster'){
    const m=config.model;
    if(!m.valid)summary='The selected radius is inside the circular-orbit stability screen.';
    else if(m.fill>designs.closePacking)summary='The modules exceed close packing at the inner edge. The clock rate here is for the ideal continuum.';
    else summary='Inner edge estimate '+rounded(m.pathsPerLap)+' geometric encounters per circuit. The plotted orbits are tracers in a collisionless mean field.';
  }else if(config.kind==='kerr')summary='Comparison only. Twelve Level 7 formations on inclined test paths. Clock rates include the black hole’s well.';
  else if(level>=6&&alternate){
    const result=alternateLayouts(beta,source)[level-6];
    summary=result.pass?'The finite spacing check passed at this speed.':'The finite spacing check failed at this speed.';
  }
  element('design-note').textContent=summary;
  element('design-note').hidden=!summary;
  const key=element('primary-design').value;
  if(findingsKey===key)return;
  findingsKey=key;
  const rows=element('findings-rows');rows.replaceChildren();
  for(const d of alternateLayouts(0,'all')) {
    const row=rows.insertRow();
    const values=['Level '+d.level,lag(3600*d.basePlanet),lag(3600*d.planet),lag(3600*d.surface),lag(d.center===null?null:3600*d.center),
      d.nested?rounded(100*d.nested.fine.drift)+'% nested drift':rounded(100*d.own.fine.drift)+'% spacing drift'];
    for(const value of values)row.insertCell().textContent=value;
  }
}

function wobbleShare(wobble,loss) {
  const share=wobble/Math.max(Number.MIN_VALUE,Math.abs(loss));
  return share>=1e-5?rounded(100*share)+'%':sci(share);
}
function clockLoss(channel) {
  if(channel.gravity.mean===null)return null;
  const magnetic=(channel.magnetic.mean??channel.magneticMean??0)+(channel.overlap.mean??channel.overlapMean??0);
  return join(join(channel.gravity.mean,magnetic),channel.motion);
}

function updateComparison() {
  const {beta,days,coreMode,source,tesla}=viewState,inputs=clusterInputs();
  const deep=element('peak-region').value==='core';
  const modelKey=[beta,source,tesla,element('dipole-frequency').value,element('inner-layout').value,element('primary-design').value,
    element('galactic-design').value,inputs.unit,inputs.radius,deep,...Object.values(einsteinInputs()),...Object.values(stackInputs())].join('/');
  const key=[modelKey,days,coreMode].join('/');
  if (comparisonKey===key) return;
  comparisonKey=key;
  const rows=[], peaks=[], recalculatePeaks=peakKey!==modelKey;
  const hosts=hostConfigs(beta,source);
  for (let level=1;level<=11;level++) {
    const config=configuration(level,beta,source), far=farRadius(config,config.near,days);
    const spin=spinFor(config);
    const val=sampled(config,config.near,far,0,coreMode,tesla,config.kind==='chamber'&&level===3?24:48,spin,config.period||4/Math.max(spin,1e-9));
    const row=document.createElement('tr');
    const title=document.createElement('th');title.scope='row';
    const inspect=document.createElement('button');inspect.type='button';inspect.dataset.level=level;inspect.textContent=level+' · '+names[level];
    title.append(inspect);row.append(title);
    for (const probe of probes) {
      const cell=document.createElement('td');
      const current=clockLoss(val[probe]), ch=val[probe];
      cell.textContent=lag(current===null?null:3600*current);
      // Wobble at this held probe: half the swing of each layer, added.
      const wobble=((ch.gravity.peak||0)+(ch.magnetic.peak||0)+(ch.overlap.peak||0))/2;
      const note=document.createElement('small');note.className='wobble';
      note.textContent=current===null?'':wobble?'± '+lag(3600*wobble)+' ('+wobbleShare(wobble,current)+')':'steady';
      cell.append(note);
      row.append(cell);
    }
    rows.push(row);
    if(recalculatePeaks)peaks.push(readings.peak(config,tesla,spin,deep,hosts));
  }
  element('comparison-rows').replaceChildren(...rows);
  if(recalculatePeaks){
    peakKey=modelKey;peakClocks=peaks;
    const table=element('ticking-rows');table.replaceChildren();
    for(const [i,peak] of peaks.entries()){
      const row=table.insertRow(),title=row.insertCell(),inspect=document.createElement('button');
      inspect.type='button';inspect.dataset.level=i+1;inspect.textContent=(i+1)+' · '+names[i+1];title.append(inspect);
      const label=document.createElement('span');label.textContent=peak?.name??'Site unresolved';title.append(label);
      row.insertCell();row.insertCell();
      row.insertCell().textContent=lag(peak?3600*peak.loss:null);
      row.insertCell().textContent=!peak?'—':peak.wobble?'± '+lag(3600*peak.wobble)+' ('+wobbleShare(peak.wobble,peak.loss)+' of its lag)':'Steady';
      row.insertCell().textContent=peak?[['Gravity',peak.gravity],['Motion',peak.motion],['Magnetic',peak.magnetic],['Interference',peak.overlap]]
        .filter(([,v])=>v).map(([n,v])=>n+' '+lag(3600*v)).join(' · ')+(peak.gravity+peak.motion>1.001*peak.loss?' (clock rates multiply, so lags don’t add)':''):'—';
    }
    renderTicking();
  }
}

// ---- Ledger and tuner panels --------------------------------------------
function updatePanels() {
  const {beta,source,tesla}=viewState;
  const placement=element('ledger-placement').value;
  const hosts=hostConfigs(beta,source);
  const galaxyConfig=configuration(8,beta,source);
  const key=[beta,source,tesla,placement,element('inner-layout').value,element('primary-design').value,element('galactic-design').value,
    clusterInputs().radius,clusterInputs().unit,...Object.values(einsteinInputs()),...Object.values(stackInputs())].join('/');
  if(key!==ledgerKey){
    ledgerKey=key;
    const result=readings.ledger({placement,beta,source,tesla,spinHz:sourcesLab.defaultSpin(sourcesLab.block),...hosts,galaxyConfig,einsteinConfig:configuration(9,beta,source),stackConfig:configuration(10,beta,source),shellConfig:configuration(11,beta,source)});
    const rows=element('ledger-rows');rows.replaceChildren();
    for(const item of result.rows){
      const row=rows.insertRow();
      if(item.branch)row.className='branch';
      row.insertCell().textContent=item.name;
      row.insertCell().textContent=item.local===null?'—':item.branch?'('+lag(3600*item.local)+')':lag(3600*item.local);
      row.insertCell().textContent=item.branch||item.local===null?'—':lag(3600*item.total);
      row.insertCell().textContent=item.note;
    }
    element('ledger-total').textContent='This clock loses '+lag(3600*result.total)+'. An ordinary clock at Earth’s center loses '+lag(3600*result.earth)+
      ' from Earth alone, or '+lag(3600*result.earthSolar)+' with the Sun and Earth’s orbit.';
  }
  const role=element('tuner-role').value;
  const tkey=[beta,source,role,element('primary-design').value,clusterInputs().unit].join('/');
  if(tkey!==tunerKey){
    tunerKey=tkey;
    const results=readings.tuner({beta,source,role,alternates:alternateLayouts(beta,source),clusterInputs:clusterInputs()});
    const body=element('tuner-rows');body.replaceChildren();
    const label={baseline:'Baseline',compact:'Closer / denser',wide:'Wider',alternate:'Tide-screened'};
    for(const {level,items} of results){
      const valid=items.filter(item=>item.loss!==null&&item.loss!==undefined);
      const best=valid.reduce((a,b)=>!a||b.loss>a.loss?b:a,null);
      const base=items.find(item=>item.preset==='baseline')?.loss;
      for(const [i,item] of items.entries()){
        const row=body.insertRow();
        if(item===best)row.className='best';
        const head=row.insertCell();head.textContent=i?'':'Level '+level+' · '+names[level];
        row.insertCell().textContent=label[item.preset];
        row.insertCell().textContent=lag(item.loss==null?null:3600*item.loss);
        row.insertCell().textContent=item.loss!=null&&base?(item.preset==='baseline'?'—':'×'+rounded(item.loss/base)):'—';
        row.insertCell().textContent=item.note;
      }
    }
  }
}

// ---- Clock cards ----------------------------------------------------------
function atPhase(values, cycle=phase) {
  if (!values) return 0;
  const i=cycle*(values.length-1), k=Math.floor(i);
  return values[k]+((values[k+1]??values[k])-values[k])*(i-k);
}
function deviation(channel,t) {
  if(!channel?.delta)return 0;
  return atPhase(channel.delta,channel.window&&viewState.period?Math.min(1,t/viewState.period):cyclePhase(t,channel.period));
}
function resolvedTotal(channels, time=phase*viewState.period) {
  return deviation(channels.gravity,time)+deviation(channels.magnetic,time)+deviation(channels.overlap,time);
}

function renderClocks() {
  const {config,beta,base,coreMode,far}=viewState;
  const surface=config.kind==='cluster'?'Held at the cavity center':config.kind==='kerr'?'Clock on the orbiting Level 7 core':lab.clockLabels(config,coreMode);
  const labels={core:surface,near:'Nearby held clock',far:'Distant held clock'};
  const container=element('clock-cards');
  if (!container.firstElementChild) {
    for (const probe of probes) {
      const card=document.createElement('section');card.className='clock';card.id='clock-'+probe;
      card.innerHTML='<h3></h3><strong></strong><p class="muted" data-location></p><p class="muted" data-wave></p><p class="muted" data-extra></p>'+
        '<details class="clock-details"><summary>Clock-rate breakdown</summary><dl>'+
        '<dt>Gravity · mean</dt><dd data-read="gravity"></dd><dt>Magnetic field energy · mean</dt><dd data-read="magnetic"></dd>'+
        '<dt>Magnetic interference · mean</dt><dd data-read="overlap"></dd><dt>Magnet frequencies</dt><dd data-read="frequencies"></dd>'+
        '<dt>Orbital motion</dt><dd data-read="motion"></dd><dt>Resolved change now</dt><dd data-read="current"></dd>'+
        '<dt>Modeled clock rate now</dt><dd data-read="rate"></dd><dt>Lag over selected window</dt><dd data-read="accumulated"></dd></dl></details>';
      card.querySelector('details').open=probe==='near';
      container.append(card);
    }
  }
  const time=phase*viewState.period;
  for (const key of probes) {
    const channels=data[key], {gravity,magnetic,overlap,motion,radius}=channels, card=element('clock-'+key);
    const g=gravity.mean===null?null:gravity.mean+deviation(gravity,time);
    const em=(magnetic.mean??channels.magneticMean??0)+deviation(magnetic,time);
    const ov=(overlap.mean??channels.overlapMean??0)+deviation(overlap,time);
    const current=g===null?null:join(join(g,em+ov),motion);
    card.querySelector('strong').textContent=lag(current===null?null:3600*current);
    card.querySelector('h3').textContent=labels[key];
    const reference=key==='far'?' · '+duration(far/lab.C)+' one-way light time':'';
    card.querySelector('[data-location]').textContent=(key==='core'&&radius===0?'At the center':distanceText(radius)+' from formation center')+reference;
    const summaries=[];
    summaries.push(gravity.mean===null?'Gravity unresolved':gravity.peak===null?'Gravity · average only':(gravity.partial?'Slow gravity swing ':'Gravity swing ')+lag(3600*gravity.peak));
    summaries.push(magnetic.peak?'Magnetic swing '+lag(3600*magnetic.peak):'Magnetic · '+(channels.spinResolved===false&&config.kind!=='chamber'&&viewState.timescale==='spin'?'beyond the near zone, averaged':'steady here'));
    card.querySelector('[data-wave]').textContent=summaries.join(' · ')+(summaries.some(item=>item.includes('swing'))?' peak to peak':'');
    const more=[];
    if (beta>0&&gravity.mean!==null&&base[key].gravity.mean!==null) more.push(signedLag(3600*(gravity.mean-base[key].gravity.mean))+' average vs baseline');
    if (motion) more.push(lag(3600*motion)+' from orbital speed');
    if (key==='far'&&gravity.mean!==null) more.push(percentage(3600*gravity.mean/lab.earthLag)+' of Earth’s own surface lag ('+lag(lab.earthLag)+')');
    card.querySelector('[data-extra]').textContent=more.join(' · ');
    const average=clockLoss(channels);
    const details={gravity:lag(gravity.mean===null?null:3600*gravity.mean),
      magnetic:lag(3600*(magnetic.mean??channels.magneticMean??0)),
      overlap:signedLag(3600*(overlap.mean??channels.overlapMean??0)),
      frequencies:rounded(viewState.spin)+' Hz precession · energy varies at '+rounded(2*viewState.spin)+' Hz',
      motion:lag(3600*motion),
      current:gravity.delta||magnetic.delta||overlap.delta?signedLag(3600*resolvedTotal(channels,time)):'—',rate:fractionText(current),
      accumulated:average===null?'—':duration(3600*average*Number(element('clock-window').value))};
    for (const [name,value] of Object.entries(details)) card.querySelector('[data-read="'+name+'"]').textContent=value;
  }
}

// ---- 3D drawing -----------------------------------------------------------
function canvasContext(id) {
  const canvas=element(id), w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(2,devicePixelRatio||1);
  if (canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)) {canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);}
  const ctx=canvas.getContext('2d');ctx.setTransform(d,0,0,d,0,0);
  ctx.clearRect(0,0,w,h);
  return {canvas,ctx,w,h};
}
function line(ctx,points,color,width=1) {
  ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
}
function disk(ctx,x,y,r,fill,stroke) {
  ctx.beginPath();ctx.arc(x,y,r,0,lab.TAU);
  if (fill) {ctx.fillStyle=fill;ctx.fill();}
  if (stroke) {ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
}
function polygon(ctx,points,fill,stroke,width=.6) {
  ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function labelPoint(ctx,name,p,color,w) {
  ctx.font='600 12px system-ui';
  const width=ctx.measureText(name).width;
  const x=Math.max(7,Math.min(w-width-9,p[0]+8)), y=Math.max(17,p[1]-8);
  ctx.fillStyle='#0a1420eb';ctx.fillRect(x-4,y-12,width+8,16);
  ctx.fillStyle=color;ctx.fillText(name,x,y);
}

// Depth-sorted display list. Everything in the scene goes through it, so
// bodies and field geometry hide each other correctly.
function displayList() {
  const items=[];
  return {
    items,
    seg(a,b,rgb,alpha,width){items.push({kind:0,z:(a[2]+b[2])/2,a,b,rgb,alpha,width});},
    poly(points,fill,stroke,width=.6){items.push({kind:1,z:points.reduce((s,p)=>s+p[2],0)/points.length,points,fill,stroke,width});},
    custom(z,draw){items.push({kind:2,z,draw});},
    // A filled dot. Runs of dots (and of polygons) with the same colour are drawn as one path.
    dot(p,r,fill){items.push({kind:3,z:p[2],x:p[0],y:p[1],r,fill});},
    flush(ctx){
      if(!items.length)return;
      let lo=Infinity,hi=-Infinity;
      for(const item of items){if(item.z<lo)lo=item.z;if(item.z>hi)hi=item.z;}
      const span=hi-lo||1;
      items.sort((a,b)=>a.z-b.z);
      let path=null, fillRun=null;
      const close=()=>{if(path){ctx.stroke();path=null;}};
      const closeFill=()=>{if(fillRun){ctx.fill();fillRun=null;}};
      for(const item of items){
        if(item.kind===0){
          closeFill();
          const fog=.38+.62*(item.z-lo)/span, alpha=Math.round(20*item.alpha*fog)/20;
          const style=`rgba(${item.rgb[0]},${item.rgb[1]},${item.rgb[2]},${alpha})`, width=Math.round(4*item.width*(.7+.3*fog))/4;
          if(!path||path.style!==style||path.width!==width){close();ctx.beginPath();ctx.strokeStyle=style;ctx.lineWidth=width;ctx.lineCap='round';path={style,width};}
          ctx.moveTo(item.a[0],item.a[1]);ctx.lineTo(item.b[0],item.b[1]);
        } else if(item.kind===3||(item.kind===1&&!item.stroke)){
          close();
          if(fillRun!==item.fill){closeFill();ctx.beginPath();ctx.fillStyle=item.fill;fillRun=item.fill;}
          if(item.kind===3){ctx.moveTo(item.x+item.r,item.y);ctx.arc(item.x,item.y,item.r,0,lab.TAU);}
          else{const pts=item.points;ctx.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i][0],pts[i][1]);ctx.closePath();}
        } else {
          close();closeFill();
          if(item.kind===1)polygon(ctx,item.points,item.fill,item.stroke,item.width);
          else item.draw(ctx,.38+.62*(item.z-lo)/span);
        }
      }
      close();closeFill();
    },
  };
}

const palettes={
  both:[[20,58,170],[24,178,160],[255,208,120]],
  gravity:[[96,54,18],[222,146,56],[255,236,178]],
  magnetic:[[16,42,116],[52,170,236],[220,248,255]],
  plus:[[74,36,96],[206,84,210],[255,196,252]],
  minus:[[24,78,58],[60,204,134],[204,255,224]],
  stacks:[[40,24,92],[140,92,230],[255,214,150]],
};
function mix(stops,t) {
  t=Math.max(0,Math.min(1,t));
  const s=t*2,i=Math.min(1,Math.floor(s)),f=s-i,a=stops[i],b=stops[i+1];
  return a.map((v,k)=>Math.round(v+(b[k]-v)*f));
}
function tint(n) {
  if(field==='overlap')return mix(n>=0?palettes.plus:palettes.minus,Math.abs(n));
  return mix(palettes[field],n);
}
function layerValue(l) {
  return field==='stacks'?l.stacks:field==='gravity'?l.gravity:field==='magnetic'?l.magnetic:field==='overlap'?l.overlap:l.total;
}
// Map values onto [0,1] on a log scale, or [-1,1] for the signed overlap.
function normalizer(values,signed=field==='overlap') {
  const finite=values.filter(v=>Number.isFinite(v));
  if(!finite.length)return null;
  if(signed){
    const sorted=finite.map(Math.abs).sort((a,b)=>a-b), max=sorted[Math.floor((sorted.length-1)*.995)];
    if(!max)return null;
    const v0=Math.max(max*1e-4,sorted[Math.floor((sorted.length-1)*.2)]), d=Math.log1p(max/v0);
    return {f:v=>Number.isFinite(v)?Math.max(-1,Math.min(1,Math.sign(v)*Math.log1p(Math.abs(v)/v0)/d)):0,max,min:-max,density:true};
  }
  const sorted=finite.filter(v=>v>0).sort((a,b)=>a-b);
  if(!sorted.length)return null;
  const at=q=>sorted[Math.floor((sorted.length-1)*q)];
  const lo=Math.log(at(.03)), hi=Math.log(at(.997));
  if(!(hi>lo))return {f:()=>.5,max:sorted.at(-1),min:sorted[0]};
  return {f:v=>v>0?Math.max(0,Math.min(1,(Math.log(v)-lo)/(hi-lo))):0,max:Math.exp(hi),min:Math.exp(lo)};
}

function frameState(w,h) {
  const {config,near,period,spin,tesla,orbitTime}=viewState;
  const t=phase*period, frozen=spinMode();
  const orbitT=frozen?orbitTime:t;
  if(!frozen)viewState.orbitTime=orbitT;
  const gravityPhase=cyclePhase(orbitT,config.period);
  const scene=readings.frame(config,orbitT);
  const bodies=config.kind==='chamber'&&config.beta>0?lab.snapshot(config,gravityPhase,true):scene;
  const sets=readings.sources(config,t,spin,tesla,scene,!frozen&&config.kind!=='chamber');
  const instant=readings.sources(config,t,spin,tesla,scene,false)[0];
  const parts=partChoices(config,bodies);
  const focus=[...parts].find(([,info])=>info.part===focusedPart)?.[0];
  const center=focus?.p||[0,0,0];
  let side=focus?Math.max(6*focus.r,.08*config.scale):config.viewExtent||1.06*Math.max(config.extent,Math.min(1.35*config.extent,near));
  if(element('view').value==='lines'&&(config.kind==='cluster'||config.kind==='shell'))side*=config.kind==='cluster'?3:1.6;
  const project=spaceCamera.projector(w,h,Math.min(w,h)/(2.4*side),center);
  return {config,t,orbitT,gravityPhase,scene,bodies,sets,instant,parts,focus,center,side,project};
}
// The overlap layer shows where the overlap energy sits (B1·B2/μ0, signed).
// Its clock effect is smooth at these scales and is listed in the clock cards.
function overlapDensity(f,x) {
  const set=f.instant;
  let sum=0;
  const groupPairs=(list)=>{
    const fields=list.map(s=>sourcesLab.fieldOf(s,x));
    if(fields.some(b=>!b))return null;
    let total=0;
    for(let i=0;i<fields.length;i++)for(let j=i+1;j<fields.length;j++)total+=fields[i][0]*fields[j][0]+fields[i][1]*fields[j][1]+fields[i][2]*fields[j][2];
    return total;
  };
  for(const g of set.groups){const v=groupPairs(g.members.filter(s=>!s.smeared));if(v===null)return null;sum+=v;}
  if(set.groups.length>1){const v=groupPairs(set.groups.map(g=>({p:g.p,r:g.r,m:g.m})));if(v===null)return null;sum+=v;}
  return sum/sourcesLab.MU0;
}
const evaluate=(f,p)=>field==='overlap'?{overlap:overlapDensity(f,p)}:readings.layers(f.config,f.scene,f.sets,p);
const sampledField=(f,p)=>f.sample?f.sample(p):layerValue(evaluate(f,p));

function paintLattice(list,f) {
  const {center,side,project}=f;
  const n=f.sample?10:f.config.kind==='chamber'&&f.config.level===3?6:f.config.kind==='cluster'?(field==='stacks'?12:16):8, stride=n+1, half=(f.sample ? .98 : .66)*side, cell=2*half/n;
  const base=[], raw=[];
  for(let k=0;k<=n;k++)for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const p=[center[0]+half*(i/n*2-1),center[1]+half*(j/n*2-1),center[2]+half*(k/n*2-1)];
    base.push(p);raw.push(sampledField(f,p));
  }
  const norm=f.normalize?f.normalize(raw):normalizer(raw);
  const level=raw.map(v=>norm?norm.f(v):0);
  const at=(i,j,k)=>level[(Math.max(0,Math.min(n,k))*stride+Math.max(0,Math.min(n,j)))*stride+Math.max(0,Math.min(n,i))];
  const nodes=base.map((p,index)=>{
    const i=index%stride, j=Math.floor(index/stride)%stride, k=Math.floor(index/stride/stride);
    const d=[(at(i+1,j,k)-at(i-1,j,k))/2,(at(i,j+1,k)-at(i,j-1,k))/2,(at(i,j,k+1)-at(i,j,k-1))/2];
    const size=Math.hypot(...d), pull=size?.6*cell*Math.tanh(5*size)/size:0;
    return {q:project(p.map((v,a)=>v+pull*d[a])),n:level[index]};
  });
  const rim=v=>v===0||v===n;
  const edge=(a,b,outer)=>{
    const m=(a.n+b.n)/2, strength=Math.abs(m);
    if(outer)list.seg(a.q,b.q,field==='magnetic'?[150,220,255]:[90,140,255],.8,1.6);
    else list.seg(a.q,b.q,(f.tint||tint)(m),.2+.7*strength,.7+1.9*strength);
  };
  for(let k=0;k<=n;k++)for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const index=(k*stride+j)*stride+i, a=nodes[index];
    if(i<n)edge(a,nodes[index+1],rim(j)&&rim(k));
    if(j<n)edge(a,nodes[index+stride],rim(i)&&rim(k));
    if(k<n)edge(a,nodes[index+stride*stride],rim(i)&&rim(j));
  }
  return norm;
}

// Clock-rate well over the orbital plane. Bodies sit at the well's depth.
function paintWell(list,f) {
  const {center,side,project}=f, cols=f.sample?40:f.config.kind==='chamber'&&f.config.level===3?26:f.config.kind==='cluster'?(field==='stacks'?56:72):36;
  const values=[];
  for(let j=0;j<=cols;j++)for(let i=0;i<=cols;i++)values.push(sampledField(f,[center[0]+side*(i/cols*2-1),center[1]+side*(j/cols*2-1),center[2]]));
  const norm=f.normalize?f.normalize(values):normalizer(values);
  const depth=.6*side, heights=values.map(v=>norm?-depth*norm.f(v):0);
  const point=(i,j)=>[center[0]+side*(i/cols*2-1),center[1]+side*(j/cols*2-1),center[2]+heights[j*(cols+1)+i]];
  const projected=[];for(let j=0;j<=cols;j++)for(let i=0;i<=cols;i++)projected.push(project(point(i,j)));
  for(let j=0;j<cols;j++)for(let i=0;i<cols;i++){
    const k=j*(cols+1)+i, corners=[projected[k],projected[k+1],projected[k+cols+2],projected[k+cols+1]];
    const nv=norm?(norm.f(values[k])+norm.f(values[k+1])+norm.f(values[k+cols+2])+norm.f(values[k+cols+1]))/4:0;
    const [r,g,b]=(f.tint||tint)(nv);
    list.poly(corners,`rgba(${r},${g},${b},${.2+.35*Math.abs(nv)})`,`rgba(${Math.min(255,r+40)},${Math.min(255,g+40)},${Math.min(255,b+40)},.55)`,.5);
  }
  f.surface=(x,y)=>{
    const u=((x-center[0])/side+1)/2*cols, v=((y-center[1])/side+1)/2*cols;
    if(u<0||v<0||u>cols||v>cols)return null;
    const i=Math.min(cols-1,Math.floor(u)),j=Math.min(cols-1,Math.floor(v)),fu=u-i,fv=v-j,k=j*(cols+1)+i;
    return center[2]+heights[k]*(1-fu)*(1-fv)+heights[k+1]*fu*(1-fv)+heights[k+cols+1]*(1-fu)*fv+heights[k+cols+2]*fu*fv;
  };
  return norm;
}

function marching(grid,cols,threshold,emit) {
  const stride=cols+1;
  for(let j=0;j<cols;j++)for(let i=0;i<cols;i++){
    const k=j*stride+i, v=[grid[k],grid[k+1],grid[k+stride+1],grid[k+stride]];
    const corners=[[i,j],[i+1,j],[i+1,j+1],[i,j+1]], hits=[];
    for(let e=0;e<4;e++){
      const g=(e+1)%4,a=v[e],b=v[g];
      if((a>threshold)===(b>threshold))continue;
      const q=(threshold-a)/(b-a),[x,y]=corners[e],[u,w]=corners[g];
      hits.push([x+q*(u-x),y+q*(w-y)]);
    }
    for(let h=0;h+1<hits.length;h+=2)emit(hits[h],hits[h+1]);
  }
}

function paintSlices(list,f) {
  const {center,side,project}=f, selection=element('slice').value;
  const planes=selection==='all'?['xy','xz','yz']:[selection], cols=f.sample?28:f.config.kind==='chamber'&&f.config.level===3?28:f.config.kind==='cluster'?(field==='stacks'?44:72):40;
  const grids=planes.map(name=>{
    const values=[];
    for(let j=0;j<=cols;j++)for(let i=0;i<=cols;i++){
      const offset=labCamera.plane(name,side*(i/cols*2-1),side*(j/cols*2-1));
      values.push(sampledField(f,center.map((c,a)=>c+offset[a])));
    }
    return {name,values};
  });
  const norm=f.normalize?f.normalize(grids.flatMap(g=>g.values)):normalizer(grids.flatMap(g=>g.values));
  const signed=f.signed??(field==='overlap');
  const cuts=signed?[-.9,-.7,-.5,-.3,-.12,.12,.3,.5,.7,.9]:[.08,.2,.32,.44,.55,.65,.74,.82,.89,.95];
  for(const {name,values} of grids){
    const at=(u,v)=>project(center.map((c,a)=>c+labCamera.plane(name,side*(u/cols*2-1),side*(v/cols*2-1))[a]));
    const outline=[at(0,0),at(cols,0),at(cols,cols),at(0,cols)];
    list.poly(outline,'rgba(28,51,74,.16)','rgba(82,108,134,.45)',.8);
    if(!norm)continue;
    const grid=values.map(norm.f);
    for(const cut of cuts)marching(grid,cols,cut,(a,b)=>list.seg(at(...a),at(...b),(f.tint||tint)(cut),.9,1.25));
  }
  return norm;
}

// Magnetic field lines traced through the summed field of every source.
function paintLines(list,f) {
  const set=f.instant, {center,side,project}=f;
  const many=set.list.length>40;
  const steady=false;
  // Large networks: each chamber acts through its net moment, and only the
  // chambers of the two central cubes seed lines.
  const sources=many?set.groups.filter(g=>Math.hypot(...g.m)>0).map(g=>({p:g.p,r:g.r,m:g.m,cube:g.cube})):set.list.filter(s=>!s.smeared);
  const seeds=many?sources.filter(s=>s.cube===undefined||s.cube<2):sources;
  if(!sources.length||!viewState.tesla)return null;
  const fieldAt=x=>{
    let b=[0,0,0];
    for(const s of sources){
      const v=s.at&&!steady?sourcesLab.field({list:[s],t:set.t},x,true):sourcesLab.fieldOf(s,x);
      if(!v)return null;
      b=[b[0]+v[0],b[1]+v[1],b[2]+v[2]];
    }
    return b;
  };
  const limit=side*1.12, lines=[];
  let lo=Infinity,hi=-Infinity;
  const trace=(start,sign,owner)=>{
    let p=start;const points=[];
    for(let step=0;step<420;step++){
      const b=fieldAt(p);if(!b)break;
      const mag=Math.hypot(...b);if(!mag)break;
      let nearest=Infinity;for(const o of sources)nearest=Math.min(nearest,Math.hypot(p[0]-o.p[0],p[1]-o.p[1],p[2]-o.p[2]));
      const h=sign*Math.max(.12*smallest,.004*side,Math.min(.05*side,.12*nearest));
      const mid=p.map((v,i)=>v+h/2*b[i]/mag), bm=fieldAt(mid);if(!bm)break;
      const mm=Math.hypot(...bm);if(!mm)break;
      points.push({p,mag});lo=Math.min(lo,mag);hi=Math.max(hi,mag);
      p=p.map((v,i)=>v+h*bm[i]/mm);
      if(Math.max(...p.map((v,i)=>Math.abs(v-center[i])))>limit)break;
      if(step>3&&sources.some(o=>o!==owner&&Math.hypot(p[0]-o.p[0],p[1]-o.p[1],p[2]-o.p[2])<o.r))break;
    }
    return points;
  };
  const seedsPer=seeds.length>16?4:seeds.length>6?6:10;
  const smallest=Math.min(...sources.map(s=>s.r));
  for(const s of seeds){
    const m=Math.hypot(...s.m);if(!m)continue;
    const axis=s.m.map(v=>v/m);
    const u=Math.abs(axis[2])<.9?[0,0,1]:[1,0,0];
    const e1=[axis[1]*u[2]-axis[2]*u[1],axis[2]*u[0]-axis[0]*u[2],axis[0]*u[1]-axis[1]*u[0]], e1n=Math.hypot(...e1);
    const a1=e1.map(v=>v/e1n), a2=[axis[1]*a1[2]-axis[2]*a1[1],axis[2]*a1[0]-axis[0]*a1[2],axis[0]*a1[1]-axis[1]*a1[0]];
    for(let k=0;k<seedsPer;k++){
      const lon=lab.TAU*k/seedsPer, lat=[.28,.5,.75][k%3];
      const dir=axis.map((v,i)=>v*Math.cos(lat)+Math.sin(lat)*(a1[i]*Math.cos(lon)+a2[i]*Math.sin(lon)));
      const points=trace(s.p.map((v,i)=>v+1.04*s.r*dir[i]),1,s);
      if(points.length>2)lines.push(points);
    }
  }
  // Small magnets in a large view: also trace the combined field through
  // the space between them, both ways from seeds spread over a sphere.
  if(smallest<.03*side){
    const count=18, golden=Math.PI*(3-Math.sqrt(5));
    for(let k=0;k<count;k++){
      const z=1-2*(k+.5)/count, r=Math.sqrt(1-z*z), a=golden*k, R=.32*side;
      const seed=[center[0]+R*r*Math.cos(a),center[1]+R*r*Math.sin(a),center[2]+R*z];
      const back=trace(seed,-1,null).reverse(), forward=trace(seed,1,null);
      const points=[...back,...forward.slice(1)];
      if(points.length>2)lines.push(points);
    }
  }
  const llo=Math.log(lo),lhi=Math.log(hi);
  for(const points of lines){
    let prev=null;
    for(const {p,mag} of points){
      const q=project(p);
      if(prev){
        const t=lhi>llo?(Math.log(mag)-llo)/(lhi-llo):.5;
        list.seg(prev,q,mix(palettes.magnetic,.35+.65*t),.85,.9+1.2*t);
      }
      prev=q;
    }
  }
  for(const s of sources){
    const m=Math.hypot(...s.m);if(!m)continue;
    const a=project(s.p),b=project(s.p.map((v,i)=>v+1.9*s.r*s.m[i]/m));
    list.seg(a,b,[255,255,255],.95,2.2);
  }
  return {max:hi,min:lo,lines:lines.length};
}

function partChoices(config,scene) {
  const parts=new Map();
  if(config.kind!=='chamber'||config.level!==1)return parts;
  let spheres=0,magnets=0,tracks=0;
  for(const body of scene.bodies) {
    const charge=config.pattern==='sync'&&chargePartLevel();
    const label=body.type==='core'?(charge?'Core Magnet · volume spring':'Central magnet'):body.type==='body'?(charge?'Charged sphere ':'Heavy sphere ')+(++spheres):
      body.type==='magnet'?(charge?'Orbit Magnet · levitation spring ':'Orbiting electromagnet ')+(++magnets):'Averaged track '+(++tracks);
    parts.set(body,{label,part:label});
  }
  return parts;
}

const latticeCache=new Map();
function planetLattice(config) {
  const R=config.extent, inner=config.bands[0][0], b=R/7, a=4/Math.sqrt(3)*b, key=R;
  if(latticeCache.has(key))return latticeCache.get(key);
  const fcc=[[0,0,0],[0,.5,.5],[.5,0,.5],[.5,.5,0]], sites=[], n=Math.ceil(R/a)+1;
  for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++)for(let l=-1;l<=1;l++)for(const f of fcc)for(const sub of [0,1]){
    const p=[(i+f[0]+sub*.25-.125)*a,(j+f[1]+sub*.25-.125)*a,(l+f[2]+sub*.25-.125)*a], r=Math.hypot(...p);
    if(Math.abs(p[2])<.75*b&&r>=inner&&r<=R)sites.push({p,sub});
  }
  const bonds=[];
  for(let i=0;i<sites.length;i++)for(let j=i+1;j<sites.length;j++)
    if(sites[i].sub!==sites[j].sub&&Math.abs(Math.hypot(...sites[i].p.map((v,x)=>v-sites[j].p[x]))-b)<1e-6*b)bonds.push([i,j]);
  const value={sites,bonds};latticeCache.set(key,value);return value;
}
function addBodies(list,f,w,h) {
  const {config,bodies,project,parts,gravityPhase}=f, scale=project.scale;
  const lift=p=>f.surface&&element('view').value==='well'?[p[0],p[1],f.surface(p[0],p[1])??p[2]]:p;
  const guide=(points,rgb,alpha=.45,width=1)=>{for(let i=1;i<points.length;i++)list.seg(project(lift(points[i-1])),project(lift(points[i])),rgb,alpha,width);};
  const circle=(r,plane='xy',c=[0,0,0])=>Array.from({length:73},(_,i)=>c.map((v,a)=>v+labCamera.plane(plane,r*Math.cos(lab.TAU*i/72),r*Math.sin(lab.TAU*i/72))[a]));
  if(config.kind==='shell'){
    for(const r of [config.extent,config.bands[0][0]])for(const plane of ['xy','xz','yz'])guide(circle(r,plane),[124,155,178],.35);
    // Equatorial cut through the diamond lattice. Schematic spacing: each
    // drawn node stands for a huge block of real 17 m bonds. The two
    // sublattices breathe on the 5 s cube cycle, half a cycle apart when flipped.
    const k=f.scene.scale||1, {sites,bonds}=planetLattice(config), t=gravityPhase*config.period;
    const breath=sub=>lab.breathing(config.pulse?0:t+(sub&&config.mode==='flipped'?2.5:0)).A/3.5;
    const at=s=>project(lift(s.p.map(v=>v*k)));
    for(const [a,b] of bonds)list.seg(at(sites[a]),at(sites[b]),[150,190,214],.22,1);
    for(const s of sites){
      const q=at(s), r=Math.max(1.6,2.6*breath(s.sub)**3*Math.min(1.6,q[3]*1.2));
      list.custom(q[2],ctx=>disk(ctx,q[0],q[1],r,s.sub?'#62c6f3':'#f6bd6b','#0b1725'));
    }
    const q=project([0,0,0]), size=scale*q[3]*config.extent;
    list.custom(q[2],ctx=>{const g=ctx.createRadialGradient(q[0]-size*.3,q[1]-size*.35,size*.05,q[0],q[1],size);g.addColorStop(0,'rgba(200,248,228,.30)');g.addColorStop(1,'rgba(35,101,95,.16)');disk(ctx,q[0],q[1],size,g,'rgba(215,247,255,.35)');});
  }
  if(config.kind==='ring')guide(circle(config.r),[104,130,169],.55);
  if(config.level>=10){
    // The held ball: cavity wall, ball edge, mantle edge.
    for(const r of [config.model.inner,...(config.viewExtent?[]:[config.model.ball]),...(config.model.size>1&&!config.viewExtent?[config.model.R]:[])])for(const plane of ['xy','xz','yz'])guide(circle(r,plane),[124,155,178],.35);
    const q=project([0,0,0]), outer=scale*q[3]*config.model.ball, hole=scale*q[3]*config.model.inner;
    list.custom(q[2]+1e-9,ctx=>{const g=ctx.createRadialGradient(q[0],q[1],hole,q[0],q[1],Math.max(hole+1,outer));g.addColorStop(0,'rgba(200,248,228,.04)');g.addColorStop(.1,'rgba(160,220,210,.22)');g.addColorStop(1,'rgba(35,101,95,.12)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(q[0],q[1],outer,0,lab.TAU);ctx.arc(q[0],q[1],hole,0,lab.TAU,true);ctx.fill();});
    for(const track of f.scene.tracks){
      const speed=config.model.speeds[track.ring], rgb=track.sign>0?[246,189,107]:[98,198,243];
      guide(Array.from({length:97},(_,k)=>track.point(lab.TAU*k/96)),rgb,.25+.6*speed,track.top?2.2:1.1);
    }
  }
  else if(config.kind==='cluster')for(const [i,track] of f.scene.tracks.entries())guide(Array.from({length:65},(_,k)=>track.point(lab.TAU*k/64)),config.level===9?(i%2?[98,198,243]:[246,189,107]):[95,156,180],config.level===9?.42:.35,config.level===9?1.2:1);
  if(config.kind==='kerr'){
    const orbits=Array.from({length:73},(_,i)=>exact.centers(config.model,config.period*i/72));
    for(let j=0;j<12;j++)guide(orbits.map(frame=>frame[j]),[114,142,188],.35);
    const q=project([0,0,0]);
    list.custom(q[2],ctx=>disk(ctx,q[0],q[1],Math.max(3,scale*q[3]*config.model.horizon),'#070b13','#c7a986'));
  }
  if(config.kind==='chamber'&&config.level<3){
    // Trails over the last 0.45 s of the research motion.
    const steps=config.level===1?36:18, span=.45/config.period;
    const tracks=Array.from({length:steps+1},(_,i)=>lab.snapshot(config,gravityPhase-span*(1-i/steps),true).bodies);
    for(let i=0;i<tracks[0].length;i++){
      const type=tracks[0][i].type;if(type==='core'||type==='average')continue;
      const pts=tracks.map(frame=>frame[i].p);
      for(let k=1;k<pts.length;k++)list.seg(project(lift(pts[k-1])),project(lift(pts[k])),type==='magnet'?[103,187,236]:[226,196,140],.08+.55*k/pts.length,1.1);
    }
  }
  if(config.kind==='chamber'&&config.level===1){
    // The chamber's clearance envelope, turning with the whole-chamber rotation Q.
    const Q=lab.chamberFrame(gravityPhase*config.period,config.scale), R=config.envelope;
    for(const [a,b] of [[[1,0,0],[0,1,0]],[[0,1,0],[0,0,1]],[[0,0,1],[1,0,0]]]){
      const u=Q(a),v=Q(b);
      guide(Array.from({length:73},(_,i)=>{const c=Math.cos(lab.TAU*i/72),d=Math.sin(lab.TAU*i/72);return [R*(c*u[0]+d*v[0]),R*(c*u[1]+d*v[1]),R*(c*u[2]+d*v[2])];}),[150,182,206],.22);
    }
  }
  const hits=[], candidates=new Map(parts);
  if(config.kind==='ring'){let count=0;for(const body of bodies.bodies)if(body.type==='planet'||body.type==='ring'){count++;candidates.set(body,{label:body.type==='ring'?'Ring '+count:'Lattice '+count,level:body.type==='ring'?6:4});}}
  if(config.kind==='chamber'&&config.level>1){let count=0;for(const body of bodies.bodies)if(body.type==='core'){count++;candidates.set(body,{label:'Chamber '+count,level:1});}}
  if(config.kind==='cluster'||config.kind==='kerr')for(const [i,body] of bodies.bodies.entries()){
    const label=body.level===7?'Level 7 formation':body.level===4?'Planet lattice':body.level===3?'Diamond network':body.level===2?'Cube':'Chamber';
    candidates.set(body,{label:label+' '+(i+1),level:body.level});
  }
  const tones={core:['#ffe5b2','#88603c'],planet:['#c8f8e4','#23655f'],ring:['#c8f8e4','#23655f'],body:['#ded3b9','#69624f'],magnet:['#bcecff','#286993'],module:['#c2e6f8','#346487']};
  // The toolkit can light up one kind of body (core, magnet or body) and dim the rest, at the chamber's own scale.
  const lit=config.kind==='chamber'&&config.level===1?window.KIT_HIGHLIGHT:'', glow=(q,r)=>list.custom(q[2]-1e-6,ctx=>{
    ctx.strokeStyle='#ffd18c';ctx.lineWidth=2;ctx.setLineDash([5,4]);ctx.beginPath();ctx.arc(q[0],q[1],Math.max(14,r+7),0,lab.TAU);ctx.stroke();ctx.setLineDash([]);});
  for(const body of bodies.bodies){
    const q=project(lift(body.p)), dim=lit&&body.type!==lit?.22:1;
    const radius=Math.max(body.type==='planet'||body.type==='core'?4:1.35,scale*q[3]*body.r);
    if((body.type==='core'||body.type==='magnet')&&body.axis){
      // Magnets are cylinders, 0.01 s in radius and 0.02 s long, along their moment.
      const half=.01*config.scale, a=project(lift(body.p.map((v,i)=>v-body.axis[i]*half))), b=project(lift(body.p.map((v,i)=>v+body.axis[i]*half)));
      const width=Math.max(2.4,2*scale*q[3]*.01*config.scale), color=body.type==='core'?'#f18b91':'#62c6f3';
      list.custom(q[2],(ctx,fog)=>{
        ctx.globalAlpha=(.6+.4*fog)*dim;ctx.lineCap='round';
        ctx.strokeStyle='#0b1725';ctx.lineWidth=width+2;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();
        ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();
        ctx.fillStyle='#fff6';ctx.beginPath();ctx.arc(b[0],b[1],width*.32,0,lab.TAU);ctx.fill();
        ctx.globalAlpha=1;ctx.lineCap='butt';
      });
      if(lit===body.type)glow(q,Math.hypot(b[0]-a[0],b[1]-a[1])/2+width/2);
      if(candidates.has(body))hits.push({...candidates.get(body),p:q,hit:Math.max(9,width+3)});
      continue;
    }
    if(body.type==='average'){
      if(config.level===1)list.custom(q[2],ctx=>disk(ctx,q[0],q[1],radius,null,'#7494ad4a'));
      continue;
    }
    const tone=tones[body.type], size=body.type==='ring'||body.type==='module'?Math.max(4,radius):radius;
    list.custom(q[2],(ctx,fog)=>{
      const shade=ctx.createRadialGradient(q[0]-size*.22,q[1]-size*.27,size*.04,q[0],q[1],size);
      shade.addColorStop(0,tone[0]);shade.addColorStop(1,tone[1]);
      ctx.globalAlpha=(.55+.45*fog)*dim;disk(ctx,q[0],q[1],size,shade,'#d7f7ff68');ctx.globalAlpha=1;
    });
    if(lit===body.type)glow(q,size);
    if(candidates.has(body))hits.push({...candidates.get(body),p:q,hit:Math.max(9,size+3)});
  }
  if(config.kind==='shell'){
    const q=project([.82*config.extent,0,0]);
    list.custom(q[2],ctx=>disk(ctx,q[0],q[1],5,'#91dcff','#0b1725'));
    hits.push({label:'Chamber network',level:3,p:q,hit:10});
    hits.push({label:'One chamber',level:1,p:project([0,0,0]),hit:0});
  }
  if(config.level===3&&config.kind==='chamber')for(let i=0;i<(config.cubes||6);i++){
    const group=config.centers.slice(i*8,i*8+8);
    const c=[0,1,2].map(axis=>group.reduce((sum,p)=>sum+p[axis],0)/8), q=project(c);
    list.custom(q[2],ctx=>disk(ctx,q[0],q[1],5,'#b6d9ea','#0b1725'));
    hits.push({label:'Cube '+(i+1),level:2,p:q,hit:9});
  }
  return hits;
}

function paintProbes(ctx,f,w,h) {
  const {config,project,gravityPhase,t}=f;
  const lift=p=>f.surface&&element('view').value==='well'?[p[0],p[1],f.surface(p[0],p[1])??p[2]]:p;
  const points=config.level>=8?{
    core:config.kind==='kerr'?f.scene.centers[0]:[0,0,0],
    near:[viewState.near*Math.cos(bearing),viewState.near*Math.sin(bearing),0],
    far:[viewState.far*Math.cos(bearing),viewState.far*Math.sin(bearing),0],
  }:lab.samplePoints(config,gravityPhase,viewState.near,viewState.far,bearing,viewState.coreMode);
  const held=config.mode==='stack'&&config.family==='held';
  points.peak=held?null:readings.peakPosition(peakClocks[config.level-1],config,f.orbitT);
  const peakLabel=config.mode==='stack'?'Ring rider · '+fractionText(config.model.riderLoss):'Highest time dilation';
  const coreLabel=held?'Held cavity · '+fractionText(config.model.atCenter):'Surface / center clock';
  for(const [key,text,color] of [['peak',peakLabel,colors.anchor],['core',coreLabel,colors.gravity],['near','Nearby clock',colors.near],['far','Distant clock',colors.magnetic]]){
    if(!points[key])continue;
    const p=project(lift(points[key]));
    if(key==='core'&&points.peak){const q=project(lift(points.peak));if(Math.hypot(q[0]-p[0],q[1]-p[1])<14)continue;}
    if(p[0]<5||p[0]>w-5||p[1]<15||p[1]>h-5)continue;
    disk(ctx,p[0],p[1],key==='peak'?5:4,color,'#0b1725');labelPoint(ctx,text,p,color,w);
  }
}

function updateNavigation(hits) {
  const select=element('component');
  hits.sort((a,b)=>a.label.localeCompare(b.label,undefined,{numeric:true}));
  const key=hits.map(hit=>hit.label).join('/')+'|'+focusedPart;
  if (select.dataset.key!==key||!select.options.length) {
    select.replaceChildren(new Option(hits.length?'Open or focus component…':'No components available',''),...hits.map((hit,i)=>new Option(hit.label,String(i))));
    const selected=hits.findIndex(hit=>hit.part===focusedPart);
    if(selected>=0)select.value=String(selected);
    select.dataset.key=key;
  }
  select.disabled=!hits.length;
  const trail=element('navigation-path'), trailKey=history.map(x=>x.label).join('/');
  if(trail.dataset.key!==trailKey){
    trail.replaceChildren(...history.map((item,i)=>{const b=document.createElement('button');b.type='button';b.dataset.depth=i;b.textContent=item.label;return b;}));
    trail.dataset.key=trailKey;
  }
}

function legend(ctx,w,h,norm,view,style) {
  if(!norm)return;
  const x=w-176,y=h-58,width=150;
  ctx.fillStyle='#0a1420d9';ctx.fillRect(x-10,y-20,width+20,50);
  for(let i=0;i<width;i++){
    const n=(style?.signed??(field==='overlap'))?i/width*2-1:i/width;
    const [r,g,b]=view==='lines'?mix(palettes.magnetic,.35+.65*i/width):(style?.tint||tint)(n);
    ctx.fillStyle=`rgb(${r},${g},${b})`;ctx.fillRect(x+i,y,1,10);
  }
  ctx.font='11px system-ui';ctx.fillStyle='#c7d7e6';
  const title=style?.title??(view==='lines'?'Field strength':field==='overlap'?'Interference energy · opposed ← → aligned':field==='stacks'?'Stacks’ own lag (log scale)':'Temporal drag (log scale)');
  ctx.fillText(title,x,y-6,width);
  const fmt=style?.fmt??(v=>view==='lines'?(v>=1e-3?rounded(v)+' T':v.toExponential(1)+' T'):norm.density?(v<0?'−':'')+Math.abs(v).toExponential(1)+' J/m³':lag(3600*v));
  ctx.fillText(fmt(norm.min),x,y+23);ctx.textAlign='right';ctx.fillText(fmt(norm.max),x+width,y+23);ctx.textAlign='left';
}

function renderBeamMap(ctx,w,h) {
  syncBeamFieldChips();
  if(beamView.calm){renderCalmChamber(ctx,w,h);return;}
  if(beamView.shell){renderStasisShells(ctx,w,h);return;}
  if(beamView.crystal?.stasis){renderStasisMap(ctx,w,h);return;}
  if(beamView.crystal){renderCrystalMap(ctx,w,h);return;}
  if(beamView.pulse){renderPulseMap(ctx,w,h);return;}
  const study=clockRateSweepData, view=element('view').value;
  const signed=!beamView.stationary&&element('beam-layer').value==='change';
  const geometry=chamberBeam.frame(lab,study,beamView,phase*study.periodSeconds);
  const {chambers,probes,sample,differenceScale}=geometry;
  const focus=chambers.find((_,i)=>focusedPart==='beam-chamber-'+i);
  const center=focus?.center??[0,0,0];
  const side=focus?1.25*lab.envelope*lab.research.s*beamView.lengthScale:1.08*Math.hypot(...probes[1].p);
  const project=spaceCamera.projector(w,h,Math.min(w,h)/(3.1*side),center);
  const tint=n=>mix(signed&&n<0?palettes.magnetic:palettes.gravity,Math.abs(n));
  const normalize=values=>{
    if(!signed)return normalizer(values,false);
    const max=8*differenceScale;
    return {min:-max,max,f:v=>Number.isFinite(v)
      ?Math.max(-1,Math.min(1,Math.sign(v)*Math.log1p(Math.abs(v)/differenceScale)/Math.log(9))):0};
  };
  const f={center,side,project,tint,normalize,signed,sample:p=>sample(p,signed)};
  const list=displayList();
  const norm=view==='well'?paintWell(list,f):view==='slices'?paintSlices(list,f):paintLattice(list,f);
  const hits=[];
  for(const [j,chamber] of chambers.entries()){
    if(focus&&chamber!==focus)continue;
    const q=project(chamber.center), label='Chamber '+(j+1);
    for(const [i,other] of (focus?[]:chambers.entries())){
      if(i>=j)break;
      const delta=chamberBeam.directions[j].map((v,k)=>v-chamberBeam.directions[i][k]);
      if(Math.hypot(...delta)<1.1)list.seg(q,project(other.center),[196,222,255],.9,1.8);
    }
    for(const source of chamber.sources){
      const p=project(source.on),size=Math.max(1.35,source.radius*project.scale*p[3]);
      list.custom(p[2],ctx=>disk(ctx,p[0],p[1],size,source.type==='body'?'#edd6ab':'#8ee1ff','#1b283e'));
    }
    list.custom(q[2],ctx=>disk(ctx,q[0],q[1],4.5,'#f1f5fd','#121e2d'));
    hits.push({label,part:'beam-chamber-'+j,p:q,hit:11});
  }
  for(const probe of probes){
    const q=project(probe.p), selected=probe.key===beamView.probe;
    hits.push({label:probe.key==='inside'?'Inside clock':'Outside clock',probe:probe.key,p:q,hit:12});
    if(selected)list.seg(project(center),q,[111,230,205],.65,1.1);
  }
  list.flush(ctx);
  // Name the twelve chambers so the icosahedron reads as twelve separate units.
  if(!focus)for(const {label,p} of hits.filter(hit=>hit.part))if(p[0]>0&&p[0]<w&&p[1]>0&&p[1]<h){
    ctx.font='11px system-ui,sans-serif';ctx.fillStyle='rgba(214,230,250,.85)';ctx.fillText(label.replace('Chamber ',''),p[0]+6,p[1]-6);
  }
  for(const {label,probe,p} of hits.filter(hit=>hit.probe)){
    if(p[0]<0||p[0]>w||p[1]<0||p[1]>h)continue;
    const color=probe===beamView.probe?'#8ff0c8':'#d3e5f3';
    disk(ctx,p[0],p[1],probe===beamView.probe?6:4,color,'#050b13');
    labelPoint(ctx,label,p,color,w);
  }
  legend(ctx,w,h,norm,view,{signed,tint,title:signed?'Temporal drag change (s/h)':'Total temporal drag (s/h)'});
  projector={project,hits,plane:view==='slices'&&element('slice').value!=='all'?element('slice').value:'xy'};
  updateNavigation(hits);
  element('scope-note').textContent=sceneTag('Level 12 · ')+(focus?'Inside chamber '+(chambers.indexOf(focus)+1):'Chamber icosahedron: 12 chambers on its vertices, 30 edges')
    +(beamView.stationary?' · assembly at rest':' · '+beamView.selected.frequencyHz+' Hz drive');
  element('map-note').textContent=(signed
    ?'Drive on minus drive off. Gold shows increased lag and blue shows decreased lag. The signed color scale stays fixed during playback. '
    :'Total instantaneous weak-field lag from the moving masses. ')+
    (view==='well'?'The surface height shows clock lag in the equatorial plane. The chamber markers show their physical positions. ':'')+
    (focus?'Fit 3D view returns to the array.':'Select a chamber to look inside or a probe to select its clock.')+
    ' Drag to rotate and scroll to zoom. Playback slows high frequencies so you can see the motion.';
  renderBeamProbes(probes.map(probe=>({...probe,label:probe.key==='inside'?'Inside clock':'Outside clock',rate:sample(probe.p,!beamView.stationary)})));
}

// ---- Sustained beam: the shape of the beam itself ------------------------
// Every emitter fires continuously; the map shows time-averaged intensity
// relative to the focus on the axial plane (z = 0) and a cross-section
// through the focus, with half-power (−3 dB) and tenth-power (−10 dB)
// outlines. Wave crests stream along the beam as the shot plays.
function sustainedBeam(model) {
  if(beamRunState.beam)return beamRunState.beam;
  const focusWave=model.steadyWave(model.focus), If=focusWave[0]**2+focusWave[1]**2;
  const plane=(u0,u1,v0,v1,step,point)=>{
    const nu=Math.round((u1-u0)/step), nv=Math.round((v1-v0)/step), cells=[];
    for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){
      const p=point(u0+i*step,v0+j*step), wave=model.steadyWave(p);
      cells.push(wave?{p,re:wave[0],im:wave[1],db:10*Math.log10(Math.max(1e-9,(wave[0]**2+wave[1]**2)/If))}:{p,db:null});
    }
    return {nu,nv,cells,at:(i,j)=>cells[i*(nv+1)+j]};
  };
  const dish=model.geometry==='dish', axial=dish?plane(-30,52,-50,50,.6,(x,y)=>[x,y,0]):plane(-32,52,-18,18,.5,(x,y)=>[x,y,0]);
  const cross=plane(-12,12,-12,12,.5,(y,z)=>[model.focus[0],y,z]);
  const A=Math.sqrt(If), behind=model.steady(model.probes.find(p=>p.key==='behind').p);
  let width=0;for(let y=0;y<20;y+=.05)if(model.steady([model.focus[0],y,0])**2<If/2){width=2*y;break;}
  // Temporal-wave energy: how much energy a swing of amplitude A carries is unknown; we borrow the gravitational-wave
  // rate c³ω²A²/(32πG) as a stand-in. Energy flux through the half-power spot,
  // and the general-relativity lag from carrying that energy, D ≈ 1.5·P/(c⁵/G).
  const power=lab.C**3*model.omega**2*A*A/(32*Math.PI*lab.G)*Math.PI*width*width/4;
  beamRunState.beam={axial,cross,A,width,back:(behind/A)**2,lag:model.steadyLag(A),power,grLag:1.5*power*lab.G/lab.C**5};
  // (power and grLag are at the gravitational-wave stand-in rate; the readout scales them by the chosen energy law.)
  return beamRunState.beam;
}
function contour(list,grid,level,project,rgb,alpha,width) {
  const {nu,nv,at}=grid, edge=(a,b)=>{const t=(level-a.db)/(b.db-a.db);return a.p.map((v,k)=>v+t*(b.p[k]-v));};
  for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){
    const c=[at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1)];
    if(c.some(q=>q.db===null))continue;
    const points=[];
    for(let k=0;k<4;k++){const a=c[k],b=c[(k+1)%4];if((a.db>=level)!==(b.db>=level))points.push(edge(a,b));}
    if(points.length===2)list.seg(project(points[0]),project(points[1]),rgb,alpha,width);
    else if(points.length===4){list.seg(project(points[0]),project(points[1]),rgb,alpha,width);list.seg(project(points[2]),project(points[3]),rgb,alpha,width);}
  }
}
function renderSustainedBeam(ctx,w,h) {
  const {model}=beamRunState, beam=sustainedBeam(model), dish=model.geometry==='dish';
  const project=dish?spaceCamera.projector(w,h,Math.min(w/124,h/112),[6,0,0]):spaceCamera.projector(w,h,Math.min(w/92,h/62),[10,0,0]), list=displayList();
  const crest=lab.TAU*phase*48, stops=[[12,26,64],[40,110,220],[120,230,255],[255,226,150]],
    color=n=>{const x=Math.max(0,Math.min(1,n))*3,i=Math.min(2,Math.floor(x)),f=x-i;return stops[i].map((v,k)=>Math.round(v+(stops[i+1][k]-v)*f));};
  const paint=(grid,alpha)=>{
    const {nu,nv,at}=grid;
    for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){
      const c=[at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1)];
      if(c.some(q=>q.db===null))continue;
      const db=(c[0].db+c[1].db+c[2].db+c[3].db)/4, n=Math.max(0,Math.min(1,(db+30)/33));
      if(n<.04)continue;
      const q=c[0], amp=Math.hypot(q.re,q.im)||1, wave=.72+.28*(q.re*Math.cos(crest)-q.im*Math.sin(crest))/amp;
      const [r,g,b]=color(n).map(v=>Math.round(v*wave));
      list.poly(c.map(q=>project(q.p)),'rgba('+r+','+g+','+b+','+(alpha*(.25+.75*n)).toFixed(3)+')');
    }
  };
  let layer3D=null, crestMax=0;
  if(beamField==='temporal'||beamField==='gravity')
    layer3D=paint3DBeamLayer(list,beamRunState,{wave:p=>model.steadyWave(p),inst:psi=>couplingLag(model.coupling,psi),avg:A=>model.steadyLag(A)},[14,0,0],24,project);
  else if(beamField==='crests')crestMax=paintBeamField(list,project,[beam.axial,beam.cross],null,null);
  else{
    paint(beam.axial,.92);paint(beam.cross,.5);
    contour(list,beam.axial,-3,project,[255,240,200],.95,1.6);
    contour(list,beam.axial,-10,project,[150,200,240],.6,1);
    contour(list,beam.cross,-3,project,[255,240,200],.8,1.3);
  }
  list.seg(project([-32,0,0]),project([52,0,0]),[124,159,184],.5,1);
  for(const {p,rear} of model.emitters){
    const q=project(p);
    list.custom(q[2]+1e-3,ctx=>disk(ctx,q[0],q[1],1.8,rear?'#c9a6ff':'#ffd18c'));
  }
  list.flush(ctx);
  const hits=model.probes.map(({key,label,p})=>({label,probe:key,p:project(p),hit:12}));
  for(const hit of hits){
    const selected=hit.probe===beamView.probe, c=selected?colors.total:'#becfe0';
    disk(ctx,hit.p[0],hit.p[1],selected?5:3.5,c,'#07111e');labelPoint(ctx,hit.label,hit.p,c,w);
  }
  if(layer3D)beam3DLegend(ctx,w,h,layer3D);
  else if(beamField==='crests')beamFieldLegend(ctx,w,h,crestMax,'');
  else{
    const scaleX=w-150,scaleY=h-31;
    ctx.font='11px system-ui';ctx.fillStyle='#b5c7d9';ctx.fillText('Beam intensity vs focus',scaleX,scaleY-3);
    for(let i=0;i<130;i++){ctx.fillStyle='rgb('+color(i/129).join(',')+')';ctx.fillRect(scaleX+i,scaleY,1,7);}
    ctx.fillStyle='#b5c7d9';ctx.fillText('−30 dB',scaleX,scaleY+20);ctx.textAlign='right';ctx.fillText('+3 dB',scaleX+130,scaleY+20);ctx.textAlign='left';
  }
  projector={project,hits,plane:'xy'};
  updateNavigation(hits);
  const starlight=4.6e47;
  element('scope-note').textContent=sceneTag('Level 12 · ')+'sustained beam · '+model.emitters.length+(model.emitters.length===1?' emitter':' emitters')+(model.cancel==='endfire'?' (two layers)':'')+' · '+rounded(model.frequency/1e6)+' MHz · wavelength '+distanceText(model.wavelength);
  element('map-note').textContent=(layer3D?(beamField==='gravity'?'Gravity under the assumed coupling. ':'Temporal field under the selected coupling. ')+beam3DNote(element('view').value)
    :beamField==='crests'?'Colour is the wave field ψ at this instant: orange crests, blue troughs, streaming toward the focus. '
    :'Every emitter fires continuously. Brightness is the beam’s intensity relative to the focus; the gold outline is half power (−3 dB), the blue one a tenth (−10 dB). ')
    +'Width at the focus: '+distanceText(beam.width)+'. Behind the array the beam is '+(beam.back<.001?'under 0.1%':rounded(100*beam.back)+'%')+' of the focus intensity'
    +(model.cancel==='endfire'?' — the rear layer (violet) cancels the backward wave.':beam.back>.5?': a flat array fires both ways equally. Try the back-wave canceller.':dish?': behind a dish the emitters’ waves never meet in step, so there is no backward focus.':'.')
    +' At the focus a clock under the '+(model.coupling==='linear'?'linear coupling loses nothing on average (the wave averages out).':'assumed square-root coupling loses '+lag(3600*beam.lag)+'.')
    +' The emitter strength is assumed. '+temporalEnergyNote(beam.A)+'At this swing the beam carries ≈ '+sci(beam.power*temporalEnergyFactor())+' W ('+sci(beam.power*temporalEnergyFactor()/starlight)+'× all starlight)'
    +(1.5*beam.power*temporalEnergyFactor()*lab.G/lab.C**5<.8?', and the gravity of that energy would slow the focus clock by '+lag(3600*beam.grLag*temporalEnergyFactor())+'.':', far past the holding limit: it could not exist.');
  const {paths}=beamRunState, t=phase*model.period;
  renderBeamProbes(model.probes.map((probe,i)=>({...probe,rate:model.lag(paths[i].sample(t)),arrival:paths[i].earliest})));
}

function renderPulseMap(ctx,w,h) {
  if(element('pulse-display').value==='beam'){renderSustainedBeam(ctx,w,h);return;}
  const {model,paths}=beamRunState;
  const dish=model.geometry==='dish', t=phase*model.period, project=dish?spaceCamera.projector(w,h,Math.min(w/124,h/112),[6,0,0]):spaceCamera.projector(w,h,Math.min(w/62,h/58),[16,0,0]);
  const list=displayList(), pointColor=n=>mix([[32,85,121],[76,194,255],[255,220,132]],n);
  if(!beamRunState.grid){
    beamRunState.grid=[];
    for(let x=-12;x<=48;x+=2)for(let j=-5;j<=5;j++)for(let k=-5;k<=5;k++){
      const p=[x,j*1.8,k*1.8], path=model.at(p);
      if(path)beamRunState.grid.push({p,path});
    }
  }
  const axis=project([48,0,0]);
  list.seg(project([-12,0,0]),axis,[124,159,184],.65,1);
  for(const x of [0,12,24,36,48]){
    const plane=[[-8,-8],[8,-8],[8,8],[-8,8]].map(([y,z])=>project([x,y,z]));
    for(let i=0;i<4;i++)list.seg(plane[i],plane[(i+1)%4],[88,126,158],.32,.65);
  }
  for(const {p,path} of beamRunState.grid){
    const amplitude=path.sample(t,true), n=Math.min(1,amplitude/model.compareScale);
    if(n<.016)continue;
    const q=project(p), [r,g,b]=pointColor(Math.sqrt(n));
    list.custom(q[2],ctx=>disk(ctx,q[0],q[1],.8+4*n,'rgba('+r+','+g+','+b+','+(.2+.7*n)+')'));
  }
  for(const {p,delay} of model.emitters){
    const q=project(p), active=t>delay&&t<delay+model.pulseWidth;
    list.custom(q[2],ctx=>disk(ctx,q[0],q[1],2.2,active?'#ffd18c':'#6b819a'));
  }
  list.flush(ctx);
  const hits=model.probes.map(({key,label,p})=>({label,probe:key,p:project(p),hit:12}));
  for(const hit of hits){
    const {p}=hit;
    if(p[0]<0||p[0]>w||p[1]<0||p[1]>h)continue;
    const selected=hit.probe===beamView.probe, color=selected?colors.total:'#becfe0';
    disk(ctx,p[0],p[1],selected?5:3.5,color,'#07111e');
    labelPoint(ctx,hit.label,p,color,w);
  }
  const scaleX=w-134,scaleY=h-31;
  ctx.font='11px system-ui';ctx.fillStyle='#b5c7d9';
  ctx.fillText('Scalar amplitude',scaleX,scaleY-3);
  for(let i=0;i<114;i++){
    ctx.fillStyle='rgb('+pointColor(Math.sqrt(i/113)).join(',')+')';
    ctx.fillRect(scaleX+i,scaleY,1,7);
  }
  ctx.fillStyle='#b5c7d9';ctx.fillText('0',scaleX,scaleY+20);
  ctx.textAlign='right';ctx.fillText(rounded(model.compareScale)+'+',scaleX+114,scaleY+20);ctx.textAlign='left';
  projector={project,hits,plane:'xy'};
  updateNavigation(hits);
  element('scope-note').textContent=sceneTag('Level 12 · ')+model.emitters.length+' emitters · '+rounded(model.frequency/1e6)+' MHz · wavelength '+distanceText(model.wavelength);
  element('map-note').textContent='Color shows the scalar field envelope on a fixed scale. Peak squared amplitude at the focus is '
    +rounded(beamRunState.contrast)+'× the off-axis value. The clock coupling is assumed and the emitters can radiate on either side.';
  renderBeamProbes(model.probes.map((probe,i)=>({...probe,rate:model.lag(paths[i].sample(t)),arrival:paths[i].earliest})));
}


// ---- Level 13: temporal crystal ----------------------------------------
// The Level 12 sustained beam fires at a crystal of chamber icosahedra whose
// centre sits at the beam's focus. temporal-crystal.js solves the exact
// multiple scattering; here we set it up, map it, and sweep the frequency.
const CRYSTAL_CENTER=[24,0,0];
function crystalSolve(crystal,frequency=crystal.frequency,spacing=crystal.spacing,cavity=crystal.cavity) {
  const beam=emittedPulse.model({geometry:crystal.geometry,timing:'focus',frequency,coupling:crystal.coupling,cancel:crystal.cancel},lab.C);
  const k=lab.TAU*frequency/lab.C;
  const sites=temporalCrystal.build({pattern:crystal.pattern,spacing,radius:crystal.radius,cavity,unit:crystal.unit,center:CRYSTAL_CENTER});
  if(sites.length>900)return {beam,sites,tooMany:true};
  const solution=temporalCrystal.solve(sites,k,stasisWave.scatteringStrength(crystal,k),beam.steadyWave);
  const I=p=>{const v=solution.field(p);return v?v[0]**2+v[1]**2:null;};
  const I0=p=>{const v=beam.steadyWave(p);return v?v[0]**2+v[1]**2:null;};
  return {beam,sites,solution,k,core:I(CRYSTAL_CENTER)/I0(CRYSTAL_CENTER),I,I0};
}
const crystalProbes=[
  {key:'core',label:'Crystal core',p:CRYSTAL_CENTER},
  {key:'front',label:'Between beam and crystal',p:[8,0,0]},
  {key:'past',label:'Past the crystal',p:[44,0,0]},
  {key:'side',label:'Beside the crystal',p:[24,18,0]},
  {key:'behind',label:'Behind the beam array',p:[-24,0,0]},
];
function prepareCrystal(crystal) {
  if(crystal.stasis)return prepareStasis(crystal);
  const run=crystalSolve(crystal), period=200/crystal.frequency;
  const state={crystal,run,period,probes:crystalProbes,spectrum:[],integratedLag:()=>0};
  if(run.tooMany)return state;
  const amplitude=p=>{const v=run.solution.field(p);return v?Math.hypot(v[0],v[1]):null;};
  state.amplitudes=crystalProbes.map(probe=>amplitude(probe.p));
  state.lags=state.amplitudes.map(A=>A===null?null:run.beam.steadyLag(A));
  state.integratedLag=(i,t)=>state.lags[i]===null?null:state.lags[i]*t;
  state.bareLag=run.beam.steadyLag(run.beam.steady(CRYSTAL_CENTER));
  // Frequency sweep around the selected beam frequency, a few solves per tick.
  const span=.18, count=49;
  let next=0;
  const fill=()=>{
    if(beamRunState!==state)return;
    const end=Math.min(count,next+(run.sites.length>400?1:run.sites.length>150?2:5));
    for(;next<end;next++){
      const f=crystal.frequency*(1-span+2*span*next/(count-1)), r=crystalSolve(crystal,f);
      state.spectrum.push({f,core:r.core,past:r.I([44,0,0])/r.I0([44,0,0])});
    }
    renderWave();
    if(next<count)setTimeout(fill,0);
    else{state.q=crystalQuality(state.spectrum,crystal.frequency);renderMap();}
  };
  setTimeout(fill,30);
  return state;
}
function crystalQuality(spectrum,f0) {
  // Width of the core resonance nearest the beam frequency: Q = f/Δf.
  let peak=0;spectrum.forEach((s,i)=>{if(Math.abs(s.f-f0)<Math.abs(spectrum[peak].f-f0)+1e-9&&s.core>=spectrum[peak].core*.5)peak=i;});
  for(let i=1;i<spectrum.length-1;i++)if(spectrum[i].core>spectrum[i-1].core&&spectrum[i].core>=spectrum[i+1].core&&Math.abs(spectrum[i].f-f0)<Math.abs(spectrum[peak].f-f0)*1.5&&spectrum[i].core>spectrum[peak].core)peak=i;
  const top=spectrum[peak], half=top.core/2;
  let lo=peak,hi=peak;while(lo>0&&spectrum[lo].core>half)lo--;while(hi<spectrum.length-1&&spectrum[hi].core>half)hi++;
  if(spectrum[lo].core>half||spectrum[hi].core>half||top.core<2)return null;
  return {f:top.f,core:top.core,q:top.f/(spectrum[hi].f-spectrum[lo].f)};
}
function crystalMap(state) {
  if(state.map)return state.map;
  const {run}=state, ref=run.I0(CRYSTAL_CENTER);
  const plane=(u0,u1,v0,v1,step,point)=>{
    const nu=Math.round((u1-u0)/step), nv=Math.round((v1-v0)/step), cells=[];
    for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){
      const p=point(u0+i*step,v0+j*step), v=run.solution.field(p);
      cells.push(v?{p,re:v[0],im:v[1],db:10*Math.log10(Math.max(1e-9,(v[0]**2+v[1]**2)/ref))}:{p,db:null});
    }
    return {nu,nv,cells,at:(i,j)=>cells[i*(nv+1)+j]};
  };
  const reach=state.crystal.radius+3;
  state.map={axial:plane(-6,24+reach+4,-reach-2,reach+2,.5,(x,y)=>[x,y,0]),cross:plane(-reach,reach,-reach,reach,.5,(y,z)=>[24,y,z])};
  return state.map;
}
function renderCrystalMap(ctx,w,h) {
  const state=beamRunState, {crystal,run}=state;
  const scale=Math.min(w/(36+2*crystal.radius),h/(26+1.6*crystal.radius));
  const project=spaceCamera.projector(w,h,scale,[18,0,0]);
  element('scope-note').textContent='Level 13 · '+temporalCrystal.patterns[crystal.pattern].label+' · '+run.sites.length+' scatterers · beam '+rounded(crystal.frequency/1e6)+' MHz (wavelength '+distanceText(lab.C/crystal.frequency)+')';
  if(run.tooMany){
    ctx.fillStyle='#ffd18c';ctx.font='15px system-ui';ctx.fillText(run.sites.length+' scatterers is too many to solve here (limit 900). Reduce the radius or use point sites.',24,40);
    element('map-note').textContent='';projector={project,hits:[],plane:'xy'};return;
  }
  const map=crystalMap(state), list=displayList(), crest=lab.TAU*phase*48;
  const top=Math.max(6,...map.axial.cells.filter(c=>c.db!==null&&Math.hypot(c.p[0]-24,c.p[1])<crystal.radius).map(c=>c.db));
  const stops=[[12,26,64],[40,110,220],[120,230,255],[255,226,150],[255,140,120]];
  const color=n=>{const x=Math.max(0,Math.min(1,n))*4,i=Math.min(3,Math.floor(x)),f=x-i;return stops[i].map((v,k)=>Math.round(v+(stops[i+1][k]-v)*f));};
  const lo=-25, norm=db=>(db-lo)/(top-lo);
  const paintGrid=(grid,alpha)=>{
    const {nu,nv,at}=grid;
    for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){
      const c=[at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1)];
      if(c.some(q=>q.db===null))continue;
      const n=norm((c[0].db+c[1].db+c[2].db+c[3].db)/4);
      if(n<.05)continue;
      const q=c[0], amp=Math.hypot(q.re,q.im)||1, wave=.72+.28*(q.re*Math.cos(crest)-q.im*Math.sin(crest))/amp;
      const [r,g,b]=color(n).map(v=>Math.round(v*wave));
      list.poly(c.map(q=>project(q.p)),'rgba('+r+','+g+','+b+','+(alpha*(.25+.75*Math.min(1,n))).toFixed(3)+')');
    }
  };
  const layer=beamField!=='energy';let layerMax=0, layer3D=null;
  // Under the lab's assumed coupling, each point's clock lag follows its local wave amplitude.
  const lagAt=p=>{const v=run.solution.field(awayFromSites(run.sites,p));return v?run.beam.steadyLag(Math.hypot(v[0],v[1])):NaN;};
  if(layer&&beamField!=='crests')layer3D=paint3DBeamLayer(list,state,{wave:p=>run.solution.field(awayFromSites(run.sites,p)),
    inst:psi=>couplingLag(crystal.coupling,psi),avg:A=>run.beam.steadyLag(A)},CRYSTAL_CENTER,crystal.radius+4,project);
  else if(layer){
    layerMax=paintBeamField(list,project,[map.axial,map.cross],lagAt,null);
  }else{
    paintGrid(map.axial,.9);paintGrid(map.cross,.45);
    contour(list,map.axial,0,project,[255,240,200],.85,1.2);
    contour(list,map.axial,10,project,[255,160,140],.9,1.4);
  }
  drawSites(list,project,run.sites,crystal.spacing,crystal.unit);
  for(const {p} of run.beam.emitters){const q=project(p);list.custom(q[2],ctx=>disk(ctx,q[0],q[1],1.5,'#ffd18c'));}
  list.flush(ctx);
  const hits=crystalProbes.map(({key,label,p})=>({label,probe:key,p:project(p),hit:12}));
  for(const hit of hits){const selected=hit.probe===beamView.probe,c=selected?colors.total:'#becfe0';disk(ctx,hit.p[0],hit.p[1],selected?5:3.5,c,'#07111e');labelPoint(ctx,hit.label,hit.p,c,w);}
  if(layer3D)beam3DLegend(ctx,w,h,layer3D);
  else if(layer)beamFieldLegend(ctx,w,h,layerMax,'m/s² (assumed coupling)');
  else{
    const scaleX=w-150,scaleY=h-31;
    ctx.font='11px system-ui';ctx.fillStyle='#b5c7d9';ctx.fillText('Intensity vs beam alone at core',scaleX-20,scaleY-3);
    for(let i=0;i<130;i++){ctx.fillStyle='rgb('+color(i/129).join(',')+')';ctx.fillRect(scaleX+i,scaleY,1,7);}
    ctx.fillStyle='#b5c7d9';ctx.fillText(lo+' dB',scaleX,scaleY+20);ctx.textAlign='right';ctx.fillText('+'+Math.round(top)+' dB',scaleX+130,scaleY+20);ctx.textAlign='left';
  }
  projector={project,hits,plane:'xy'};
  updateNavigation(hits);
  // Readouts
  const k=run.k, s=stasisWave.scatteringStrength(crystal,k), bragg=temporalCrystal.braggSpacing(crystal.pattern,lab.C/crystal.frequency);
  const A=state.amplitudes[0], omega=lab.TAU*crystal.frequency;
  const energyDensity=lab.C**2*omega**2*A*A/(32*Math.PI*lab.G);
  const volume=4/3*Math.PI*Math.max(crystal.cavity,lab.C/crystal.frequency/4)**3, stored=energyDensity*volume;
  const q=state.q, power=q?stored*omega/q.q:null;
  element('map-note').textContent=(layer?{crests:'Colour is the wave field ψ at this instant: orange crests, blue troughs. ',
      temporal:crystal.coupling==='linear'?'Temporal field: under the linear coupling every clock averages zero lag, so the map is flat. Choose the square-root coupling to see it. ':'Temporal field under the selected coupling. '+beam3DNote(element('view').value),
      gravity:'Gravity under the assumed coupling: '+beam3DNote(element('view').value)}[beamField]
    :'The beam focuses on the crystal’s core. Brightness is intensity compared with the beam alone at that point; the cream outline marks where the crystal makes it as strong as the bare focus (0 dB), the coral one ten times stronger. ')
    +'Core intensity × '+rounded(run.core)+' → the core clock '+(crystal.coupling==='linear'?'still averages zero lag under the linear coupling.':'loses '+lag(3600*state.lags[0])+' (beam alone: '+lag(3600*state.bareLag)+').')
    +' Spacing '+distanceText(crystal.spacing)+' (Bragg match '+distanceText(bragg)+'), strength '+(s<1e-6?sci(s)+' — real gravity barely touches the wave, so the crystal is almost invisible':rounded(s))+'.'
    +(q?' Core resonance at '+rounded(q.f/1e6)+' MHz with Q ≈ '+rounded(q.q)+': it takes about '+rounded(q.q/lab.TAU)+' cycles to fill.':state.spectrum.length<49?' Sweeping the frequency…':'')
    +(power&&crystal.strength!=='real'?' '+temporalEnergyNote(A)+'The core would hold ≈ '+sci(stored*temporalEnergyFactor())+' J of temporal-wave energy, topped up by ≈ '+sci(power*temporalEnergyFactor())+' W. Storing it means the crystal holds the wave’s pressure, so it shares the held-structure limit (2,880 s/h).':'');
  renderBeamProbes(crystalProbes.map((probe,i)=>({...probe,rate:state.lags?.[i]??null,arrival:null})));
}
function renderCrystalSpectrum() {
  const {ctx,w,h}=canvasContext('waves');
  if(!w||!h||!beamRunState?.crystal)return;
  const {spectrum,crystal}=beamRunState;
  const pad={l:58,r:18,t:22,b:36}, f0=crystal.frequency*.82, f1=crystal.frequency*1.18;
  const maxCore=Math.max(2,...spectrum.map(s=>s.core)), yMax=Math.log10(maxCore)*1.08, yMin=-2;
  const X=f=>pad.l+(w-pad.l-pad.r)*(f-f0)/(f1-f0), Y=v=>pad.t+(h-pad.t-pad.b)*(1-(Math.log10(Math.max(1e-2,v))-yMin)/(yMax-yMin));
  ctx.strokeStyle='#33465c';ctx.lineWidth=1;ctx.font='11px system-ui';ctx.fillStyle='#b5c7d9';
  for(let e=Math.ceil(yMin);e<=yMax;e++){ctx.beginPath();ctx.moveTo(pad.l,Y(10**e));ctx.lineTo(w-pad.r,Y(10**e));ctx.stroke();ctx.fillText('×'+(e<0?(10**e).toFixed(-e):10**e),8,Y(10**e)+4);}
  ctx.strokeStyle='#8fa2bb';ctx.beginPath();ctx.moveTo(X(crystal.frequency),pad.t);ctx.lineTo(X(crystal.frequency),h-pad.b);ctx.stroke();
  for(const [key,color] of [['past','#d6b8ff'],['core','#ffd18c']]){
    ctx.strokeStyle=color;ctx.lineWidth=key==='core'?2.2:1.4;ctx.beginPath();
    spectrum.forEach((s,i)=>{const x=X(s.f),y=Y(s[key]);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();
  }
  ctx.fillStyle='#b5c7d9';
  for(const f of [f0,crystal.frequency,f1]){ctx.textAlign='center';ctx.fillText(rounded(f/1e6)+' MHz',X(f),h-12);}
  ctx.textAlign='left';ctx.fillStyle='#ffd18c';ctx.fillText('Core intensity vs beam alone',pad.l+8,pad.t-6);
  ctx.fillStyle='#d6b8ff';ctx.fillText('Past the crystal (transmission)',pad.l+210,pad.t-6);
  element('wave-note').textContent=spectrum.length<49?'Solving the crystal at '+spectrum.length+' of 49 frequencies…':'Each point is a full multiple-scattering solve. Peaks in gold are core resonances; dips in violet are the crystal’s mirror band (Bragg reflection).';
  element('radiation-note').textContent='The vertical line is the selected beam frequency. Narrow peaks store more energy and take longer to fill.';
}
function optimizeCrystal() {
  const button=element('crystal-optimize'), progress=element('crystal-progress');
  if(!beamView?.crystal)return;
  const base=beamView.crystal;
  if(base.stasis){searchStasis(base);return;}
  const bragg=temporalCrystal.braggSpacing(base.pattern,lab.C/base.frequency);
  // Coarse grid over spacing and hollow-core size, then a fine pass around the best.
  const tries=[];
  for(let a=bragg*.82;a<=bragg*1.25;a+=bragg*.02)for(const f of [.45,.55,.62,.7,.8,.92])tries.push([a,f*bragg]);
  let best=null,i=0,refined=false;button.disabled=true;
  const step=()=>{
    const end=Math.min(tries.length,i+3);
    for(;i<end;i++){const [a,cav]=tries[i], r=crystalSolve(base,base.frequency,a,cav);if(!r.tooMany&&(!best||r.core>best.core))best={a,cav,core:r.core};}
    progress.textContent='Trying '+i+' of '+tries.length+' layouts'+(best?' · best so far × '+rounded(best.core):'');
    if(i>=tries.length&&best&&!refined){
      refined=true;
      for(const da of [-.012,-.006,0,.006,.012])for(const dc of [-.08,-.04,0,.04,.08])tries.push([best.a*(1+da),best.cav*(1+dc)]);
    }
    if(i<tries.length){setTimeout(step,0);return;}
    button.disabled=false;
    if(!best){progress.textContent='Every layout had too many scatterers.';return;}
    element('crystal-spacing').value=best.a.toFixed(2);element('crystal-cavity').value=best.cav.toFixed(2);
    progress.textContent='Best: spacing '+best.a.toFixed(2)+' m, core '+best.cav.toFixed(2)+' m → core intensity × '+rounded(best.core)+'.';
    setBeamScene(beamSceneSelection());
  };
  setTimeout(step,0);
}

// ---- Level 14: time stasis chamber --------------------------------------
const stasisWave=createStasisWave(lab,emittedPulse,temporalCrystal);
const stasisSolve=stasisWave.solve, STASIS_LABELS=stasisWave.labels;
// The analysis sphere reaches past the farthest designed cubes (40 m) and the lasers (24 m).
const STASIS_WEAK_LAG=.05, STASIS_ANALYSIS_RADIUS=46;
// The sculpted temporal-charge chamber's flat-space wave lag per watt (studies/time-chamber-coupling.md); the
// gravity searches report their results as a multiple of it.
const CHARGE_FLAT_LAG_PER_W=4.008e-48;
const stasisAudits=new Map();
let stasisSearchTask, stasisTrials;

const stasisMaterialKey=crystal=>[crystal.unit,crystal.strength,crystal.radius].join('/');

function stasisStatus(metrics,settings){
  if(metrics.invalid)return {issue:metrics.invalid};
  const loss=metrics.lagPerW*settings.powerBudget, tide=metrics.tidePerW*settings.powerBudget;
  const issue=loss>STASIS_WEAK_LAG?'Outside weak-field screen':tide>settings.tideLimit?'Above tide limit':'';
  return {loss,tide,issue};
}

function renderStasisRanking(settings){
  if(!stasisTrials)return null;
  const rows=stasisTrials.runs.map((metrics,i)=>{
    const [label,config]=stasisTrials.entries[i];
    return {label,config,metrics,...stasisStatus(metrics,settings)};
  }).sort((a,b)=>(b.metrics.lagPerW??-1)-(a.metrics.lagPerW??-1));
  const best=rows.find(row=>!row.issue);
  element('stasis-ranking-note').textContent='Laser power drawn '+sci(settings.powerBudget,4)+' W (the net power leaving the whole structure) · center tide limit '+sci(settings.tideLimit,4)+' s⁻².';
  const body=element('stasis-ranking-rows');
  body.replaceChildren();
  for(const row of rows){
    const tr=body.insertRow();
    const head=document.createElement('th');head.scope='row';head.textContent=row.label;tr.append(head);
    tr.insertCell().textContent=lag(row.loss===undefined?null:3600*row.loss);
    tr.insertCell().textContent=row.tide===undefined?'—':sci(row.tide,4);
    const nearLimit=row.tide!==undefined&&Math.abs(row.tide/settings.tideLimit-1)<.01;
    tr.insertCell().textContent=(row.issue||(row===best?'Best under limits':'Eligible'))+(nearLimit?' · near tide limit':'');
    if(row===best)tr.className='best';
  }
  return best;
}

function cancelStasisSearch(){
  if(!stasisSearchTask)return;
  stasisSearchTask();
  stasisSearchTask=null;
  element('crystal-optimize').disabled=false;
  element('crystal-progress').textContent='Search stopped when the model changed.';
}

function searchStasis(base){
  const button=element('crystal-optimize'), progress=element('crystal-progress');
  const entries=stasisCandidates(base);
  const runs=new Array(entries.length);
  let complete=0;
  button.disabled=true;
  progress.textContent='Testing '+entries.length+' designs at the same laser power and tide limit…';
  const failed=message=>{
    stasisSearchTask=null;button.disabled=false;
    progress.textContent='Search stopped. '+message;
  };
  try{
    stasisSearchTask=runStasisAnalysis(entries.map(([,config])=>config),{radius:STASIS_ANALYSIS_RADIUS},(i,metrics)=>{
      runs[i]=metrics;complete++;
      progress.textContent='Tested '+complete+' of '+entries.length+' designs…';
    },()=>{
      stasisSearchTask=null;button.disabled=false;
      stasisTrials={entries,runs,material:stasisMaterialKey(base)};
      const best=renderStasisRanking(base.stasis), ranking=element('stasis-ranking');
      ranking.hidden=false;ranking.open=true;
      if(!best){
        progress.textContent='No tested design passed both limits.';
        return;
      }
      writeStasisStructure(best.config);
      element('stasis-preset').value='custom';
      setBeamScene(beamSceneSelection());
      progress.textContent=best.label+' · '+lag(3600*best.loss)+' · best of '+entries.length+' tested designs.';
    },failed);
  }catch(error){failed(error.message);}
}
function stasisProbes(crystal,run) {
  const C=CRYSTAL_CENTER, d=crystal.radius/Math.sqrt(3), far=(Math.max(crystal.radius+20,(run?.extent??0)+8))/Math.sqrt(3);
  return [
    {key:'core',label:'Stasis core',p:C},
    {key:'rider',label:'Core clock riding '+crystal.stasis.rings+' ring'+(crystal.stasis.rings===1?'':'s'),p:C},
    {key:'off',label:'1.5 m off centre',p:[C[0]+1.5,0,0]},
    {key:'surface',label:run?.full?'Among the inner chambers (11 m)':'Crystal surface',p:[C[0]+d,d,d]},
    {key:'outside',label:'Outside the chamber',p:[C[0]+far,far,far]},
  ];
}
function prepareStasis(crystal) {
  const run=stasisSolve(crystal), period=200/crystal.frequency, probes=stasisProbes(crystal,run);
  const state={crystal,run,period,probes,spectrum:[],integratedLag:()=>null,lags:null};
  if(run.tooMany||run.invalid)return state;
  const budget=crystal.stasis.powerBudget;
  const auditKey=stasisStructureKey(crystal);
  function apply(raw){
    // Level 15 designs tuned in their own gravity: the lab solves them in flat space, where they are out of tune.
    // "In the design's own gravity" scales the solved field to the search's result (its wave lag per watt at the
    // gravity strength it reached), keeping the flat-space shape of the field.
    let metrics=raw;
    const design=run.full?stasisWave.designs[run.design]:null;
    if(design?.study&&crystal.stasis.gravity==='search'&&!raw.invalid&&raw.lagPerW>0){
      const f=design.study.ratio*CHARGE_FLAT_LAG_PER_W/raw.lagPerW, sources=raw.sources?raw.sources.slice():raw.sources;
      if(sources)for(let i=3;i<sources.length;i+=4)sources[i]*=f;
      metrics={...raw,lagPerW:raw.lagPerW*f,tidePerW:raw.tidePerW*f,pullPerW:raw.pullPerW*f,sources,gravityScale:f};
    }
    state.metrics=metrics;
    if(metrics.invalid)return;
    const {loss,tide}=stasisStatus(metrics,crystal.stasis);
    state.coreLinear=loss;state.tide=tide;state.pull=metrics.pullPerW*budget;
    state.outsideWeakField=loss>STASIS_WEAK_LAG;
    state.powerScale=budget/metrics.power;
    state.gamma=Math.cosh(crystal.stasis.rings*Math.atanh(.3));
    const {sources}=metrics;
    function lagAt([x,y,z],softening=0){
      let sum=0;
      for(let i=0;i<sources.length;i+=4){
        const dx=x-sources[i],dy=y-sources[i+1],dz=z-sources[i+2];
        const distance=Math.sqrt(dx*dx+dy*dy+dz*dz+softening*softening);
        if(distance>.05)sum+=sources[i+3]/distance;
      }
      return sum*budget;
    }
    state.lagAt=p=>lagAt(p,1.2);
    state.lags=probes.map(probe=>{
      if(state.outsideWeakField)return null;
      if(probe.key==='core')return loss;
      if(probe.key==='rider')return 1-(1-loss)/state.gamma;
      const d=lagAt(probe.p);
      return d>STASIS_WEAK_LAG?null:d;
    });
    // Under hyper-focus the dials use the lags in the focused well (set by renderStasisMap).
    state.integratedLag=(i,t)=>{const lag=(state.focusLags??state.lags)[i];return lag===null||lag===undefined?null:lag*t;};
  }
  if(stasisAudits.has(auditKey))apply(stasisAudits.get(auditKey));
  else{
    const failed=message=>{state.metrics={invalid:message};if(beamRunState===state)renderMap();};
    try{
      state.cancel=runStasisAnalysis([crystal],{radius:STASIS_ANALYSIS_RADIUS,includeSources:true},(_,metrics)=>{
        if(beamRunState!==state)return;
        if(stasisAudits.size>=6)stasisAudits.delete(stasisAudits.keys().next().value);
        stasisAudits.set(auditKey,metrics);
        apply(metrics);renderMap();
      },()=>{},failed);
    }catch(error){failed(error.message);}
  }
  // The resonance trace is solved in a worker, one frequency at a time.
  try{
    const stopSpectrum=runStasisSpectrum(crystal,{count:25,span:.01},point=>{
      if(beamRunState!==state){stopSpectrum();return;}
      state.spectrum.push(point);renderWave();
    },()=>{});
    const stopAnalysis=state.cancel;
    state.cancel=()=>{stopSpectrum();stopAnalysis?.();};
  }catch(error){}
  return state;
}
// ---- Field layers for the crystal scenes (Levels 13 and 14) --------------
let beamField='energy';
// Paint crests, temporal field (clock rate) or gravity (pull = c²|∇D|) over the map planes.
// lagAt(p) gives the clock lag D at a point; grids are uniform planes of cells with p, re, im.
function paintBeamField(list,project,grids,lagAt,skipInner) {
  const kind=beamField, crest=lab.TAU*phase*48;
  for(const grid of grids){
    if(grid.values?.[kind])continue;
    grid.values??={};
    const {nu,nv,at}=grid, vals=new Array(grid.cells.length).fill(null);
    if(kind==='crests')grid.cells.forEach((c,i)=>{if(c.db!==null)vals[i]=Math.hypot(c.re,c.im);});
    else{
      const D=grid.cells.map(c=>c.db===null?null:lagAt(c.p));
      if(kind==='temporal')D.forEach((d,i)=>vals[i]=d);
      else{
        const step=Math.hypot(...at(1,0).p.map((v,m)=>v-at(0,0).p[m]));
        for(let i=1;i<nu;i++)for(let j=1;j<nv;j++){
          const k=i*(nv+1)+j, n=[D[k+nv+1],D[k-nv-1],D[k+1],D[k-1]];
          if(D[k]===null||n.some(v=>v===null))continue;
          vals[k]=lab.C**2*Math.hypot(n[0]-n[1],n[2]-n[3])/(2*step);
        }
      }
    }
    grid.values[kind]=vals;
  }
  let max=0;
  grids.forEach((grid,g)=>grid.values[kind].forEach((v,i)=>{if(v!==null&&!(g===0&&skipInner&&skipInner(grid.cells[i].p)))max=Math.max(max,v);}));
  max=max||1;
  const diverge=x=>{const t=Math.max(-1,Math.min(1,x));return t<0?[Math.round(235+(40-235)*-t),Math.round(240+(120-240)*-t),255]:[255,Math.round(240+(150-240)*t),Math.round(225+(80-225)*t)];};
  const slow=x=>{const t=Math.max(0,Math.min(1,x));return [Math.round(30+225*Math.pow(t,.6)),Math.round(40+140*t*t),Math.round(80+150*Math.pow(t,.8))];};
  grids.forEach((grid,g)=>{
    const {nu,nv,at}=grid, vals=grid.values[kind], alpha=g===0&&skipInner?.65:g>0&&g===grids.length-1?.45:.9;
    for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){
      const idx=[i*(nv+1)+j,(i+1)*(nv+1)+j,(i+1)*(nv+1)+j+1,i*(nv+1)+j+1], c=idx.map(k=>grid.cells[k]);
      if(idx.some(k=>vals[k]===null))continue;
      if(skipInner&&g===0&&c.every(q=>skipInner(q.p)))continue;
      let rgb, a=alpha;
      if(kind==='crests'){const q=c[0], psi=q.re*Math.cos(crest)-q.im*Math.sin(crest);if(Math.hypot(q.re,q.im)<.04*max)continue;rgb=diverge(psi/max);a*=Math.min(1,.1+2.5*Math.abs(psi)/max);}
      else{const v=idx.reduce((s,k)=>s+vals[k],0)/4;rgb=slow(v/max);}
      list.poly(c.map(q=>project(q.p)),'rgba('+rgb.join(',')+','+a.toFixed(3)+')');
    }
  });
  return max;
}
// Temporal field and gravity as true 3D views, using the same painters as the lower levels
// (warped lattice, clock-rate well, contour slices). lagAt(p) gives the clock lag D at a point.
function paint3DBeamLayer(list,state,src,center,side,project) {
  // src.wave(p) → complex amplitude [re, im] of ψ (or null); src.mean(p) → steady lag (default 0);
  // src.inst(ψ, mean) → clock lag at this instant; src.avg(|Ψ|, mean) → lag averaged over a cycle.
  const kind=beamField, view=element('view').value==='lines'?'lattice':element('view').value;
  const mode=src.mode??element('beam-time').value, theta=lab.TAU*phase*48, cs=Math.cos(theta), sn=Math.sin(theta);
  state.layerCache??=new Map();state.layerRange??={};
  const entry=p=>{
    const k=p.map(v=>v.toFixed(3)).join(',');
    let e=state.layerCache.get(k);
    if(!e){const w=src.wave(p);e=w?{re:w[0],im:w[1],mean:src.mean?src.mean(p):0}:null;state.layerCache.set(k,e);}
    return e;
  };
  const lagAt=p=>{const e=entry(p);if(!e)return NaN;return mode==='avg'?src.avg(Math.hypot(e.re,e.im),e.mean):src.inst(e.re*cs-e.im*sn,e.mean);};
  const pull=p=>{const h=.4,g=[0,1,2].map(m=>{const a=p.slice(),b=p.slice();a[m]+=h;b[m]-=h;return (lagAt(a)-lagAt(b))/(2*h);});return lab.C**2*Math.hypot(...g);};
  const sample=kind==='gravity'?pull:lagAt;
  // Linear colour scale that only widens as the cycle plays, so the swings show instead of the scale chasing them.
  const rangeKey=kind+'|'+mode+'|'+view+'|'+element('temporal-energy-law').value;
  const normalize=values=>{
    const fin=values.filter(Number.isFinite);if(!fin.length)return null;
    const r=state.layerRange[rangeKey]??={min:Infinity,max:-Infinity};
    for(const v of fin){if(v<r.min)r.min=v;if(v>r.max)r.max=v;}
    const {min,max}=r;
    return {min,max,f:v=>Number.isFinite(v)&&max>min?Math.max(0,Math.min(1,(v-min)/(max-min))):0};
  };
  const tintFn=kind==='gravity'?n=>mix(palettes.gravity,n):tint;
  const f={center,side,project,tint:tintFn,normalize,sample};
  const norm=view==='well'?paintWell(list,f):view==='slices'?paintSlices(list,f):paintLattice(list,f);
  return {norm,view,tint:tintFn,f,mode};
}
// Each crystal site is a Hyper Time Cube shrunk to fit its cell: the real-size cube (7 m radius, 18.6 m across) at
// spacing/18.6 scale puts its chambers at 7/18.62 = 0.376 × spacing from its centre. Draw it as one.
const ICO_UNIT=(()=>{const g=(1+Math.sqrt(5))/2, v=[[0,1,g],[0,1,-g],[0,-1,g],[0,-1,-g],[1,g,0],[1,-g,0],[-1,g,0],[-1,-g,0],[g,0,1],[-g,0,1],[g,0,-1],[-g,0,-1]].map(p=>{const n=Math.hypot(...p);return p.map(x=>x/n);});
  const edges=[];for(let i=0;i<12;i++)for(let j=i+1;j<12;j++)if(Math.hypot(v[i][0]-v[j][0],v[i][1]-v[j][1],v[i][2]-v[j][2])<1.1)edges.push([i,j]);return {v,edges};})();
function drawSites(list,project,sites,spacing,unit,rgb=[230,242,255]) {
  const units=unit==='point'&&sites.length<=600, r=.376*spacing, dim=rgb.map(v=>Math.round(v*.78));
  for(const p of sites){
    const near=Math.abs(p[2])<.3;
    if(!units){const q=project(p);q[2]+=1e-3;list.dot(q,near?2.2:1.3,near?'rgb('+rgb+')':'rgba('+dim+',.45)');continue;}
    const pts=ICO_UNIT.v.map(v=>project([p[0]+r*v[0],p[1]+r*v[1],p[2]+r*v[2]]));
    for(const [i,j] of ICO_UNIT.edges)list.seg(pts[i],pts[j],near?rgb:dim,near?.75:.35,near?1:.7);
  }
}
// A faint sphere outline (three great circles) marking one crystal's extent.
function drawCrystalShell(list,project,center,radius,rgb,alpha=.28) {
  for(const axis of [0,1,2]){
    const pts=[];
    for(let a=0;a<=40;a++){const t=lab.TAU*a/40, u=[Math.cos(t)*radius,Math.sin(t)*radius], q=center.slice();q[(axis+1)%3]+=u[0];q[(axis+2)%3]+=u[1];pts.push(project(q));}
    for(let a=0;a<40;a++)list.seg(pts[a],pts[a+1],rgb,alpha,1);
  }
}
// The field-layer chips and the View picker follow the beam scene on show.
// Level 12's two views (the chamber icosahedron and the beam), switchable from the stage.
function syncBeamModeTabs() {
  const mode=element('beam-mode').value;
  for(const button of document.querySelectorAll('[data-beammode]'))button.setAttribute('aria-pressed',String(button.dataset.beammode===mode));
}
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-beammode]');if(!button)return;
  const select=element('beam-mode');if(select.value===button.dataset.beammode)return;
  select.value=button.dataset.beammode;select.dispatchEvent(new Event('change',{bubbles:true}));syncBeamModeTabs();
});
element('beam-mode').addEventListener('change',syncBeamModeTabs);
function syncBeamFieldChips() {
  syncBeamModeTabs();
  const chips=Boolean(beamView?.crystal||(beamView?.pulse&&element('pulse-display').value==='beam'));
  element('beam-field-controls').hidden=!chips;
  element('beam-time-control').hidden=Boolean(beamView?.crystal?.stasis);
  if(beamView)element('field-view-control').hidden=Boolean(beamView.shell||beamView.calm)||!(chips||(!beamView.pulse&&!beamView.crystal));
}
// ---- Temporal mechanics: the energy of a temporal wave ---------------------
// In general relativity the squeeze kind of temporal wave travels freely, but the breathing kind (every clock around a
// point slowing together) is tied to energy: ⟨δD⟩ = −(4πGr²/6c⁴)(ε+Σp). A breathing swing δD
// travelling on its own through empty space needs an extra field: the scalar "breathing" mode of scalar–tensor gravity. With matter
// coupling α² = 1/(2ω+3), a swing of amplitude A at angular frequency w carries u = (2ω+3)c²w²A²/(8πG).
// Cassini (Bertotti, Iess & Tortora 2003) gives ω > 40,000. The old stand-in was the gravitational-wave rate c²w²A²/(32πG).
const BRANS_DICKE_OMEGA=40000;
function temporalEnergyFactor() { return element('temporal-energy-law').value==='gw'?1:4*(2*BRANS_DICKE_OMEGA+3); }
// A wavelength-sized region of free temporal wave has compactness factor·(2π)²A²/12; it collapses at 1.
function freeSwingLimit() { return Math.sqrt(12/(temporalEnergyFactor()*4*Math.PI**2)); }
function temporalEnergyNote(A) {
  const f=temporalEnergyFactor(), limit=freeSwingLimit();
  return (f===1?'Energy per swing uses the old gravitational-wave stand-in. ':'Energy per swing is the free temporal wave’s, 320,012× the gravitational-wave rate. ')
    +(A>limit?'A free temporal wave swinging '+rounded(A)+' would collapse within a wavelength; the most a free temporal wave can swing is '+limit.toPrecision(2)+' ('+lag(3600*limit)+' amplitude). ':'');
}
// Clock lag from ψ under the lab's couplings: linear, or the square-root law (the clock stops at ψ = ½).
const couplingLag=(coupling,psi)=>coupling==='linear'?psi:psi>=.5?1:1-Math.sqrt(1-2*psi);
// Field values within 0.5 m of a point scatterer (its body) are read 0.5 m out: its own near field is not physical.
function awayFromSites(sites,p) {
  for(const site of sites){
    const dx=p[0]-site[0],dy=p[1]-site[1],dz=p[2]-site[2],d2=dx*dx+dy*dy+dz*dz;if(d2>=.25)continue;
    const d=Math.sqrt(d2);return d>1e-6?site.map((v,m)=>v+(p[m]-v)*.5/d):[site[0]+.5,site[1],site[2]];
  }
  return p;
}
function beam3DLegend(ctx,w,h,layer) {
  legend(ctx,w,h,layer.norm,layer.view,{tint:layer.tint,title:(beamField==='gravity'?'Pull c²|∇D|':'Temporal drag')+(layer.mode==='avg'?' · cycle average':' · this instant'),
    fmt:beamField==='gravity'?v=>sci(v)+' m/s²':undefined});
}
function beam3DNote(view,mode=element('beam-time').value) {
  const when=mode==='avg'?'Cycle-averaged field. '
    :'At this instant: the temporal waves (clock-rate swings) ride on the steady part; play to watch them. ';
  return when+beam3DViewNote(view);
}
function beam3DViewNote(view) {
  const what=beamField==='gravity'?'the pull c²|∇D| that the clock-rate field implies':'the clock lag D';
  return view==='well'?'The surface depth shows '+what+' across the plane through the core. '
    :view==='slices'?'Contours of equal '+(beamField==='gravity'?'pull':'clock lag')+' on the chosen planes. '
    :'The lattice bends toward stronger '+(beamField==='gravity'?'pull':'slowing')+'; colour and line weight show '+what+'. ';
}
function beamFieldLegend(ctx,w,h,max,unitText) {
  const scaleX=w-170,scaleY=h-31;
  ctx.font='11px system-ui';ctx.fillStyle='#b5c7d9';
  const title={crests:'Wave field ψ at this instant',temporal:'Clock rate',gravity:'Pull from the clock-rate field'}[beamField];
  ctx.fillText(title,scaleX,scaleY-3);
  for(let i=0;i<150;i++){
    const t=i/149;let rgb;
    if(beamField==='crests'){const x=2*t-1;rgb=x<0?[Math.round(235+(40-235)*-x),Math.round(240+(120-240)*-x),255]:[255,Math.round(240+(150-240)*x),Math.round(225+(80-225)*x)];}
    else rgb=[Math.round(30+225*Math.pow(t,.6)),Math.round(40+140*t*t),Math.round(80+150*Math.pow(t,.8))];
    ctx.fillStyle='rgb('+rgb.join(',')+')';ctx.fillRect(scaleX+i,scaleY,1,7);
  }
  ctx.fillStyle='#b5c7d9';
  const [lo,hi]=beamField==='crests'?['−'+max.toPrecision(2),'+'+max.toPrecision(2)]:beamField==='temporal'?['1 s/s',(1-max).toPrecision(3)+' s/s']:['0',sci(max)+' '+unitText];
  ctx.fillText(lo,scaleX,scaleY+20);ctx.textAlign='right';ctx.fillText(hi,scaleX+150,scaleY+20);ctx.textAlign='left';
}
function stasisMap(state) {
  if(state.map)return state.map;
  const {run,crystal}=state, ref=run.u0, big=run.sites.length>900, pending=[];
  const plane=(u0,u1,v0,v1,step,point)=>{
    const nu=Math.round((u1-u0)/step), nv=Math.round((v1-v0)/step), cells=[];
    for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){const cell={p:point(u0+i*step,v0+j*step),db:null};cells.push(cell);pending.push(cell);}
    return {nu,nv,cells,at:(i,j)=>cells[i*(nv+1)+j]};
  };
  const fill=cell=>{
    const u=run.energy(cell.p);if(u===null)return;
    const v=run.field(cell.p);cell.re=v[0];cell.im=v[1];cell.db=10*Math.log10(Math.max(1e-9,u/ref));
  };
  // Inner planes resolve the crystal; the outer plane covers the whole chamber out to the beam arrays
  // (and, for a designed structure, out past its farthest cubes).
  const reach=crystal.radius+4, whole=big?Math.ceil(run.extent+5):31, fine=big?1:.6;
  state.map={reach,whole,axial:plane(24-reach,24+reach,-reach,reach,fine,(x,y)=>[x,y,0]),cross:plane(-reach,reach,-reach,reach,fine,(y,z)=>[24,y,z]),
    outer:plane(24-whole,24+whole,-whole,whole,big?2:1.25,(x,y)=>[x,y,0])};
  // Fill the planes in slices of about 12 ms so the page stays responsive while the map builds.
  state.map.ready=false;state.map.progress=0;
  let next=0, shown=0;
  const step=()=>{
    if(beamRunState!==state)return;
    const until=performance.now()+12;
    while(next<pending.length&&performance.now()<until)fill(pending[next++]);
    state.map.progress=next/pending.length;
    if(next<pending.length){if(state.map.progress-shown>.25){shown=state.map.progress;renderMap();}setTimeout(step,0);}
    else{state.map.ready=true;renderMap();}
  };
  setTimeout(step,0);
  return state.map;
}
function renderStasisMap(ctx,w,h) {
  const state=beamRunState, {crystal,run}=state;
  const project=spaceCamera.projector(w,h,Math.min(w,h)/(2*Math.max(33,crystal.radius+22,(run.extent??0)+8)),CRYSTAL_CENTER);
  const phasing={bright:'in phase',steady:'steady phasing',dark:'dark-core phasing'}[crystal.stasis.phasing];
  const design=run.design?stasisWave.designs[run.design]:null, lasers=crystal.lasers==='mirror'?'mirror-symmetric lasers':'standard lasers';
  if(run.full)element('scope-note').textContent='Level 15 · temporal-charge Time Chamber · '+design.label+' · mirror-symmetric lasers at the 8 cube corners, in phase · '+rounded(crystal.frequency/1e6)+' MHz';
  else element('scope-note').textContent='Level 14 · time stasis chamber · '+STASIS_LABELS[crystal.stasis.set]+', '+phasing+', '+lasers+' · '
    +(design?design.label+' (crystal A plus searched cubes)':temporalCrystal.patterns[crystal.pattern].label+' crystal'+(run.armCount?' with crystal arms':'')+(run.outerCenters?.length?' + '+run.outerCenters.length+' outer crystals':''))
    +', '+run.sites.length+' scatterers · '+rounded(crystal.frequency/1e6)+' MHz';
  if(run.tooMany||run.invalid){
    const reason=run.invalid??run.reason??'More than 900 scatterers. Increase the spacing or reduce the radius.';
    element('map-note').textContent=reason;
    element('beam-3d-probes').replaceChildren();
    element('beam-3d-probes').dataset.keys='';
    canvasContext('beam-clocks');
    projector={project,hits:[],plane:'xy'};
    return;
  }
  const map=stasisMap(state), list=displayList(), crest=lab.TAU*phase*48;
  const top=Math.max(6,...map.axial.cells.filter(c=>c.db!==null&&Math.hypot(c.p[0]-24,c.p[1])<crystal.radius).map(c=>c.db));
  const stops=[[12,26,64],[40,110,220],[120,230,255],[255,226,150],[255,140,120]];
  const color=n=>{const x=Math.max(0,Math.min(1,n))*4,i=Math.min(3,Math.floor(x)),f=x-i;return stops[i].map((v,k)=>Math.round(v+(stops[i+1][k]-v)*f));};
  const lo=-20, norm=db=>(db-lo)/(top-lo);
  const paintGrid=(grid,alpha,skip)=>{
    const {nu,nv,at}=grid;
    for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){
      const c=[at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1)];
      if(c.some(q=>q.db===null))continue;
      if(skip&&c.every(q=>Math.abs(q.p[0]-24)<map.reach&&Math.abs(q.p[1])<map.reach))continue;
      // Colours are rounded to 1/40 of the scale (and the crest shading to steps of 0.04) so runs of cells share one fill.
      const n=Math.round(40*norm((c[0].db+c[1].db+c[2].db+c[3].db)/4))/40;
      if(n<.05)continue;
      const q=c[0], amp=Math.hypot(q.re,q.im)||1, wave=.8+Math.round(5*(q.re*Math.cos(crest)-q.im*Math.sin(crest))/amp)/25;
      const [r,g,b]=color(n).map(v=>Math.round(v*wave));
      list.poly(c.map(q=>project(q.p)),'rgba('+r+','+g+','+b+','+(alpha*(.25+.75*Math.min(1,n))).toFixed(2)+')');
    }
  };
  const layer=beamField!=='energy'&&(beamField==='crests'||state.lagAt);
  let layerMax=0, layer3D=null;
  if(layer&&beamField!=='crests'){
    const reach=run.design?Math.min(44,run.extent+4):run.outerCenters.length?crystal.stasis.outerDistance+5:crystal.radius+5;
    layer3D=paint3DBeamLayer(list,state,{mode:'avg',wave:p=>run.field(awayFromSites(run.sites,p)),
      mean:state.lagAt,avg:(A,mean)=>mean},CRYSTAL_CENTER,reach,project);
  }
  else if(layer){
    const inner=p=>Math.abs(p[0]-24)<map.reach&&Math.abs(p[1])<map.reach;
    layerMax=paintBeamField(list,project,[map.outer,map.axial,map.cross],state.lagAt,inner);
  }else{
    paintGrid(map.outer,.7,true);paintGrid(map.axial,.9);paintGrid(map.cross,.45);
    contour(list,map.axial,0,project,[255,240,200],.85,1.2);
  }
  // Central crystal (pale blue) and each separate outer crystal (violet), with outlines showing where one ends.
  drawSites(list,project,run.sites.slice(0,run.centralCount),crystal.spacing,run.sites.length>900?'dot':crystal.unit);
  drawCrystalShell(list,project,CRYSTAL_CENTER,crystal.radius,[160,200,240]);
  if(run.outerCenters.length){
    drawSites(list,project,run.sites.slice(run.centralCount,run.armStart),crystal.spacing,crystal.unit,[214,184,255]);
    for(const center of run.outerCenters){drawCrystalShell(list,project,center,5,[214,184,255]);list.seg(project(CRYSTAL_CENTER),project(center),[214,184,255],.35,1);}
  }
  if(run.armCount)drawSites(list,project,run.sites.slice(run.armStart),crystal.spacing,crystal.unit,[255,214,140]);
  // Searched cubes: the matched shell around the crystal (violet) and the temporal reflectors around and behind the lasers (gold).
  const REFLECTOR_RGB=[255,200,120], SHELL_RGB=[214,184,255];
  if(run.design){
    const added=run.sites.slice(run.centralCount), far=p=>Math.hypot(p[0]-CRYSTAL_CENTER[0],p[1],p[2])>=22;
    // Dots rather than icosahedra: thousands of cubes stay quick to draw.
    drawSites(list,project,added.filter(p=>!far(p)),crystal.spacing,run.sites.length>900?'dot':'point',SHELL_RGB);
    drawSites(list,project,added.filter(far),crystal.spacing,'dot',REFLECTOR_RGB);
  }
  // Every beam array (coloured by its phase in the cycle) and its line of fire. Mirror-symmetric lasers draw
  // their own emitter layout (three-fold symmetric about each beam line).
  if(run.emitters)for(const e of run.emitters){
    list.dot(project(e.p),.9,'hsl('+Math.round(360*(((Math.atan2(e.wi,e.wr)/lab.TAU)%1+1)%1))+',80%,72%)');
  }
  run.frames.forEach((fr,b)=>{
    const shade='hsl('+Math.round(360*(((run.phases[b]/lab.TAU)%1+1)%1))+',80%,72%)';
    if(!run.emitters)for(const {p} of run.beam.emitters)list.dot(project(fr.toWorld(p)),1.2,shade);
    list.seg(project(fr.toWorld([0,0,0])),project(CRYSTAL_CENTER),[200,215,235],.3,1);
  });
  // Sliding rings the core clock rides, nested inside the hollow core.
  for(let i=0;i<crystal.stasis.rings;i++){
    const r=crystal.cavity*(.3+.7*(i+1)/crystal.stasis.rings), spin=lab.TAU*phase*(i+1)*3, pts=[];
    for(let a=0;a<=48;a++){const t=lab.TAU*a/48;pts.push(project([24+r*Math.cos(t),r*Math.sin(t),0]));}
    for(let a=0;a<48;a++)list.seg(pts[a],pts[a+1],[255,214,140],.75,1.2);
    const m=project([24+r*Math.cos(spin),r*Math.sin(spin),0]);list.custom(m[2]+2e-3,ctx=>disk(ctx,m[0],m[1],2,'#ffd18c'));
  }
  const focus=beamView.focus?focusModel(beamView.focus):null;
  if(focus)drawFocusLattice(list,project,Math.max(33,crystal.radius+22,(run.extent??0)+8)*.97);
  list.flush(ctx);
  const probes=state.probes, hits=probes.filter(p=>p.key!=='rider').map(({key,label,p})=>({label,probe:key,p:project(p),hit:12}));
  run.outerCenters.forEach((center,i)=>{const q=project(center);labelPoint(ctx,'Outer crystal '+(i+1),q,'#d6b8ff',w);});
  if(run.full){const n=1/Math.sqrt(3);labelPoint(ctx,'Inner chambers',project([CRYSTAL_CENTER[0]+8*n,-8*n,8*n]),'#d6b8ff',w);labelPoint(ctx,'Temporal reflectors · outer chambers',project(CRYSTAL_CENTER.map((c,m)=>c+34*n)),'#ffc878',w);}
  if(run.design==='reflector'){const n=1/Math.sqrt(3);labelPoint(ctx,'Temporal reflector',project(CRYSTAL_CENTER.map((c,m)=>c+34*n)),'#ffc878',w);}
  if(focus){const r=Math.max(33,crystal.radius+22,(run.extent??0)+8)*.97;labelPoint(ctx,'Steering lattice · really at '+distanceText(focus.radius),project([CRYSTAL_CENTER[0]-r*.8,-r*.45,0]),'#d6b8ff',w);}
  if(run.design&&!run.full){const n=1/Math.sqrt(3);labelPoint(ctx,run.design==='shell'?'Temporal Mantle':'Close-in layer',project([CRYSTAL_CENTER[0]+16*n,-16*n,16*n]),'#d6b8ff',w);}
  for(const hit of hits){const selected=hit.probe===beamView.probe,c=selected?colors.total:'#becfe0';disk(ctx,hit.p[0],hit.p[1],selected?5:3.5,c,'#07111e');labelPoint(ctx,hit.label,hit.p,c,w);}
  if(layer3D)beam3DLegend(ctx,w,h,layer3D);
  else if(layer)beamFieldLegend(ctx,w,h,layerMax,'m/s²');
  else{
    const scaleX=w-150,scaleY=h-31;
    ctx.font='11px system-ui';ctx.fillStyle='#b5c7d9';ctx.fillText('Wave energy vs one bare beam',scaleX-12,scaleY-3);
    for(let i=0;i<130;i++){ctx.fillStyle='rgb('+color(i/129).join(',')+')';ctx.fillRect(scaleX+i,scaleY,1,7);}
    ctx.fillStyle='#b5c7d9';ctx.fillText(lo+' dB',scaleX,scaleY+20);ctx.textAlign='right';ctx.fillText('+'+Math.round(top)+' dB',scaleX+130,scaleY+20);ctx.textAlign='left';
  }
  projector={project,hits,plane:'xy'};
  updateNavigation(hits);
  let text=layer?(beamField==='crests'?'Orange and blue show the sign of the scalar wave. ':beam3DNote(element('view').value,'avg'))
    :beamField==='energy'?'Color shows wave energy relative to one bare beam. ':'Integrating the scalar stress before drawing this layer. ';
  if(!map.ready)text+='Mapping the wave energy… '+Math.round(100*map.progress)+'%. ';
  text+='Laser power drawn '+sci(crystal.stasis.powerBudget)+' W. ';
  if(state.metrics?.invalid)text+=state.metrics.invalid;
  else if(!state.lags)text+='Computing the held-clock lag and principal tide. ';
  else{
    const rate=1-state.coreLinear;
    text+=state.outsideWeakField?'Core lag exceeds the weak-field screen (D ≤ 0.05). A strong-field evolution is needed here. '
      :'Held core runs '+rate.toPrecision(6)+' seconds per Earth second ('+lag(3600*state.coreLinear)+' lost). ';
    if(!state.outsideWeakField&&crystal.stasis.rings)text+='The '+crystal.stasis.rings+'-ring rider runs '+(rate/state.gamma).toPrecision(4)+' seconds per Earth second: '+(3600*rate/state.gamma).toPrecision(3)+' s pass for it in an Earth hour. ';
    text+='Peak principal tide at center '+sci(state.tide,4)+' s⁻² '
      +(state.tide>crystal.stasis.tideLimit?'(above the selected limit). ':'(within the selected limit). ');
  }
  text+='Clock rates use cycle-averaged scalar stress. The wave crests show the carrier field. The supports and their gravity would require a separate model.';
  // Under hyper-focus every clock also sits in the focused well, at its own distance from the core.
  const chamberRate=state.lags&&!state.outsideWeakField?1-state.coreLinear:null;
  if(focus)text=focusNoteText(focus,chamberRate)+' Chamber alone: '+text;
  if(run.full){
    const st=design.study, own=st&&crystal.stasis.gravity==='search';
    let g=run.sites.length.toLocaleString()+' temporal-charge chambers, each tuned and held in place. ';
    if(design.component==='crystal')g+='Only the inner Temporal Crystal of the sculpted chamber (designed with gravity off), at the full chamber’s power: without the reflectors most of the waves leak away. These 36 chambers weigh about 400 Earths. ';
    else if(design.component==='reflectors')g+='The sculpted chamber’s Temporal Reflectors with the inner crystal removed, at the full chamber’s power. They weigh about 300 Earths in all. ';
    else if(!st)g+='Designed and solved with gravity off. Its own 700 Earths of chambers would slow the core to about 0.73 s/s by weight alone and knock the waves out of tune. ';
    else if(own)g+='Clock readings use the search’s result with this design’s own gravity at only '+sci(st.gamma,3)+' of full strength (at full strength the core sits at U ≈ 0.37, past the weak-field model, and no working design exists yet): ×'+rounded(st.ratio)+' of the sculpted chamber’s flat-space wave effect, so '+sci(st.power,3)+' W gives the 0.952 core. The field’s shape is the flat-space solve, scaled. '
      +(st.maxShift?'Sets sit up to '+rounded(st.maxShift*1000)+' mm from their grid points. ':'');
    else g+='Gravity off: the lab solves this gravity-tuned layout in flat space, where it is out of tune (×'+rounded((state.metrics?.lagPerW??NaN)/CHARGE_FLAT_LAG_PER_W)+' of the sculpted chamber). ';
    text=g+text;
  }
  element('map-note').textContent=text;
  const inWell=(probe,lag)=>{
    if(!focus||lag===undefined||lag===null)return lag;
    const d=Math.hypot(probe.p[0]-CRYSTAL_CENTER[0],probe.p[1]-CRYSTAL_CENTER[1],probe.p[2]-CRYSTAL_CENTER[2]);
    return 1-focus.rateAt(Math.max(d,1e-6))*(1-lag);
  };
  state.focusLags=focus&&state.lags?probes.map((probe,i)=>inWell(probe,state.lags[i])):null;
  renderBeamProbes(probes.map((probe,i)=>({...probe,label:focus&&probe.key==='core'?'Being · stasis core in the focus':probe.label,rate:inWell(probe,state.lags?state.lags[i]:undefined),arrival:null})));
}
function renderStasisSpectrum() {
  const {ctx,w,h}=canvasContext('waves');
  if(!w||!h||!beamRunState?.crystal)return;
  const {spectrum,crystal}=beamRunState;
  const pad={l:58,r:18,t:22,b:36}, f0=crystal.frequency*.99, f1=crystal.frequency*1.01;
  const vals=spectrum.map(s=>s.core).filter(v=>v>0), max=Math.max(2,...vals), yMax=Math.log10(max)+.15, yMin=Math.floor(Math.log10(Math.max(.1,Math.min(max/100,...vals)))-.1);
  const X=f=>pad.l+(w-pad.l-pad.r)*(f-f0)/(f1-f0), Y=v=>pad.t+(h-pad.t-pad.b)*(1-(Math.log10(Math.max(.1,v))-yMin)/(yMax-yMin));
  ctx.strokeStyle='#33465c';ctx.font='11px system-ui';ctx.fillStyle='#b5c7d9';
  for(let e=Math.ceil(yMin);e<=yMax;e++){ctx.beginPath();ctx.moveTo(pad.l,Y(10**e));ctx.lineTo(w-pad.r,Y(10**e));ctx.stroke();ctx.fillText((e<0?(10**e).toFixed(-e):10**e)+'×',4,Y(10**e)+4);}
  ctx.strokeStyle='#8fa2bb';ctx.beginPath();ctx.moveTo(X(crystal.frequency),pad.t);ctx.lineTo(X(crystal.frequency),h-pad.b);ctx.stroke();
  ctx.strokeStyle='#ffd18c';ctx.lineWidth=2.2;ctx.beginPath();
  spectrum.forEach((s,i)=>{const x=X(s.f),y=Y(s.core);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();ctx.lineWidth=1;
  ctx.fillStyle='#b5c7d9';for(const f of [f0,crystal.frequency,f1]){ctx.textAlign='center';ctx.fillText(rounded(f/1e6)+' MHz',X(f),h-12);}
  ctx.textAlign='left';ctx.fillStyle='#ffd18c';ctx.fillText('Core wave energy relative to one bare beam',pad.l+8,pad.t-6);
  element('wave-note').textContent=spectrum.length<25?'Solving '+spectrum.length+' of 25 frequencies…':'Wave energy at the center of the crystal for each carrier frequency.';
  element('radiation-note').textContent='The optimizer ranks the integrated scalar stress and center tide. The spectrum shows the local resonance.';
}

function renderStasisShells(ctx,w,h){
  const model=beamRunState.shellModel, frame=model.frame(phase), origin=[0,0,0];
  const physical=element('stasis-shell-scale').value==='physical';
  const swing=element('stasis-shell-field').value==='swing';
  const outerScale=model.radius*(model.breathing?1.3:1);
  const drawRadius=r=>physical?r/outerScale:.13+.75*Math.log(r/model.radii[0])/Math.log(outerScale/model.radii[0]);
  const project=spaceCamera.projector(w,h,Math.min(w,h)/2.26,origin), list=displayList();
  const count=model.radii.length;
  const deviation=frame.rate-model.mean;
  const swingColor=deviation>=0?[101,190,255]:[255,165,104];
  for(const [i,r] of model.radii.entries()){
    const outer=i===count-1, at=outer?frame.radius:r;
    const rate=frame.rateAt(at*(1-1e-10));
    const rgb=outer?[255,209,140]:swing?[138,156,182]:mix([[143,240,200],[112,206,219],[126,184,243]],1-Math.log(rate)/Math.log(frame.rate));
    drawCrystalShell(list,project,origin,drawRadius(at),rgb,outer ? .85 : swing ? .11 : i===0 ? .7 : count>30 ? .14 : .34);
  }
  if(swing&&model.breathing){
    const amplitude=Math.max(model.mean-model.range[0],model.range[1]-model.mean);
    const strength=Math.abs(deviation)/amplitude;
    const inner=model.radii[0];
    // Fixed radii inside the full excursion all have the same fractional
    // swing. Leave the band swept by the moving wall to the geometry view.
    for(let i=0;i<=8;i++){
      const r=inner*(model.swingRadius/inner)**(i/8);
      drawCrystalShell(list,project,origin,drawRadius(r),swingColor,.64*strength);
    }
  }
  list.flush(ctx);
  const p=project(origin);
  disk(ctx,p[0],p[1],5,swing&&model.breathing?'rgb('+swingColor.join(',')+')':colors.total,'#081320');
  labelPoint(ctx,'Held center clock',p,colors.total,w);
  const rim=project([drawRadius(frame.radius),0,0]);
  if(rim[0]>10&&rim[0]<w-10&&rim[1]>10&&rim[1]<h-10)labelPoint(ctx,'Outer shell',rim,colors.gravity,w);
  projector={project,hits:[],plane:'xy'};
  element('scope-note').textContent='Level 14 · '+model.name+' · exact spherical junctions';
  let stability='The assumed shell material passed the local radial stability screen.';
  if(model.breathing)stability='The exterior shell follows a prescribed radial motion.';
  else if(model.curvature<0)stability='Radially unstable equilibrium. A displacement grows under the radiation-only equation of state.';
  else if(model.radiationFraction)stability='Trapped radiation accounts for 70% of each shell’s surface energy. The assumed support has peak tension '+rounded(model.supportTension)+' times its own surface energy and passes the local radial check.';
  const swingNote=model.breathing
    ?'Clock-rate swing at the center '+(deviation>=0?'+':'−')+Math.abs(deviation).toPrecision(4)+' s/s from the cycle mean. Blue is faster and orange is slower. The exterior beyond the moving shell has a steady rate. '
    :'Clock-rate swing 0 s/s. This equilibrium has a steady field. ';
  const current=beamRunState.probes[0];
  element('map-note').textContent='The held center clock ticks for '+duration(3600*model.mean)+' per distant hour. '
    +(model.breathing?'Rate swings from '+model.range[0].toPrecision(4)+' to '+model.range[1].toPrecision(4)+' s/s. ':'')
    +'Outer radius '+distanceText(frame.radius)+' · mass '+rounded(model.mass/exact.SUN)+' solar masses. '
    +'Peak compactness '+rounded(model.compactness)+' · peak |pressure| / surface energy '+rounded(model.peakStress)+'. '
    +stability+' '+(swing?swingNote:'')
    +(physical?'Shells use physical spacing.':'Shell spacing is logarithmic so the inner layers stay visible.');
  renderBeamProbes([{...current,rate:1-frame.rate,arrival:null}]);
}

// Hyper-focused temporal waves: the steering lattice on the outside fires waves inward from every
// direction; nested spheres show the clock rate on a logarithmic radius from the being's zone out.
function sciText(n,digits=2){
  const [m,e]=n.toExponential(digits).split('e'), sup=String(+e).replace(/[0-9-]/g,d=>'⁰¹²³⁴⁵⁶⁷⁸⁹'['0123456789'.indexOf(d)]??'⁻');
  return Math.abs(+e)<4?rounded(n):m+' × 10'+sup;
}
let focusCache={key:'',model:null};
function focusModel(settings){
  const key=JSON.stringify(settings);
  if(focusCache.key!==key)focusCache={key,model:stasisFocus.create(settings,lab.C,lab.G)};
  return focusCache.model;
}
// Steering lattice around the chamber: small crystals in every direction, each sending wave fronts in
// toward the chamber. Drawn just outside the structure; its true radius is in the note.
function drawFocusLattice(list,project,reach){
  const count=72, golden=Math.PI*(3-Math.sqrt(5)), C=CRYSTAL_CENTER, at=(d,r)=>project([C[0]+d[0]*r,C[1]+d[1]*r,C[2]+d[2]*r]);
  for(let i=0;i<count;i++){
    const z=1-2*(i+.5)/count, s=Math.sqrt(1-z*z), a=i*golden, d=[s*Math.cos(a),s*Math.sin(a),z];
    for(const o of [[-1,-1,-1],[-1,-1,1],[-1,1,-1],[-1,1,1],[1,-1,-1],[1,-1,1],[1,1,-1],[1,1,1]])
      list.dot(project([C[0]+d[0]*reach+o[0]*.8,C[1]+d[1]*reach+o[1]*.8,C[2]+d[2]*reach+o[2]*.8]),1.1,'rgba(214,184,255,.8)');
    const f=1-((phase*160+i*.618)%1)*.8;
    list.seg(at(d,reach*f),at(d,reach*Math.max(.12,f-.06)),[214,184,255],.6*f,1.4);
  }
}
function focusNoteText(model,chamberRate){
  const being=chamberRate===null?null:model.mean*chamberRate;
  const steering=model.stable
    ?'Self-stable below a focus of '+rounded(model.stableFocus)+': the lattice only needs to keep reflecting. '
    :'Past a focus of '+rounded(model.stableFocus)+' the balance is unstable: the lattice must re-steer the waves within about R/c = '+(model.steering<1e-3?rounded(model.steering*1e6)+' µs':duration(model.steering))+'. ';
  return 'Hyper-focus: the steering lattice at '+distanceText(model.radius)+' (drawn closer) focuses temporal waves into this chamber from every direction, '+sciText(model.focusRatio)+'× denser at the core than at the lattice. '
    +'The focused well alone runs '+model.mean.toPrecision(4)+' s/s at the core'
    +(being===null?'. ':', times this chamber’s own '+chamberRate.toPrecision(6)+': the being, held still, ages '+duration(3600*being)+' per Earth hour ('+being.toPrecision(4)+' s/s). ')
    +'Compactness '+model.compactness.toFixed(3)+' (no horizon; settles at 3/7) · focused wave energy '+sciText(model.energy)+' J ('+rounded(model.mass/exact.SUN)+' solar masses) · uniform to 1% across '+distanceText(model.zone)+'. '
    +steering+'Carrier at least '+rounded(model.carrier/1e9)+' GHz · lattice power ≈ '+sciText(model.power,1)+' W at '+rounded(model.storage*1e3)+' ms storage. ';
}

// Level 15's calm-room Time Stasis Chamber (calm-chamber.js, exact general relativity). A cutaway: only the far half
// of each part is drawn, so the room in the middle stays visible. The coloured disc behind is the temporal field,
// the clock rate of a held clock at each radius. Radii are logarithmic by default (5 m room, 1 km chamber).
const calmDirs=(()=>{const cache={};return n=>cache[n]??=Array.from({length:n},(_,i)=>{const z=1-2*(i+.5)/n,s=Math.sqrt(1-z*z),a=i*Math.PI*(3-Math.sqrt(5));return [s*Math.cos(a),s*Math.sin(a),z];});})();
const calmRateColor=a=>mix([[52,70,96],[126,184,243],[143,240,200]],Math.log(Math.max(a,1e-3))/Math.log(.0086));
function renderCalmChamber(ctx,w,h){
  const model=beamRunState.calmModel, inv=model.inv, part=model.part, all=part==='calm-all', has=k=>all||part==='calm-'+k;
  const time=phase*model.period, fill=model.fillAt(time), Ro=inv.outer_radius;
  const physical=element('calm-scale').value==='physical';
  const dr=r=>r<=0?0:physical?.92*r/Ro:.06+.86*Math.log(1+r)/Math.log(1+Ro);
  const origin=[0,0,0], project=spaceCamera.projector(w,h,Math.min(w,h)/2.26,origin), list=displayList(), c0=project(origin);
  const reach=dr(3000), axis=[[reach,0,0],[0,reach,0],[0,0,reach]].map(v=>{const q=project(v);return Math.hypot(q[0]-c0[0],q[1]-c0[1]);});
  const field=Math.max(...axis);
  // Temporal field: clock rate of a held clock at each radius, out to 3 km.
  list.custom(-1e9,c=>{
    const g=c.createRadialGradient(c0[0],c0[1],0,c0[0],c0[1],field);
    for(let i=0;i<=48;i++){const u=i/48;let lo=0,hi=3000;for(let k=0;k<40;k++){const m=(lo+hi)/2;if(dr(m)<u*reach)lo=m;else hi=m;}
      const rgb=calmRateColor(model.rateAt(lo,fill));g.addColorStop(u,'rgba('+rgb.join(',')+','+(i===48?0:.5)+')');}
    c.fillStyle=g;c.beginPath();c.arc(c0[0],c0[1],field,0,2*Math.PI);c.fill();
  });
  const far=q=>q[2]<=c0[2];
  const layer=(r,n,rgb,alpha,size)=>{for(const d of calmDirs(n)){const q=project(d.map(x=>x*dr(r)));if(far(q))list.dot(q,size,'rgba('+rgb.join(',')+','+alpha+')');}};
  if(has('crystal'))for(let i=0;i<10;i++){const r=inv.waves_start*(Ro/inv.waves_start)**((i+.5)/10);layer(r,260,[236,226,204],.55,1.3);}
  if(has('wall'))for(const r of [5.25,5.8,6.35,6.9])layer(r,320,[120,220,255],.75,1.2);
  if(has('wall'))layer(inv.waves_start,420,[150,235,255],.95,1.5);
  if(has('outer'))layer(Ro,700,[255,209,140],.9,1.4);
  if(has('waves')){
    // Temporal waves held in the crystal, drawn as short streaks running inward; their wavelength shrinks as they
    // fall in (50 MHz at the outer wall, 3.3 GHz at the room wall). Brightness follows the stored energy.
    const amount=all?fill:1;
    for(const [i,d] of calmDirs(120).entries()){
      const age=(phase*model.period/(all?inv.fill_seconds:2)*1.5+i*.618)%1, r=inv.waves_start*(Ro/inv.waves_start)**(1-age);
      const len=.05*dr(r)*(1-age*.6), q=project(d.map(x=>x*dr(r))), e=project(d.map(x=>x*Math.max(0,dr(r)-len)));
      if(far(q))list.seg(q,e,[214,184,255],.85*amount*(.35+.65*age),1.6);
    }
  }
  if(has('lasers')){
    for(const o of [[-1,-1,-1],[-1,-1,1],[-1,1,-1],[-1,1,1],[1,-1,-1],[1,-1,1],[1,1,-1],[1,1,1]]){
      const d=o.map(x=>x/Math.sqrt(3)), base=project(d.map(x=>x*dr(Ro))), firing=all?fill<1:true;
      list.custom(base[2],c=>disk(c,base[0],base[1],4.5,'#d6b8ff','#140c22'));
      if(firing){const tip=project(d.map(x=>x*dr(inv.waves_start)));list.seg(base,tip,[214,184,255],all?.7:.5,2.2);}
    }
  }
  if(has('core')){
    drawCrystalShell(list,project,origin,dr(5),[205,232,255],all?.35:.6);
  }
  list.flush(ctx);
  // The passenger, standing still in the Stasis Core.
  if(has('core')||all){
    ctx.save();ctx.strokeStyle='#f4f8ff';ctx.lineWidth=2;const x=c0[0],y=c0[1],u=11;
    ctx.beginPath();ctx.arc(x,y-1.6*u,.35*u,0,2*Math.PI);ctx.moveTo(x,y-1.25*u);ctx.lineTo(x,y+.3*u);
    ctx.moveTo(x-.6*u,y-.7*u);ctx.lineTo(x+.6*u,y-.7*u);ctx.moveTo(x,y+.3*u);ctx.lineTo(x-.45*u,y+1.2*u);ctx.moveTo(x,y+.3*u);ctx.lineTo(x+.45*u,y+1.2*u);ctx.stroke();ctx.restore();
  }
  const dir=[.62,-.78,0], hits=[];
  for(const probe of model.probes){
    const q=project(dir.map(x=>x*dr(probe.r))), selected=probe.key===beamView.probe;
    hits.push({probe:probe.key,p:q,hit:9});
    if(probe.key==='room')continue;
    disk(ctx,q[0],q[1],selected?5:3.5,selected?colors.total:'#becfe0','#07111e');
    if(selected)labelPoint(ctx,probe.label,q,colors.total,w);
  }
  labelPoint(ctx,'Passenger',[c0[0],c0[1]+18,c0[2]],colors.total,w);
  hits.push({probe:'room',p:c0,hit:12});
  projector={project,hits,plane:'xy'};
  element('scope-note').textContent='Level 15 · part '+model.n+' · '+model.name+' · exact general relativity';
  const room=model.rateAt(0,fill);
  element('map-note').textContent=model.info+' '
    +(all?'Fill '+Math.round(100*fill)+'% · ':'')+'Passenger clock now '+room.toPrecision(4)+' s/s ('+duration(3600*room)+' per outside hour). '
    +'The disc behind is the temporal field: the clock rate of a held clock at each radius (blue-green is slowest). '
    +(physical?'Radii to scale: the room and its wall are too small to see at this scale.':'Radii are logarithmic so the 5 m room and the 1 km chamber both show; only the far half of each part is drawn.');
  renderBeamProbes(model.probes.map(p=>({...p,rate:1-model.rateAt(p.r,fill),arrival:null})));
}
function renderCalmTrace(){
  const {ctx,w,h}=canvasContext('waves');
  if(!w||!h)return;
  const model=beamRunState.calmModel, T=model.period, sel=model.probes.find(p=>p.key===beamView.probe)??model.probes[0];
  const lo=Math.log10(.005), hi=0, x=p=>57+(w-74)*p, y=q=>20+(h-56)*(hi-Math.log10(Math.max(q,.005)))/(hi-lo);
  for(const v of [1,.1,.01]){line(ctx,[[x(0),y(v)],[x(1),y(v)]],'#33465c',1);ctx.font='11px system-ui';ctx.fillStyle='#8fa3b8';ctx.fillText(v+' s/s',4,y(v)+4);}
  const track=r=>Array.from({length:161},(_,i)=>[x(i/160),y(model.rateAt(r,model.fillAt(T*i/160)))]);
  if(sel.key!=='room')line(ctx,track(sel.r),'#becfe0',1.5);
  line(ctx,track(0),colors.total,2.2);
  line(ctx,[[x(phase),20],[x(phase),h-36]],'#a9bdd5',1);
  ctx.font='12px system-ui';ctx.fillStyle='#b5c7d9';ctx.fillText('0 s',x(0),h-14);
  ctx.textAlign='right';ctx.fillText(duration(T),x(1),h-14);ctx.textAlign='left';
  const fill=model.fillAt(phase*T);
  element('wave-note').textContent='Passenger clock '+model.rateAt(0,fill).toPrecision(4)+' s/s'+(sel.key==='room'?'':' · '+sel.label+' '+model.rateAt(sel.r,fill).toPrecision(4)+' s/s')+(model.part==='calm-all'?' · fill '+Math.round(100*fill)+'%':'')+'. Log scale.';
  element('radiation-note').textContent=model.part==='calm-all'
    ?'The ideal laser energy budget is '+model.inv.fill_seconds.toPrecision(3)+' s at 4 × 10⁴⁵ W. These frames interpolate static profiles. The transient and the room’s response during loading still need a coupled solve.'
    :'This part does not change in time, so its clocks hold steady.';
}

function renderShellTrace(){
  const {ctx,w,h}=canvasContext('waves');
  if(!w||!h)return;
  const model=beamRunState.shellModel, [min,max]=model.range;
  const lo=Math.min(min,.01)*.9, hi=Math.max(max,.01)*1.1;
  const x=p=>57+(w-74)*p, y=q=>20+(h-56)*(hi-q)/(hi-lo);
  line(ctx,[[x(0),y(.01)],[x(1),y(.01)]],'#677b92',1);
  line(ctx,Array.from({length:181},(_,i)=>[x(i/180),y(model.frame(i/180).rate)]),colors.total,2);
  line(ctx,[[x(phase),20],[x(phase),h-36]],'#a9bdd5',1);
  ctx.font='12px system-ui';ctx.fillStyle='#b5c7d9';
  ctx.fillText('0.01 target',4,y(.01)-5);ctx.fillText('0 s',x(0),h-14);
  ctx.textAlign='right';ctx.fillText(duration(model.period),x(1),h-14);ctx.textAlign='left';
  const now=model.frame(phase);
  element('wave-note').textContent='Center clock rate '+now.rate.toPrecision(5)+' s/s · cycle mean '+model.mean.toPrecision(5)+' s/s.';
  element('radiation-note').textContent=model.breathing
    ?'The trace integrates the exact clock matching across the moving exterior using elapsed time at infinity.'
    :'The held clock stays at the same rate throughout the one-hour comparison.';
}

function beamTime(seconds) {
  return beamView?.pulse||beamView?.crystal?rounded(seconds*1e9)+' ns':duration(seconds);
}
function renderBeamProbes(probes) {
  const container=element('beam-3d-probes');
  const keys=probes.map(p=>p.key).join('/');
  if(container.dataset.keys!==keys){
    container.replaceChildren();
    container.dataset.keys=keys;
    for(const {key,label} of probes){
    const card=document.createElement('section');
    card.className='clock';card.id='beam-3d-'+key;
    const title=document.createElement('h3'), value=document.createElement('strong'), mean=document.createElement('p');
    title.textContent=label;
    mean.className='muted';card.append(title,value,mean);container.append(card);
    }
  }
  const {period,integratedLag}=beamRunState, time=phase*period;
  const offsets=probes.map((_,i)=>integratedLag(i,time));
  for(const [i,{key,p,rate,arrival}] of probes.entries()){
    const card=element('beam-3d-'+key);
    card.querySelector('h3').textContent=probes[i].label;
    const now=rate===undefined?'Integrating…':rate===null?(beamView.crystal?.stasis?'Outside weak-field estimate':'Inside a source'):fractionText(rate);
    const offset=offsets[i], accumulated=offset===null?'Accumulating samples…':offset===0?'No accumulated offset'
      :duration(Math.abs(offset))+(offset<0?' ahead':' behind');
    card.querySelector('strong').textContent=now;
    card.querySelector('p').textContent=accumulated+(arrival===null||beamView.stationary?'':arrival===undefined?' vs drive off':' · first arrival '+beamTime(arrival));
  }
  const selected=probes.findIndex(probe=>probe.key===beamView.probe), offset=offsets[selected];
  const {ctx,w,h}=canvasContext('beam-clocks'), r=Math.min(48,w*.175);
  if(w&&r>0){
    const displayTime=50*time/period;
    const elapsedLabel=t=>beamView.pulse||beamView.crystal?(t*1e9).toFixed(3)+' ns':beamTime(t);
    drawFace(ctx,w*.25,r+7,r,displayTime,'Reference',[elapsedLabel(time)],false);
    drawFace(ctx,w*.75,r+7,r,offset===null?null:50*(time-offset)/period,
      probes[selected].label,[offset===null?'—':elapsedLabel(time-offset)],true);
  }
  element('beam-clock-note').textContent=beamView.calm
    ?'Both dials show real elapsed time from the exact relativity solve. The right one is the selected clock, held still in the chamber.'
    :beamView.shell
    ?'The two dials share a scaled display. Their readings give actual elapsed time in the shell model.'
    :beamView.crystal
    ?'Each clock sits in the steady beam and runs at its mean rate under the selected coupling; hands stretch 200 carrier cycles to a sweep.'
    :beamView.pulse
    ?'Hands stretch the shot to a visible sweep. Each clock integrates its own rate under the selected coupling.'
    :beamView.stationary?'The clock comparison uses the held geometry’s steady weak-field lag.':'Hands stretch the 50-second run to a visible sweep. The comparison integrates the lag relative to drive off.';
}

// Level 15's new base Time Chamber: the Core Magnet's volume spring (coils to every sphere), the spheres glowing
// at full breathing speed, and the round temporal wave each in-sync breath sends out (drawn to the scene's scale;
// the real wavelength at 50 MHz is 6 m).
function paintChargeChamber(list,f){
  const all=f.bodies.bodies, project=f.project, cores=all.filter(b=>b.type==='core');
  if(!cores.length)return;
  const speed=Math.abs(Math.sin(lab.TAU*f.gravityPhase));
  // Coils from each chamber's Core Magnet to its own six spheres (one chamber, or twelve in the Hyper Time Cube).
  for(const core of cores){
  const bodies=all.filter(b=>b.chamber===core.chamber);
  for(const b of bodies.filter(q=>q.type==='body')){
    const n=b.p.map((x,m)=>x-core.p[m]), L=Math.hypot(...n), u=n.map(x=>x/L);
    const side=Math.abs(u[2])<.9?[0,0,1]:[1,0,0];
    let w=[u[1]*side[2]-u[2]*side[1],u[2]*side[0]-u[0]*side[2],u[0]*side[1]-u[1]*side[0]];const wn=Math.hypot(...w);w=w.map(x=>x/wn);
    const a=.06*L, len=L-b.r-a, turns=11, amp=.045*L;
    let prev=project(core.p.map((x,m)=>x+u[m]*a));
    for(let i=1;i<=2*turns;i++){
      const g=i/(2*turns), off=i===2*turns?0:(i%2?amp:-amp), pq=project(core.p.map((x,m)=>x+u[m]*(a+len*g)+w[m]*off));
      list.seg(prev,pq,[145,220,255],.8,1.3);prev=pq;
    }
    const q=project(b.p), e=project(b.p.map((x,m)=>x+(m===1?b.r:0))), r=Math.hypot(e[0]-q[0],e[1]-q[1]);
    if(speed>.05)list.custom(q[2]+1e-6,c=>{c.globalAlpha=.45*speed;disk(c,q[0],q[1],r*1.08,'#ffd18c',null);c.globalAlpha=1;});
  }
  }
  // Round wave rings leaving the whole assembly, centred on it.
  const core={p:cores.length>1?[0,0,0]:cores[0].p}, bodies=all;
  const R=Math.max(...bodies.filter(q=>q.type==='body').map(b=>Math.hypot(...b.p.map((x,m)=>x-core.p[m])))), reach=1.25*f.side;
  for(let k=0;k<2;k++){
    const age=(f.gravityPhase+.25+k*.5)%1, r=R+(reach-R)*age;
    const pts=[];for(let a=0;a<=96;a++){const t=lab.TAU*a/96;pts.push(project([core.p[0]+r*Math.cos(t),core.p[1]+r*Math.sin(t),core.p[2]]));}
    for(let a=0;a<96;a++)list.seg(pts[a],pts[a+1],[120,200,255],.55*(1-age)+.05,1.4);
  }
}
function renderMap() {
  if(!viewState)return;
  const {ctx,w,h}=canvasContext('field');
  if(!w||!h)return;
  const bg=ctx.createRadialGradient(w*.4,h*.42,0,w*.4,h*.42,Math.max(w,h)*.75);
  bg.addColorStop(0,'#16283d');bg.addColorStop(1,'#070e18');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  if(beamView){renderBeamMap(ctx,w,h);return;}
  const f=frameState(w,h), view=element('view').value, list=displayList();
  let norm=null;
  if(view==='lattice')norm=paintLattice(list,f);
  else if(view==='well')norm=paintWell(list,f);
  else if(view==='slices')norm=paintSlices(list,f);
  else norm=paintLines(list,f);
  const hits=addBodies(list,f,w,h);
  if(chargePartLevel()&&f.config.pattern==='sync')paintChargeChamber(list,f);
  list.flush(ctx);
  paintProbes(ctx,f,w,h);
  legend(ctx,w,h,norm,view);
  projector={project:f.project,hits,plane:view==='slices'?element('slice').value==='all'?'xy':element('slice').value:'xy'};
  updateNavigation(hits);
  const {config}=viewState;
  const layerName={both:'Temporal field (gravity + magnetic energy + overlap)',gravity:'Gravity',magnetic:'Magnetic field energy',overlap:'Magnetic interference: where two magnets’ fields cross, energy density B₁·B₂/μ₀ (magenta adds energy, green removes it). It is one ingredient of the temporal field',stacks:'Ring stacks’ own temporal field: the clock lag from the moving rings’ energy alone, on its own scale (about 10⁻¹⁸, a billion billion times smaller than the well). It is what changes when the stacks turn'}[field];
  let note='';
  if(view==='lattice')note=layerName+' · the grid pinches toward slower clocks. ';
  else if(view==='well')note=layerName+' · depth shows clock lag in the orbital plane; bodies sit at their well depth. ';
  else if(view==='slices')note=layerName+' · contours of equal clock lag on the chosen planes. ';
  else note=norm?'Magnetic field lines from '+(config.kind==='chamber'?(f.instant.list.length>16?'each chamber’s combined moment':'every magnet'):'each planet’s combined, precessing moment')+'. White arrows show the moments. ':'No magnetic field at 0 T. ';
  if(view==='lines'&&config.kind!=='chamber')note+='No field lines at this scale. Each cube’s eight chambers are mirror images, and a mirror flips a magnet, so their moments cancel exactly at every instant. The planet carries no large-scale field. Open a chamber to see its magnets’ field. ';
  if(view==='lines'&&config.level===2)note+='The eight mirrored chambers’ moments sum to zero, so the field falls off much faster than one magnet’s. ';
  if(view!=='lines'&&config.kind!=='chamber'&&field!=='gravity')note+='Above Level 3 the magnetic terms are each chamber’s local field energy, carried with the chamber matter. ';
  if(field==='both')note+='Gravity dominates this layer by many orders of magnitude; choose Magnetic energy or Magnetic interference to see those parts. ';
  const controls=f.focus?'Drag to rotate, scroll to zoom. Fit 3D view returns to the whole chamber.':'Drag to rotate, shift-drag to pan, scroll to zoom. Select a body to open it.';
  element('map-note').textContent=(note+controls).trim();
}

function openComponent(hit) {
  if(hit.probe&&beamView?.calm){beamView.probe=hit.probe;paint();return;}
  if(hit.probe){
    const probe=element(beamView.crystal?'crystal-probe':beamView.pulse?'pulse-probe':'beam-probe');probe.value=hit.probe;probe.dispatchEvent(new Event('change'));return;
  }
  if(hit.part){focusedPart=hit.part;spaceCamera.reset();renderMap();return;}
  history.push({level:viewState.level,label:names[viewState.level]});
  element('level').value=hit.level;
  resetContext();
}
function selectFieldPoint(p) {
  if (!projector||!viewState)return;
  const hit=projector.hits.filter(item=>item.hit>0&&Math.hypot(item.p[0]-p[0],item.p[1]-p[1])<=item.hit).sort((a,b)=>b.p[2]-a.p[2])[0];
  if(hit){openComponent(hit);return;}
  if(beamView)return;
  if(focusedPart||element('view').value==='well')return;
  const point=spaceCamera.unproject(projector.project,p,projector.plane);
  if(!point||projector.plane!=='xy')return;
  const radius=Math.hypot(point[0],point[1]);
  if(radius<viewState.config.extent)return;
  bearing=Math.atan2(point[1],point[0]);
  element('near').value=Math.min(100,100*Math.log(Math.max(1,radius/viewState.config.near))/Math.log(25));
  scheduleSetup();
}

// ---- Temporal wave trace: a 3D waterfall of clock-rate changes ------------
function renderBeamTrace() {
  const {ctx,w,h}=canvasContext('waves');
  if(!w||!h)return;
  const study=clockRateSweepData, {model,period,probes,timeline}=beamRunState, time=phase*period;
  const span=model?period:Math.min(5,3/beamView.selected.frequencyHz);
  const start=Math.max(0,Math.min(time-span/2,period-span));
  const tracks=probes.map(()=>[]), count=model?256:120;
  for(let i=0;i<=count;i++){
    const t=start+span*i/count;
    const values=probes.map((_,j)=>timeline.read(j,t)?.rate);
    if(values[0]===undefined&&!model){
      const frame=chamberBeam.frame(lab,study,beamView,t);
      for(const [j,probe] of frame.probes.entries())values[j]=frame.sample(probe.p,!beamView.stationary);
    }
    for(const [j,value] of values.entries())tracks[j].push(value??0);
  }
  const max=Math.max(...tracks.flat().map(Math.abs))||1;
  const project=traceCamera.projector(w,h,Math.min(w/3.5,h/1.9));
  const list=displayList(), laneColors=[[143,240,200],[145,220,255],[255,209,140],[214,184,255],[255,150,150]];
  for(const [i,values] of tracks.entries()){
    const y=(i/(tracks.length-1)-.5)*1.2, color=laneColors[i];
    const at=(p,v)=>project([2.7*(p-.5),y,.58*v/max]);
    const cursor=(time-start)/span;
    list.seg(at(0,0),at(1,0),[143,162,187],.8,1);
    for(let k=0;k<count;k++)list.seg(at(k/count,values[k]),at((k+1)/count,values[k+1]),color,.94,probes[i].key===beamView.probe?2.5:1.5);
    list.seg(at(cursor,-max),at(cursor,max),[151,171,199],.7,1);
  }
  list.flush(ctx);
  ctx.font='12px system-ui';
  for(const [i,{label}] of probes.entries()){
    ctx.fillStyle='rgb('+laneColors[i].join(',')+')';
    ctx.fillText(label,12,20+17*i);
  }
  element('wave-note').textContent='Instantaneous fractional lag · shared scale ± '+sci(max)+' · '+beamTime(start)+' to '+beamTime(start+span)+'.';
  element('radiation-note').textContent=model
    ?'Receiver traces use the same retarded field as the 3D view. The cursor follows the shot and the clocks integrate the trace.'
    :beamView.stationary?'Held clock lag in the stationary geometry.':'The trace shows the drive-on minus drive-off clock rate from the same moving masses used for the 3D field.';
}

function renderWave() {
  if(!viewState)return;
  if(beamView?.calm){renderCalmTrace();return;}
  if(beamView?.shell){renderShellTrace();return;}
  if(beamView?.crystal?.stasis){renderStasisSpectrum();return;}
  if(beamView?.crystal){renderCrystalSpectrum();return;}
  if(beamView){renderBeamTrace();return;}
  const sweeping=element('trace').value==='speed';
  const {ctx,w,h}=canvasContext('waves'), key=element('wave-probe').value;
  if(!w||!h)return;
  const channels=data[key], {config,limit,limitData,period,beta}=viewState, lanes=[];
  element('wave-probe-control').hidden=sweeping;
  element('waves-title').textContent=sweeping?'Added gravitational lag across the speed range':'Temporal wave trace';
  if(sweeping&&limitData){
    const labels=['Surface / center','Nearby clock','Distant clock'];
    for(const [i,probe] of probes.entries()){
      const maximum=limitData[probe].gravity.mean-viewState.base[probe].gravity.mean;
      const delta=Array.from({length:161},(_,j)=>maximum*lab.load(limit*j/160,config.source)/lab.load(limit,config.source));
      lanes.push({name:labels[i],rgb:[[255,209,140],[246,184,236],[145,220,255]][i],delta,label:lag(3600*maximum)+' at '+rounded(limit)+'c',mean:null});
    }
  } else {
    const trace=(channel,name,rgb,mean)=>{
      const delta=channel.delta?Array.from({length:257},(_,i)=>deviation(channel,period*i/256)):null;
      const span=delta?Math.max(...delta)-Math.min(...delta):null;
      return {name,rgb,delta,mean,label:span?'swing '+lag(3600*span):delta?'steady':'average only'};
    };
    lanes.push(trace(channels.gravity,'Gravity',[255,209,140],channels.gravity.mean));
    lanes.push(trace(channels.magnetic,'Magnetic field energy',[145,220,255],channels.magnetic.mean??channels.magneticMean));
    lanes.push(trace(channels.overlap,'Magnetic interference',[240,166,255],channels.overlap.mean??channels.overlapMean));
    if(channels.gravity.delta||channels.magnetic.delta||channels.overlap.delta){
      const delta=Array.from({length:257},(_,i)=>resolvedTotal(channels,period*i/256));
      const span=Math.max(...delta)-Math.min(...delta);
      lanes.push({name:'Temporal field (all combined)',rgb:[143,240,200],delta,mean:clockLoss(channels),label:span?'swing '+lag(3600*span):'steady'});
    }
  }
  const unit=Math.min(w/3.7,h/2.15), project=traceCamera.projector(w,h,unit);
  const width=1.55, spacing=.5, amp=.26, count=lanes.length;
  const list=displayList();
  const cursor=sweeping?beta/limit:phase;
  for(const [i,lane] of lanes.entries()){
    const y=((count-1)/2-i)*spacing;
    const P=(u,v=0)=>project([(2*u-1)*width,y,v]);
    const span=lane.delta?Math.max(...lane.delta.map(Math.abs)):0;
    const curve=lane.delta?lane.delta.map((v,j)=>P(j/(lane.delta.length-1),span?amp*v/span:0)):[P(0),P(1)];
    list.poly([project([-width,y,-amp]),project([width,y,-amp]),project([width,y,amp]),project([-width,y,amp])],'rgba(27,45,67,.12)','rgba(62,86,108,.35)',.6);
    for(let k=1;k<curve.length;k++){
      const a=curve[k-1],b=curve[k], base0=P((k-1)/(curve.length-1)), base1=P(k/(curve.length-1));
      list.poly([a,b,base1,base0],`rgba(${lane.rgb[0]},${lane.rgb[1]},${lane.rgb[2]},.16)`,null);
      list.seg(a,b,lane.rgb,.95,2);
    }
    list.seg(P(0),P(1),[90,112,135],.8,1);
    const head=P(0,amp*1.15), tail=P(1,amp*1.15);
    list.custom(head[2]+1e-6,ctx=>{
      ctx.font='600 12px system-ui';ctx.fillStyle=`rgb(${lane.rgb})`;
      ctx.fillText(lane.name+(lane.mean!=null?' · mean '+lag(3600*lane.mean):''),head[0],head[1]);
      ctx.textAlign='right';ctx.fillText(lane.label,tail[0],tail[1]);ctx.textAlign='left';
    });
  }
  // time axis and moving cursor
  const front=-((count-1)/2*spacing+.28);
  for(const u of [0,.25,.5,.75,1]){
    const a=project([(2*u-1)*width,front+.1,-amp]),b=project([(2*u-1)*width,front,-amp]);
    list.seg(a,b,[170,190,210],.9,1);
    const text=sweeping?rounded(limit*u)+'c':duration(period*u);
    list.custom(b[2],ctx=>{ctx.font='11px system-ui';ctx.fillStyle='#a9bfd3';ctx.textAlign='center';ctx.fillText(text,b[0],b[1]+13);ctx.textAlign='left';});
  }
  const c0=project([(2*cursor-1)*width,-front,-amp]),c1=project([(2*cursor-1)*width,front,-amp]),c2=project([(2*cursor-1)*width,front,amp]),c3=project([(2*cursor-1)*width,-front,amp]);
  list.poly([c0,c1,c2,c3],'rgba(195,217,236,.08)','rgba(195,217,236,.45)',1);
  list.flush(ctx);
  element('wave-note').textContent=sweeping?'Added average lag from chamber kinetic energy. Each lane has its own vertical scale. Drag to rotate.'
    :'Window '+duration(period)+(spinMode()?' (chamber spin timescale)':'')+'. Each lane shows how that part of the clock rate rises and falls; lanes share the time axis and have their own vertical scales. Drag to rotate.';
  element('radiation-note').textContent=sweeping?'External power supplies the added energy in this sweep.'
    :'A temporal wave here is a changing clock rate at a fixed point (δD = D − D̄). The magnetic energy changes at twice the precession frequency because it depends on B².'
      +(viewState.config.kind==='shell'&&viewState.config.pulse?' The planet lattice breathes by ±'+rounded(100*viewState.config.pulse)+'% each day. Outside it nothing changes (shell theorem); clocks inside feel the wave.':viewState.config.kind==='shell'?' A steady planet: its cubes breathe in place, and the lattice’s symmetry cancels their waves at this scale (see Temporal waves v2).':'');
}

// ---- Ticking analog clocks -------------------------------------------------
function elapsedText(seconds) {
  const day=Math.floor(seconds/lab.DAY), part=seconds%lab.DAY;
  const h=String(Math.floor(part/3600)).padStart(2,'0'),m=String(Math.floor(part/60)%60).padStart(2,'0');
  const s=((Math.floor(part*1000)%60000)/1000).toFixed(3);
  return (day?day.toLocaleString()+'d ':'')+h+':'+m+':'+s.padStart(6,'0');
}
function clockHandAngles(elapsed) {
  const start=10*3600+8*60;
  return [43200,3600,60].map(period=>lab.TAU*((start%period+elapsed%period)%period)/period);
}
function drawFace(ctx,x,y,r,elapsed,title,subtitle,highlight) {
  ctx.save();ctx.translate(x,y);
  const g=ctx.createRadialGradient(-r*.3,-r*.35,r*.1,0,0,r);g.addColorStop(0,'#203650');g.addColorStop(1,'#0d1828');
  disk(ctx,0,0,r,g,highlight?'#ffd18c':'#4d6680');
  if(highlight){ctx.lineWidth=2.5;ctx.strokeStyle='#ffd18c';ctx.beginPath();ctx.arc(0,0,r+2,0,lab.TAU);ctx.stroke();}
  for(let i=0;i<60;i++){
    const a=lab.TAU*i/60,inner=i%5?r*.9:r*.8;
    ctx.beginPath();ctx.moveTo(Math.sin(a)*inner,-Math.cos(a)*inner);ctx.lineTo(Math.sin(a)*r*.96,-Math.cos(a)*r*.96);
    ctx.strokeStyle=i%5?'#5a7189':'#b8cadb';ctx.lineWidth=i%5?1:1.8;ctx.stroke();
  }
  const hand=(angle,length,width,color)=>{ctx.beginPath();ctx.moveTo(-Math.sin(angle)*r*.12,Math.cos(angle)*r*.12);ctx.lineTo(Math.sin(angle)*length,-Math.cos(angle)*length);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.stroke();};
  if(elapsed!==null){
    const [hour,minute,second]=clockHandAngles(elapsed);
    hand(hour,r*.48,4,'#f1f5fd');
    hand(minute,r*.68,3,'#9fd8ff');
    hand(second,r*.84,1.9,'#ffd18c');
  }
  disk(ctx,0,0,3,'#ffd18c');
  ctx.textAlign='center';ctx.font='600 12px system-ui';ctx.fillStyle='#f1f5fd';ctx.fillText(title,0,r+17,2.65*r);
  ctx.font='11px system-ui';ctx.fillStyle='#b5c7d9';
  for(const [i,text] of subtitle.entries())ctx.fillText(text,0,r+31+13*i,2.4*r);
  ctx.restore();
}
function clockDialTime(loss,gain) {
  if(loss===null)return null;
  return clockElapsed*(1-gain*loss);
}
function watchComparisonClock(clock,reveal=true) {
  watchedClock=clock;
  element('clock-focus').value='watched';
  element('clock-display').value='rate';
  renderTicking();
  if(!reveal)return;
  element('ticking-title').scrollIntoView({block:'start'});
  element('clock-start').focus({preventScroll:true});
}
function renderTicking() {
  element('reference-elapsed').textContent=elapsedText(clockElapsed);
  const focus=element('clock-focus').value, magnified=element('clock-display').value==='magnified';
  const focusedLoss=focus==='watched'?watchedClock.loss:peakClocks[Number(focus)-1]?.loss;
  const gain=magnified&&focusedLoss?Math.max(1,.35/Math.abs(focusedLoss)):1;
  const note=element('clock-hand-note');
  const explanation='All three hands start at 10:08 and advance together from each clock’s own elapsed time. Gold is seconds, blue is minutes, white is hours.'
    +(magnified?gain>1?' The selected dial exaggerates its lag by ×'+sci(gain)+'. Numeric readings keep the true modeled rate.':' The selected rate needs no magnification.'
      :' Early-level differences are too small to see at true scale. Select a level and magnify its lag to see it.');
  if(note.textContent!==explanation)note.textContent=explanation;
  const watch=element('clock-experiment-selection'),offset=clockElapsed*watchedClock.loss;
  watch.hidden=focus!=='watched';
  watch.textContent=(watchedClock.description??watchedClock.title)+' · '+fractionText(watchedClock.loss)+' · '+elapsedText(clockElapsed*(1-watchedClock.loss))
    +(offset?' · '+duration(Math.abs(offset))+(offset<0?' ahead of ':' behind ')+watchedClock.reference.toLowerCase():'');
  const canvas=element('clock-faces');
  if(canvas&&canvas.clientWidth){
    const all=focus==='all';
    const width=canvas.clientWidth, cols=all?Math.max(2,Math.min(8,Math.floor(width/146))):2;
    const rows=all?Math.ceil((peakClocks.length+2)/cols):1, cellW=width/cols;
    const r=Math.min(cellW*.34,62), cellH=2*r+92;
    if(Math.abs(canvas.clientHeight-rows*cellH)>1)canvas.style.height=rows*cellH+'px';
    const {ctx,w,h}=canvasContext('clock-faces');
    const slowest=peakClocks.reduce((best,p,i)=>p&&(best<0||p.loss>peakClocks[best].loss)?i:best,-1);
    const faces=[
      {title:'Reference',sub:[focus==='watched'?watchedClock.reference:'At rest far away',elapsedText(clockElapsed)],loss:0}
    ];
    if(all||focus==='watched')
      faces.push({title:watchedClock.title,sub:[fractionText(watchedClock.loss),elapsedText(clockElapsed*(1-watchedClock.loss))],loss:watchedClock.loss,hi:true});
    for(const [i,peak] of peakClocks.entries()){
      if(!all&&Number(focus)!==i+1)continue;
      const loss=peak?.loss??null;
      faces.push({title:(i+1)+' · '+names[i+1],sub:[peak?.name??'Unresolved',fractionText(loss),loss===null?'—':elapsedText(clockElapsed*(1-loss))],loss,hi:i===slowest||!all});
    }
    faces.forEach((face,k)=>{
      const cx=(k%cols+.5)*cellW, cy=Math.floor(k/cols)*cellH+r+12;
      drawFace(ctx,cx,cy,r,clockDialTime(face.loss,k===1?gain:1),face.title,face.sub,face.hi);
    });
  }
  for(const [i,row] of [...element('ticking-rows').rows].entries()){
    const peak=peakClocks[i],loss=peak?peak.loss*clockElapsed:null;
    row.cells[1].textContent=loss===null?'—':elapsedText(clockElapsed*(1-peak.loss));
    row.cells[2].textContent=loss===null?'—':duration(loss);
  }
}
function pauseTicking() {
  if(clockFrame!==null)cancelAnimationFrame(clockFrame);
  clockFrame=null;
  element('clock-start').textContent=clockElapsed?'Resume clocks':'Start clocks';
}
function resetTicking() { clockElapsed=0;pauseTicking();renderTicking(); }
function advanceClocks(now) {
  const delta=(now-clockTimestamp)/1000;
  clockElapsed+=delta*Number(element('clock-speed').value);
  clockTimestamp=now;renderTicking();
  clockFrame=requestAnimationFrame(advanceClocks);
}

function paint() {
  if(!viewState)return;
  renderMap();renderWave();
  if(!beamView)renderClocks();
  const period=beamView?beamRunState.period:viewState.period;
  element('slice-control').hidden=Boolean(beamView?.pulse||beamView?.shell||beamView?.calm)||element('view').value!=='slices';
  const slider=element('phase');
  slider.value=Math.round(phase*Number(slider.max));
  element('phase-value').textContent=period?beamTime(phase*period)+' / '+beamTime(period):'Steady model';
}

function prepareBeam(selection) {
  if(selection.calm){
    const calmModel=calmChamber.create(selection.calm.part);
    return {calmModel,period:calmModel.period,probes:calmModel.probes,
      integratedLag:(i,t)=>t-calmModel.elapsed(calmModel.probes[i].r,t)};
  }
  if(selection.shell){
    const {preset,innerRadius}=selection.shell, shellModel=stasisShells.create(preset,innerRadius,lab.C,lab.G);
    return {shellModel,period:shellModel.period,probes:[{key:'shell-center',label:'Held center clock',p:[0,0,0]}],
      integratedLag:(_,t)=>t-shellModel.frame(t/shellModel.period).elapsed};
  }
  if(selection.crystal)return prepareCrystal(selection.crystal);
  const study=clockRateSweepData, model=selection.pulse?emittedPulse.model(selection.pulse,lab.C):null;
  const period=model?.period??study.periodSeconds;
  const probes=model?.probes??[
    {key:'inside',label:'Inside clock'},{key:'target',label:'Outside clock'}
  ];
  const count=model?1536:Math.ceil(period*Math.max(48,16*selection.selected.frequencyHz));
  const timeline=emittedPulse.timeline(period,count,probes);
  const paths=model?.probes.map(probe=>model.at(probe.p));
  const state={model,period,timeline,probes,paths,integratedLag:(i,t)=>t===0?0:timeline.read(i,t)?.lag??null};
  if(model){
    let focusPeak=0,offPeak=0;
    timeline.advance(t=>{
      focusPeak=Math.max(focusPeak,paths[1].sample(t,true));
      offPeak=Math.max(offPeak,paths[2].sample(t,true));
      return paths.map(path=>model.lag(path.sample(t)));
    },count+1);
    state.contrast=(focusPeak/offPeak)**2;
    const excess=emittedPulse.timeline(period,count,probes);
    if(model.coupling==='square')excess.advance(t=>paths.map(path=>model.nonlinearLag(path.sample(t))),count+1);
    state.integratedLag=(i,t)=>paths[i].integral(t)+(excess.read(i,t)?.lag??0);
  }else{
    const fill=()=>{
      if(beamRunState!==state)return;
      const complete=timeline.advance(t=>{
        const frame=chamberBeam.frame(lab,study,selection,t);
        return frame.probes.map(probe=>frame.sample(probe.p,!selection.stationary));
      },120);
      if(complete)paint();
      else setTimeout(fill,0);
    };
    setTimeout(fill,0);
  }
  return state;
}

function setBeamScene(selection) {
  const opening=Boolean(selection), toggled=opening!==Boolean(beamView);
  const mode=v=>v?.calm?'calm':v?.shell?'shell':v?.crystal?.stasis?'stasis':v?.crystal?'crystal':v?.pulse?'pulse':v?'near':'';
  const modeChanged=mode(selection)!==mode(beamView);
  const reset=opening&&selection.key!==beamView?.key;
  const view=element('view');
  if(opening&&toggled)beamReturnState={view:view.value,phase,focusedPart,space:{...spaceCamera.state},trace:{...traceCamera.state}};
  const previousLayer=element('beam-layer');
  if(selection?.stationary&&!beamView?.stationary){
    previousLayer.dataset.beforeRest=previousLayer.value;
    previousLayer.value='full';
  }else if(beamView?.stationary&&!selection?.stationary){
    previousLayer.value=previousLayer.dataset.beforeRest;
  }
  previousLayer.disabled=Boolean(selection?.stationary);
  if(selection&&mode(selection)==='near')element('beam-inputs').hidden=Boolean(selection.stationary);
  beamView=selection;
  if(reset||!opening){
    beamRunState?.cancel?.();
    cancelStasisSearch();
  }
  if(reset){phase=0;stop();beamRunState=prepareBeam(selection);}
  const calm=Boolean(selection?.calm), shells=Boolean(selection?.shell)||calm, stasis=selection?.crystal?.stasis;
  document.querySelector('main.lab').classList.toggle('shell-scene',shells);
  element('stasis-shell-controls').hidden=!selection?.shell;
  element('calm-controls').hidden=!calm;
  element('stasis-focus-controls').hidden=!selection?.focus;
  element('crystal-optimize').textContent=stasis?'Find best under limits':'Find the best spacing and core';
  const ranking=Boolean(stasis&&stasisTrials?.material===stasisMaterialKey(selection.crystal));
  element('stasis-ranking').hidden=!ranking;
  if(ranking)renderStasisRanking(stasis);
  if(toggled||modeChanged){
    const pulse=Boolean(selection?.pulse), crystal=Boolean(selection?.crystal), near=Boolean(selection)&&!pulse&&!crystal&&!shells;
    element('pulse-controls').hidden=!pulse;
    element('pulse-probe-control').hidden=!pulse;
    element('beam-probe-control').hidden=!near;
    element('crystal-probe-control').hidden=!crystal;
    element('beam-inputs').hidden=!near||Boolean(selection?.stationary);
    // Lower levels always show the View picker; beam scenes show it where the 3D views apply.
    element('field-view-control').hidden=Boolean(selection)&&!(near||crystal);
    element('component').hidden=opening&&!near;
    element('beam-map-controls').hidden=!selection||crystal||shells;
    element('crystal-controls').hidden=!crystal;
    element('beam-field-controls').hidden=!crystal;
    focusedPart='';
    spaceCamera.reset();traceCamera.reset();
  }
  const waveTitle=calm?'Clock rates while the chamber fills':shells?'Center clock over time':stasis?'Crystal resonance':selection?.crystal?'Temporal crystal: core build-up by frequency':'Chamber beam clock-rate trace';
  if(!toggled){
    if(opening)element('waves-title').textContent=waveTitle;
    if(opening)paint();return;
  }
  element('formation-settings').classList.toggle('beam-settings',opening);
  stop();
  if(opening){
    stopRamp();
    element('design-controls').hidden=true;
    phase=0;focusedPart='';spaceCamera.reset();traceCamera.reset();
    if(view.value==='lines')view.value='lattice';
  }else{
    beamRunState=null;
    view.value=beamReturnState.view;phase=beamReturnState.phase;focusedPart=beamReturnState.focusedPart;
    Object.assign(spaceCamera.state,beamReturnState.space);Object.assign(traceCamera.state,beamReturnState.trace);
  }
  view.querySelector('[value="lines"]').disabled=opening;
  element('phase').max=opening?200000:1000;
  element('beam-3d-readings').hidden=!opening;
  element('beam-map-controls').hidden=!opening||Boolean(selection?.crystal)||shells;
  element('crystal-controls').hidden=!opening||!selection?.crystal;
  for(const id of ['level-field-controls','scope','level-clock-readings','level-trace-controls','navigation-path'])element(id).hidden=opening;
  element('beam-field-controls').hidden=!opening||!selection?.crystal;
  element('waves-title').textContent=opening?waveTitle:'Temporal wave trace';
  if(opening){
    element('play').disabled=false;element('phase').disabled=false;
    paint();
  }else scheduleSetup();
}
function stop() {
  if(run!==null)cancelAnimationFrame(run);
  run=null;lastPaint=0;
  element('play').textContent=beamView?.shell||beamView?.calm?phase>=1?'Replay':'Play':beamView?.pulse?phase===0?'Fire pulse':phase>=1?'Fire again':'Resume pulse':'Play';
}
function tick(now) {
  if(!lastPaint)lastPaint=now;
  if(now-lastPaint>=60){
    const single=beamView?.pulse||beamView?.shell||beamView?.calm, steadyScene=single||beamView?.crystal;
    const speed=beamView&&!steadyScene?Math.min(1/9500,.8/(1000*beamView.selected.frequencyHz*beamRunState.period)):1/9500;
    const next=phase+(now-lastPaint)*speed;
    phase=single?Math.min(1,next):next%1;
    lastPaint=now;paint();
    if(single&&phase===1){stop();return;}
  }
  run=requestAnimationFrame(tick);
}

const spaceCamera=labCamera.make(element('field'),{yaw:.55,tilt:1.0,zoom:1,panX:0,panY:0},renderMap,selectFieldPoint);
const traceCamera=labCamera.make(element('waves'),{yaw:-.2,tilt:1.2,zoom:1,panX:0,panY:0},renderWave);

function resetContext() {
  if(beamView)setBeamScene(null);
  phase=0;bearing=0;focusedPart='';element('near').value=0;
  if(viewState)viewState.orbitTime=0;
  const level=Number(element('level').value);
  element('timescale').value='orbit';
  element('dipole-frequency').value='';
  spaceCamera.reset();stop();scheduleSetup();
}
function returnTo(depth) {
  const previous=history[depth];
  if(!previous)return;
  history.length=depth;
  element('level').value=previous.level;
  resetContext();
}
function selectLevel(level) {
  element('level').value=level;
  if(isBeamLevel(level)){const selection=beamSceneSelection();if(selection){setBeamScene(selection);return;}}
  history.length=0;
  resetContext();
}
function stopRamp() {
  if(speedRun!==null)cancelAnimationFrame(speedRun);
  speedRun=null;element('speed-play').textContent='Ramp speed';
}
function toggleRamp() {
  if(speedRun!==null){stopRamp();return;}
  const slider=element('speed'), limit=Number(slider.max);
  const start=slider.valueAsNumber>=limit?0:slider.valueAsNumber, time=performance.now();
  let previous=-Infinity;
  slider.value=start;element('speed-play').textContent='Pause ramp';
  function approach(now) {
    const portion=Math.min(1,(now-time)/16000);
    if(now-previous>160||portion===1){slider.value=start+(limit-start)*(1-(1-portion)**1.4);previous=now;scheduleSetup();}
    if(portion<1)speedRun=requestAnimationFrame(approach);else stopRamp();
  }
  speedRun=requestAnimationFrame(approach);
}

element('pulse-display').addEventListener('change',()=>{if(beamView)paint();});
element('beam-time').addEventListener('change',()=>{if(beamView)paint();});
element('temporal-energy-law').addEventListener('change',()=>{if(beamView)paint();});
element('play').addEventListener('click',()=>{
  if(run!==null){stop();return;}
  if((beamView?.pulse||beamView?.shell||beamView?.calm)&&phase>=1)phase=0;
  element('play').textContent='Pause';run=requestAnimationFrame(tick);
});
element('phase').addEventListener('input',event=>{phase=event.target.valueAsNumber/Number(event.target.max);stop();paint();});
element('level').addEventListener('change',()=>selectLevel(element('level').value));
element('scope').addEventListener('click',()=>openComponent({level:1}));
element('navigation-path').addEventListener('click',event=>{
  const button=event.target.closest('button[data-depth]');
  if(button)returnTo(Number(button.dataset.depth));
});
element('component').addEventListener('change',event=>{
  if(event.target.value!==''&&projector?.hits[Number(event.target.value)])openComponent(projector.hits[Number(event.target.value)]);
});
element('field-reset').addEventListener('click',()=>{focusedPart='';spaceCamera.reset();renderMap();});
element('field-face').addEventListener('click',()=>{spaceCamera.face(projector?.plane||'xy');renderMap();});
element('wave-reset').addEventListener('click',()=>{traceCamera.reset();renderWave();});
element('speed-play').addEventListener('click',toggleRamp);
element('speed-limit').addEventListener('change',event=>{
  stopRamp();
  const slider=element('speed');slider.max=event.target.value;slider.value=Math.min(slider.valueAsNumber,Number(slider.max));
  scheduleSetup();
});
element('speed').addEventListener('input',()=>{stopRamp();scheduleSetup();});
element('distance').addEventListener('input',()=>{element('distance-preset').value='custom';scheduleSetup();});
element('distance-preset').addEventListener('change',event=>{
  const preset=event.target.value;
  if(preset==='custom')return;
  const {config,near}=viewState;
  const earth=3600*lab.coefficient*config.mass/(.01*lab.earthLag)*1.01;
  const days=preset==='earth'?Math.max(earth,near*1.02)/lab.LIGHT_DAY:preset==='10y'?3652.5:Number(preset);
  element('distance').value=Math.max(1e-9,days).toPrecision(6);
  scheduleSetup();
});
for(const id of ['near','tesla','dipole-frequency'])element(id).addEventListener('input',scheduleSetup);
for(const id of ['view','slice','beam-layer'])element(id).addEventListener('change',()=>beamView?paint():scheduleSetup());
for(const id of ['core-mode','wave-probe','trace','speed-source','inner-layout','primary-design','galactic-design','galactic-unit','galactic-radius','einstein-size','einstein-unit','stack-hold','stack-size','stack-layers','stack-step','stack-family','stack-frame','stack-turn','peak-region','ledger-placement','tuner-role'])element(id).addEventListener('change',scheduleSetup);
element('timescale').addEventListener('change',()=>{phase=0;stop();scheduleSetup();});
element('open-findings').addEventListener('click',()=>{element('inner-layout').value='alternate';selectLevel(7);element('map-title').scrollIntoView({block:'center'});});
function fitGalaxy() {
  const beta=numeric('speed',0)/100,source=element('speed-source').value;
  element('galactic-radius').value=Math.max(.01,designs.sparseRadius({...clusterInputs(),beta,source},.01)/designs.PC);
  scheduleSetup();
}
element('sparse-galaxy').addEventListener('click',fitGalaxy);
element('planet-galaxy').addEventListener('click',()=>{element('galactic-unit').value=4;fitGalaxy();});
for(const id of ['ticking-rows','comparison-rows'])element(id).addEventListener('click',event=>{
  const target=event.target.closest('[data-level]');
  if(target){selectLevel(target.dataset.level);element('map-title').scrollIntoView({block:'center'});}
});
element('clock-start').addEventListener('click',()=>{
  if(clockFrame!==null){pauseTicking();return;}
  clockTimestamp=performance.now();element('clock-start').textContent='Pause clocks';
  clockFrame=requestAnimationFrame(advanceClocks);
});
element('clock-reset').addEventListener('click',resetTicking);
const clockFocus=element('clock-focus'), clockDisplay=element('clock-display');
names.slice(1).forEach((name,i)=>clockFocus.add(new Option((i+1)+' · '+name,i+1)));
clockFocus.addEventListener('change',()=>{
  if(clockFocus.value==='all')clockDisplay.value='rate';
  renderTicking();
});
clockDisplay.addEventListener('change',()=>{
  if(clockDisplay.value==='magnified'&&clockFocus.value==='all')clockFocus.value='1';
  renderTicking();
});
element('clock-advance').addEventListener('click',()=>{
  clockElapsed+=Number(element('clock-jump').value);
  if(clockFrame===null)pauseTicking();
  renderTicking();
});
element('clock-window').addEventListener('change',renderClocks);
for (const button of document.querySelectorAll('[data-beamfield]'))button.addEventListener('click',()=>{
  beamField=button.dataset.beamfield;
  for(const option of document.querySelectorAll('[data-beamfield]'))option.ariaPressed=String(option===button);
  paint();
});
for (const button of document.querySelectorAll('[data-field]'))button.addEventListener('click',()=>{
  field=button.dataset.field;
  for(const option of document.querySelectorAll('[data-field]'))option.ariaPressed=String(option===button);
  paint();
});
window.addEventListener('resize',()=>{paint();renderTicking();});
const levelSelector=element('level'), requestedLevel=params.get('level');
const startLevel=[...levelSelector.options].some(option=>option.value===requestedLevel)?requestedLevel:levelSelector.value;
// Build the baseline comparison table before the frequency controls open Level 12.
levelSelector.value=isBeamLevel(startLevel)?levelSelector.querySelector('[selected]').value:startLevel;
element('timescale').value='orbit';
setup();

// ---- Level 3 network, planet lattice ------------------------------------
function applyNetwork() {
  const [layout,mode]=element('network-layout').value.split('/');
  lab.setNetwork({layout,mode,size:Number(element('network-size').value),pulse:Number(element('planet-pulse').value)});
  element('network-size').disabled=layout!=='diamond';
  // Outside a symmetric breathing planet nothing changes (shell theorem),
  // so the trace follows the clock inside.
  if(Number(element('planet-pulse').value))element('wave-probe').value='core';
  comparisonKey=peakKey=findingsKey=ledgerKey=tunerKey='';alternateCache.clear();
  phase=0;stop();scheduleSetup();
}
for(const id of ['network-layout','network-size','planet-pulse'])element(id).addEventListener('change',applyNetwork);

// ---- Temporal waves v2 ---------------------------------------------------
function runResearch() {
  const button=element('run-research');
  button.disabled=true;button.textContent='Running…';
  setTimeout(()=>{
    const R=temporalResearch, perHour=v=>lag(3600*v);
    const network=R.networkStudy();
    const fill=(id,rows)=>element(id).replaceChildren(...rows.map(cells=>{const tr=document.createElement('tr');cells.forEach((c,i)=>{const td=document.createElement(i?'td':'th');if(!i)td.scope='row';td.textContent=c;tr.append(td);});return tr;}));
    fill('research-network',network.map(r=>[r.name+' · '+r.cubes+' cubes',rounded(r.mass/1e6)+' Mt',perHour(r.centerMean),'± '+perHour(r.centerSwing),perHour(r.cubeMean),r.cubeSpread<1e-6?'0% (all equivalent)':rounded(100*r.cubeSpread)+'%','± '+perHour(r.typicalSwing),(r.flip>0?'+':'')+r.flip.toFixed(3)]));
    element('research-results').hidden=false;
    drawFlip(network);
    const planets=[...R.planetStudy('flipped',[8,16,32,64]).map(r=>({...r,mode:'Flipped'})),...R.planetStudy('in step',[8,16,32,64]).map(r=>({...r,mode:'In step'}))];
    fill('research-planet',planets.map(r=>[r.mode,distanceText(r.radius),rounded(r.cubes),perHour(r.mean),'± '+perHour(r.swing),r.swing/r.mean<1e-3?(r.swing/r.mean).toExponential(1):rounded(r.swing/r.mean)]));
    // Breathing planet: sample a day.
    const steady=lab.configuration(4,0);
    const pulseRows=[0,.01].map(pulse=>{
      const c={...steady,pulse,period:86400};
      const values=Array.from({length:96},(_,i)=>lab.gravity(c,{scale:1+pulse*Math.cos(lab.TAU*i/96)},0,0,0));
      const m=values.reduce((s,v)=>s+v,0)/values.length, swing=(Math.max(...values)-Math.min(...values))/2;
      return {pulse,m,swing,speed:lab.TAU*pulse*steady.extent/86400};
    });
    fill('research-pulse',pulseRows.map(r=>[r.pulse?'Breathing ±1% per day':'Steady',perHour(r.m),r.pulse?'± '+perHour(r.swing):'0',r.pulse?'+'+((r.m/pulseRows[0].m-1)*100).toExponential(1)+'%':'—',r.pulse?rounded(r.speed)+' m/s':'0']));
    const orbits=R.orbitStudy();
    fill('research-orbit',orbits.map(r=>[r.e?'Eccentricity '+r.e:'Circular',distanceText(r.pericenter)+' / '+distanceText(r.apocenter),perHour(r.mean),r.e?'± '+perHour(r.swing):'0',perHour(r.peak),perHour(r.held)]));
    const [research,inStep,flipped]=network, big=planets.find(r=>r.mode==='Flipped'&&r.radius>1000)||planets[3];
    element('research-findings').innerHTML=
      '<p><b>The diamond network flips.</b> Bonded cubes in the flipped network have temporal waves with correlation '+flipped.flip.toFixed(2)+': one cube’s clock rate rises as its neighbour’s falls. In the research network and the in-step diamond the correlation is '+research.flip.toFixed(2)+' and '+inStep.flip.toFixed(2)+': everything rises and falls together.</p>'+
      '<p><b>Flipping cancels; it does not amplify.</b> The flipped diamond holds '+rounded(flipped.mass/research.mass)+'× the research network’s mass, so its center clock is slower ('+perHour(flipped.centerMean)+' against '+perHour(research.centerMean)+'). But its center wave is smaller (± '+perHour(flipped.centerSwing)+' against ± '+perHour(research.centerSwing)+'). The research network’s global breathing moves every cube toward the center at once; the diamond cubes only breathe in place. The finite cluster also has a '+rounded(100*flipped.cubeSpread)+'% spread between its surface and inner cubes. Only the infinite lattice inside a planet makes every cube equivalent.</p>'+
      '<p><b>The steady planet is not hiding waves.</b> A cube that breathes in place keeps its mass where it is; only its shape changes. Seen from far away, that shape change is a quadrupole, and the cubic symmetry of the diamond lattice cancels quadrupoles at the cavity center. At '+distanceText(big.radius)+' the cavity wave is already '+(big.swing/big.mean).toExponential(0)+' of the clock’s lag, and it shrinks as the planet grows. Flipping cancels it about ten times further.</p>'+
      '<p><b>Waves need mass that moves toward and away from the clock.</b> Breathing the whole planet lattice by ±1% makes a ± '+perHour(pulseRows[1].swing)+' wave at the cavity, about 10¹³ times the in-place result. An eccentric orbit around the Level 7 primary swings by up to ± '+perHour(orbits.at(-1).swing)+'.</p>'+
      '<p><b>Waves do not slow clocks overall.</b> The ±1% breathing changes the cavity clock’s mean by only '+((pulseRows[1].m/pulseRows[0].m-1)*100).toExponential(0)+'%. Every orbit above has the same mean lag, '+perHour(orbits[0].mean)+', because ⟨1/r⟩ = 1/a. A clock held at the orbit’s closest point does better than any orbit through it. Temporal waves redistribute lag in time; depth of the well (mass ÷ radius) and the clock’s own speed set the total.</p>';
    element('research-results').hidden=false;
    button.disabled=false;button.textContent='Run again';
  },30);
}
function drawFlip(network) {
  const {ctx,w,h}=canvasContext('research-flip');
  ctx.fillStyle='#0b1420';ctx.fillRect(0,0,w,h);
  const rowH=h/network.length, pad=12, left=210;
  network.forEach((r,i)=>{
    const y0=i*rowH, {first,second,window}=r.trace;
    const all=[...first,...second], m1=first.reduce((s,v)=>s+v,0)/first.length, m2=second.reduce((s,v)=>s+v,0)/second.length;
    const amp=Math.max(...first.map(v=>Math.abs(v-m1)),...second.map(v=>Math.abs(v-m2)))||1;
    ctx.fillStyle='#afc0d0';ctx.font='12px system-ui';ctx.fillText(r.name.replace(/ \(.*\)/,''),pad,y0+rowH/2-4);
    ctx.fillStyle='#7f93a6';ctx.fillText('flip '+(r.flip>0?'+':'')+r.flip.toFixed(2),pad,y0+rowH/2+12);
    ctx.strokeStyle='#31445a';ctx.beginPath();ctx.moveTo(left,y0+rowH/2);ctx.lineTo(w-pad,y0+rowH/2);ctx.stroke();
    for(const [series,mean,color] of [[first,m1,'#f6bd6b'],[second,m2,'#62c6f3']]){
      ctx.strokeStyle=color;ctx.lineWidth=1.6;ctx.beginPath();
      series.forEach((v,k)=>{const x=left+(w-pad-left)*k/(series.length-1), y=y0+rowH/2-(v-mean)/amp*(rowH/2-8);k?ctx.lineTo(x,y):ctx.moveTo(x,y);});
      ctx.stroke();
    }
  });
  ctx.fillStyle='#7f93a6';ctx.fillText('gold: central cube A · blue: bonded cube B · 10 s · each row scaled to its own swing',left,h-4);
}
element('run-research').addEventListener('click',runResearch);

'use strict';

const model = latticeTest;
const natural = model.natural;
const $ = id => document.getElementById(id);
const canvas = $('scene');
const scrub = $('time');
const tau = 2*Math.PI;
const first = model.frames[0];
const last = model.frames.at(-1);
const number = new Intl.NumberFormat(undefined, {maximumFractionDigits: 2});
const modes = {orbit:natural.frames,held:[first],released:model.frames};
const path = [];
let mode = 'orbit';
let playing = false;
let animationId = null;
let start = null;
let frame = 0;
let yaw = .63;
let pitch = .59;
let drag = null;
let targets = [];

function lag(reading) {
  return reading < 1000 ? reading.toFixed(1)+' ns/h' : (reading/1000).toFixed(3)+' µs/h';
}

$('compactness-finding').textContent =
  'The enclosing compactness rises from '+first.compactness.toExponential(2)+' to '+
  last.compactness.toExponential(2)+'. The Schwarzschild horizon scale in this comparison is 1.';
$('clock-finding').textContent =
  'Initially, the near-outside probe loses '+lag(first.nearNsHour)+', the center '+lag(first.centerNsHour)+
  ', and the far probe '+lag(first.farNsHour)+'. The near probe sits close to a massive ring.';
$('release-finding').textContent =
  'From rest, the sites contract to the test cutoff in '+last.years.toFixed(2)+
  ' years. Holding the original spacing would take '+model.holdingForceN.toExponential(2)+
  ' N outward at each ring. The optimistic magnetic force bound is '+model.magneticSupportRatio.toExponential(1)+
  ' of that force.';
$('orbit-finding').textContent =
  'The primary has '+number.format(natural.primaryMassRatio)+' times one assembly’s mass. A '+
  natural.perturbation.nudgeKm+' km radial and vertical nudge gave a maximum spacing error of '+
  natural.perturbation.maxSpacingErrorPct.toPrecision(2)+'% over '+natural.perturbation.orbits+' orbits.';

function add(a,b) { return a.map((v,i)=>v+b[i]); }
function scale(a,k) { return a.map(v=>v*k); }
function rotateXY([x,y,z],angle) {
  const c=Math.cos(angle),s=Math.sin(angle);
  return [c*x-s*y,s*x+c*y,z];
}

function createView(extent, includeFarProbe) {
  const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(devicePixelRatio||1,2);
  if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)) {
    canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
  }
  const ctx=canvas.getContext('2d');
  ctx.setTransform(d,0,0,d,0,0);
  const pixelScale=Math.min(w/(includeFarProbe?4.8:2.7),h/2.65)/extent;
  const translateX=includeFarProbe?w*.43:w/2;
  const c=Math.cos(yaw),s=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
  function project([x,y,z]) {
    const horizontal=c*x-s*y,depth=s*x+c*y;
    return [translateX+pixelScale*horizontal,h/2-pixelScale*(z*cp-depth*sp),depth*cp+z*sp];
  }
  const backdrop=ctx.createRadialGradient(translateX,h/2,0,translateX,h/2,Math.max(w,h)*.65);
  backdrop.addColorStop(0,'#192d43');backdrop.addColorStop(1,'#09121d');
  ctx.fillStyle=backdrop;ctx.fillRect(0,0,w,h);

  function line(points,color,width=1,dash=[]) {
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.beginPath();
    points.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));
    ctx.stroke();ctx.setLineDash([]);
  }
  function dot(p,r,color) {
    ctx.fillStyle=color;
    ctx.beginPath();ctx.arc(p[0],p[1],r,0,tau);ctx.fill();
  }
  function sphere(p,r,light,dark,edge) {
    const [x,y]=p;
    const gradient=ctx.createRadialGradient(x-r*.33,y-r*.34,.3,x,y,r);
    gradient.addColorStop(0,light);gradient.addColorStop(1,dark);
    dot(p,r,gradient);
    ctx.strokeStyle=edge;ctx.lineWidth=1;ctx.stroke();
  }
  function polygon(points,fill) {
    ctx.beginPath();
    points.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));
    ctx.closePath();ctx.fillStyle=fill;ctx.fill();
    ctx.strokeStyle='#254159';ctx.lineWidth=.65;ctx.stroke();
  }
  function addTarget(node,p,r) {
    targets.push({key:node.key,text:node.text,p,hit:Math.max(8,r+4)});
  }
  function probe(p,text,shift) {
    const [x,y]=p;
    if (x<7||x>w-7||y<10||y>h-10)return;
    dot(p,4,'#fff1b6');
    ctx.strokeStyle='#182838';ctx.lineWidth=1;ctx.stroke();
    ctx.font='600 12px system-ui';ctx.textBaseline='middle';
    ctx.fillStyle='#fff1b6';ctx.textAlign=x>w-91?'right':'left';
    ctx.fillText(text,x+(x>w-91?-8:8),y+shift);
  }
  return {pixelScale,project,line,dot,sphere,polygon,addTarget,probe};
}

function drawFormation(reading) {
  const orbit=mode==='orbit';
  const inertial=orbit&&$('orbit-frame').value==='inertial';
  const angle=orbit?frame/(natural.frames.length-1)*tau:0;
  const rotate=inertial?p=>rotateXY(p,angle):p=>p;
  const radius=orbit?natural.radiusAU:reading.spacingAU;
  const sites=orbit?natural.sites:model.sites;
  const edges=orbit?natural.edges:model.edges;
  const follow=$('zoom').value==='follow';
  const view=createView(follow?radius:Math.max(1,radius*.88),!follow);
  const active=sites.map(site=>rotate(scale(site,radius)));
  if (!orbit&&!follow&&radius<.97) {
    for(const [i,j] of edges)view.line([view.project(sites[i]),view.project(sites[j])],'#32475f',1,[3,5]);
  }
  for(const [i,j] of edges)view.line([view.project(active[i]),view.project(active[j])],'#587ea2',1.45);
  const shownRing=Math.min(.097,.15*radius);
  const bodies=[];
  for(const [i, point] of active.entries()) {
    const ringPath=Array.from({length:37},(_,j)=>{
      const theta=j*tau/36;
      return view.project(add(point,[shownRing*Math.cos(theta),shownRing*Math.sin(theta),0]));
    });
    view.line(ringPath,'#5986a2',1.3);
    const p=view.project(point);
    bodies.push({p,type:'core'});
    view.addTarget({key:String(i),text:'Ring '+(i+1)},p,shownRing*view.pixelScale);
    for(const [x,y] of model.ring)bodies.push({p:view.project(add(point,[shownRing*x,shownRing*y,0])),type:'lattice'});
  }
  if (orbit) {
    const p=view.project([0,0,0]);
    bodies.push({p,type:'star'});
    view.addTarget({key:'star',text:'Central primary'},p,12);
  }
  for(const {p,type} of bodies.sort((a,b)=>a.p[2]-b.p[2])) {
    const size=Math.max(type==='core'?2.7:1.35,shownRing*view.pixelScale*(type==='core'?.23:.133));
    if(type==='star')view.sphere(p,12,'#fff4c4','#c47838','#f2c88a');
    else if(type==='core')view.sphere(p,size,'#ffdda7','#a85b28','#e7a866');
    else view.sphere(p,size,'#d3fff1','#2a8e86','#9ee1cc');
  }
  const nearDirection=orbit?rotate(natural.sites[0]):model.nearDirection;
  if(!orbit)view.probe(view.project([0,0,0]),'Center',-12);
  if(radius>.2||follow)view.probe(view.project(scale(nearDirection,radius+model.nearGapAU)),'Near outside',15);
  const far=orbit&&!inertial?rotateXY(model.farPosition,-angle):model.farPosition;
  view.probe(view.project(far),'2 AU',-12);
}

function drawInspection() {
  const detail=latticeInspection.scene(path.map(item=>item.key));
  const view=createView(detail.radius,false);
  latticeInspection.paint(detail,view);
  $('inspect-title').textContent=detail.title;
  $('inspect-facts').textContent=detail.info;
}

function renderNavigation() {
  const choices=$('inspect-select');
  const signature=targets.map(item=>item.key+'|'+item.text).join(';');
  if (choices.dataset.signature!==signature) {
    choices.replaceChildren(new Option(targets.length?'Open a component…':'No smaller components',''),
      ...targets.map(item=>new Option(item.text,item.key)));
    choices.dataset.signature=signature;
  }
  choices.disabled=!targets.length;
  const trail=$('inspect-trail');
  const key=path.map(item=>item.key).join('/');
  if (trail.dataset.path!==key) {
    const steps=[{text:'Formation'},...path];
    trail.replaceChildren(...steps.map((item,depth)=>{
      if(depth===path.length){
        const label=document.createElement('span');
        label.setAttribute('aria-current','location');
        label.textContent=item.text;
        return label;
      }
      const button=document.createElement('button');
      button.type='button';button.dataset.depth=depth;button.textContent=item.text;
      return button;
    }));
    trail.dataset.path=key;
  }
  $('inspect-detail').hidden=!path.length;
  $('overview-legend').hidden=!!path.length;
  $('view-hint').textContent=path.length
    ? 'Inspecting the frozen reference geometry. Use the component path to go back out.'
    : 'Click a ring to open it. Drag or use the arrow keys to rotate. Neighbor lines are guides.';
}

function render() {
  const orbit=mode==='orbit';
  const reading=modes[mode][frame];
  $('spacing').textContent=(orbit?natural.spacingAU:reading.spacingAU).toFixed(3)+' AU';
  $('compactness').textContent=(orbit?natural.compactness:reading.compactness).toExponential(2);
  $('schwarzschild').textContent=number.format(orbit?natural.totalSchwarzschildM:model.totalSchwarzschildM)+' m';
  $('body-compactness').textContent=(orbit?natural.primaryCompactness:model.coreCompactness).toExponential(2);
  $('center-label').textContent=orbit?'Occupied center':'Empty center';
  $('center-lag').textContent=orbit?'Central primary':lag(reading.centerNsHour);
  $('near-lag').textContent=lag(reading.nearNsHour);
  $('far-lag').textContent=lag(reading.farNsHour);
  $('time-text').textContent=reading.years.toFixed(3)+' years';
  scrub.value=frame;
  $('orbit-finding').hidden=!orbit;
  $('phase-note').textContent=orbit
    ? 'Gravity alone drives this planar orbit. The co-rotating view keeps the relative positions fixed.'
    : mode==='held' ? 'Held geometry for inspection. Clocks still tick at the listed rates.'
      : frame===model.frames.length-1?'The test stops with ten ring diameters between neighbors.'
        :'The sites started at rest. Their mutual gravity pulls them inward.';
  targets=[];
  if(path.length)drawInspection();
  else drawFormation(reading);
  renderNavigation();
}

function pause() {
  playing=false;
  cancelAnimationFrame(animationId);
  $('play').textContent='Play';
}

function select(nextMode) {
  pause();
  mode=nextMode;
  frame=0;
  path.length=0;
  for(const choice of Object.keys(modes))$('mode-'+choice).setAttribute('aria-pressed',String(mode===choice));
  $('timebar').hidden=mode==='held';
  $('orbit-frame').hidden=mode!=='orbit';
  scrub.max=modes[mode].length-1;
  render();
}

function openComponent(key) {
  const target=targets.find(item=>item.key===key);
  if(!target)return;
  pause();
  path.push({key:target.key,text:target.text});
  render();
}

function pick(event) {
  const {left,top}=canvas.getBoundingClientRect();
  const x=event.clientX-left,y=event.clientY-top;
  const candidate=targets.map(item=>({item,distance:Math.hypot(item.p[0]-x,item.p[1]-y)}))
    .filter(({item,distance})=>distance<=item.hit)
    .sort((a,b)=>a.distance-b.distance||b.item.p[2]-a.item.p[2])[0];
  if(candidate)openComponent(candidate.item.key);
}

function tick(now) {
  if (!playing) return;
  const end=modes[mode].length-1;
  if(start===null)start=now-(frame/end)*10500;
  frame=Math.min(end,Math.floor((now-start)/10500*end));
  if(frame===end)pause();
  render();
  if(playing)animationId=requestAnimationFrame(tick);
}

for(const choice of Object.keys(modes))$('mode-'+choice).addEventListener('click',()=>select(choice));
$('orbit-frame').addEventListener('change',render);
$('zoom').addEventListener('change',render);
$('inspect-select').addEventListener('change',event=>openComponent(event.target.value));
$('inspect-trail').addEventListener('click',event=>{
  const button=event.target.closest('button[data-depth]');
  if(!button)return;
  path.length=Number(button.dataset.depth);
  render();
});
$('reset-view').addEventListener('click',()=>{
  yaw=.63;pitch=.59;$('zoom').value='fixed';render();
});
scrub.addEventListener('input',()=>{
  frame=Number(scrub.value);start=null;render();
});
$('play').addEventListener('click',()=>{
  if(playing)pause();
  else {
    if(frame===modes[mode].length-1)frame=0;
    playing=true;start=null;$('play').textContent='Pause';
    animationId=requestAnimationFrame(tick);
  }
});
canvas.addEventListener('pointerdown',event=>{
  if(event.button!==0)return;
  drag={x:event.clientX,y:event.clientY,travel:0};
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove',event=>{
  if(!drag)return;
  const x=event.clientX-drag.x,y=event.clientY-drag.y;
  drag.travel+=Math.hypot(x,y);
  if(drag.travel>4) {
    yaw+=x*.009;
    pitch=Math.max(-1.5,Math.min(1.5,pitch+y*.008));
    render();
  }
  drag.x=event.clientX;drag.y=event.clientY;
});
canvas.addEventListener('pointerup',event=>{
  if(drag&&drag.travel<=4)pick(event);
  drag=null;
});
for(const name of ['pointercancel','lostpointercapture'])canvas.addEventListener(name,()=>{drag=null;});
canvas.addEventListener('keydown',event=>{
  const change={ArrowLeft:[-.12,0],ArrowRight:[.12,0],ArrowUp:[0,.12],ArrowDown:[0,-.12]}[event.key];
  if(!change)return;
  event.preventDefault();
  yaw+=change[0];pitch=Math.max(-1.5,Math.min(1.5,pitch+change[1]));render();
});
new ResizeObserver(render).observe(canvas);
select('orbit');

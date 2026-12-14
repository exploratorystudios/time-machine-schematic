'use strict';

const O=orbitLab, L=fieldLab;
const el=id=>document.getElementById(id);
const ratios=[.25,.5,1,2,4];
const tones=['#f4c381','#9be9cb','#a9d9fc'];
const zero=[0,0,0];
const numbers=new Intl.NumberFormat(undefined,{maximumSignificantDigits:4});
let mode='gravity',phase=0,animation=null,last=0,state,hits=[];

const number=x=>Math.abs(x)<.001&&x!==0?x.toExponential(3):numbers.format(x);
const pct=x=>((x>.9999&&x<1)?(100*x).toFixed(7).replace(/0+$/,''):number(100*x))+'%';
const read=(id,fallback,lo,hi)=>{const v=el(id).valueAsNumber;return Math.max(lo,Math.min(hi,Number.isFinite(v)?v:fallback));};
const length=m=>m>=1e3?number(m/1000)+' km':number(m)+' m';
const time=s=>s>=365.25*L.DAY?number(s/(365.25*L.DAY))+' yr':s>=L.DAY?number(s/L.DAY)+' d':s>=3600?number(s/3600)+' h':number(s)+' s';
function lag(x) {
  if(x===null)return 'Unresolved';
  if(x===0)return '0 s/h';
  for(const [s,u] of [[1,'s'],[.001,'ms'],[1e-6,'µs'],[1e-9,'ns'],[1e-12,'ps'],[1e-15,'fs'],[1e-18,'as']]) {
    if(Math.abs(x)>=s)return number(x/s)+' '+u+'/h';
  }
  return x.toExponential(3)+' s/h';
}
const hz=x=>x>=1e6?number(x/1e6)+' MHz':number(x)+' Hz';
const setting=id=>Number(el(id).value);
const text=(id,value)=>{el(id).textContent=value;};
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
const range=xs=>Math.max(...xs)-Math.min(...xs);

function experiment(sys,outer,inner,axes,drive) {
  return O.rateExperiment(sys,outer,inner,axes,drive,1,el('frequency-ref').value,setting('dipole-probe'));
}

function setup() {
  const sys=O.system(setting('system'));
  const layout=el('layout');
  const nestedOption=layout.querySelector('[value=nested]');
  nestedOption.hidden=sys.count!==12;
  if(sys.count!==12&&layout.value==='nested')layout.value='wide';
  const kind=el('layout').value;
  const orbit=integratedOrbits[sys.count+'-'+kind];
  const spin=read('spin',.6,0,.998),inclination=read('inclination',12,0,45);
  const bench=O.radialBench(sys,spin,Math.PI*inclination/180);
  const preset=el('kerr-radius').value;
  const geodesic=preset==='formation'?bench.physical:preset==='8'?bench.compact:O.kerr(5,spin,Math.PI*inclination/180,sys.primaryMass);
  const outer=read('outer',75,0,99.9)/100,inner=read('inner',35,0,99.9)/100;
  const combination=[outer,inner,setting('axis-ratio'),setting('drive-ratio')];
  const driven=experiment(sys,...combination);
  const extent=Math.max(...orbit.frames.map(frame=>{
    let radius=0;
    for(let i=3;i<frame.length;i+=3)radius=Math.max(radius,Math.hypot(frame[i],frame[i+1],frame[i+2]));
    return radius*sys.r+sys.bodyRadius;
  }));
  const near=Math.max(sys.near,extent+(sys.level===6?1e7:5e8));
  const far=Math.max(1.01*near,read('distance',1,.001,36525)*L.LIGHT_DAY);
  const initialPoints=O.integrateFrame(sys,kind,0).points;
  const minimumRadius=Math.min(...initialPoints.slice(1).map(p=>O.norm(p.map((v,i)=>v-initialPoints[0][i]))));
  const fastestPeriod=kind==='nested'?sys.child.period*sys.child.count:sys.period/Math.max(1,(sys.r/minimumRadius)**1.5);
  const farResolved=far*L.TAU*sys.count/(L.C*fastestPeriod)<=.15;
  const probes=O.probes(sys,initialPoints,far,near);
  const gravity=probes.map((probe,index)=>{
    if(index===2&&!farResolved) {
      const steady=3600*L.coefficient*(sys.primaryMass+sys.count*sys.m)/far;
      return {name:probe.name,values:null,mean:steady,span:null};
    }
    const values=orbit.frames.map((_,i)=>{
      const {points,groups}=O.integrateFrame(sys,kind,i/(orbit.frames.length-1));
      return O.potential(sys,points,O.probes(sys,points,far,near)[index].p,groups);
    });
    const average=mean(values),span=range(values);
    return {name:probe.name,values,mean:average,span:span<Math.abs(average)*2e-14?0:span};
  });
  const tide=sys.level===7?Math.max(...orbit.frames.filter((_,i)=>i%12===0).map((_,i)=>{
    const points=O.integrateFrame(sys,kind,12*i/(orbit.frames.length-1)).points;
    return O.tideEstimate(sys,points)||0;
  })):null;
  const flat=integratedOrbits[sys.count+'-flat'];
  const baselineNear=kind==='flat'?gravity[1].span:range(flat.frames.map((_,i)=>{
    const u=Math.min(1,orbit.duration/flat.duration*i/(flat.frames.length-1));
    const points=O.integrateFrame(sys,'flat',u).points;
    return O.potential(sys,points,[near,0,0]);
  }));
  let scan=[];
  if(mode==='driven')for(const ratio of ratios)for(const swapped of [false,true]) {
    const run=experiment(sys,swapped?inner:outer,swapped?outer:inner,ratio,combination[3]);
    scan.push({ratio,swapped,run});
  }
  state={sys,kind,orbit,bench,geodesic,preset,driven,combination,gravity,extent,near,far,farResolved,tide,scan,baselineNear};
  el('gravity-tools').hidden=mode!=='gravity';el('kerr-tools').hidden=mode!=='kerr';el('drive-tools').hidden=mode!=='driven';
  el('timescale-label').hidden=mode!=='driven';
  const focus=el('focus');
  if(focus.options.length!==sys.count+1) {
    focus.replaceChildren(new Option('Whole formation','-1'),...Array.from({length:sys.count},(_,i)=>new Option((sys.level===7?'Ring ':'Planet ')+(i+1),i)));
  }
  fillTable();render();
}

function clip(id) {
  const canvas=el(id),w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(2,window.devicePixelRatio||1);
  if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)) {canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);}
  const ctx=canvas.getContext('2d');ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
  return {ctx,w,h};
}

function path(ctx,points,stroke,width=1) {
  ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();
}

function sphere(ctx,[x,y],r,light,dark) {
  const color=ctx.createRadialGradient(x-.28*r,y-.3*r,.04*r,x,y,r);
  color.addColorStop(0,light);color.addColorStop(1,dark);
  ctx.beginPath();ctx.arc(x,y,r,0,L.TAU);ctx.fillStyle=color;ctx.fill();
  ctx.strokeStyle='#ffffff48';ctx.lineWidth=.9;ctx.stroke();
}

function label(ctx,point,value,color,w) {
  ctx.font='600 12px system-ui';
  const x=Math.max(7,Math.min(w-ctx.measureText(value).width-8,point[0]+8));
  ctx.fillStyle='#0a1420ec';ctx.fillRect(x-4,point[1]-20,ctx.measureText(value).width+8,17);
  ctx.fillStyle=color;ctx.fillText(value,x,point[1]-8);
}

function kerrPoints(geodesic,sys,t) {
  if(!geodesic)return [zero];
  return [zero,...Array.from({length:sys.count},(_,i)=>{
    const start=-geodesic.cycle*i/sys.count, reference=geodesic.position(start);
    const q=L.TAU*i/sys.count-Math.atan2(reference[1],reference[0]);
    const [x,y,z]=geodesic.position(t+start);
    const radius=geodesic.r*sys.gravityRadius;
    return [radius*(x*Math.cos(q)-y*Math.sin(q)),radius*(x*Math.sin(q)+y*Math.cos(q)),radius*z];
  })];
}

function frame(p) {
  const {sys,kind,geodesic,driven}=state;
  if(mode==='gravity')return O.integrateFrame(sys,kind,p);
  if(mode==='kerr') {
    const elapsed=(geodesic?.cycle||0)*p;
    return {points:kerrPoints(geodesic,sys,elapsed),elapsed};
  }
  const rates=driven.settings, outer=Math.max(rates.a.z,rates.a.x);
  const duration=el('timescale').value==='orbit'&&outer?L.TAU/outer:rates.window;
  const elapsed=p*duration;
  return {points:[zero,...Array.from({length:sys.count},(_,i)=>O.drivenPoint(sys,rates,elapsed,i).orbit.p)],elapsed};
}

function trails(project,ctx,points,focus) {
  const {sys,orbit}=state;
  const total=points.length-1;
  const ids=focus>=0?[focus]:Array.from({length:total},(_,i)=>i);
  for(const i of ids) {
    const curve=[];
    for(let j=0;j<=96;j++) {
      const p=mode==='gravity'?O.integrateFrame(sys,state.kind,j/96).points[i+1]:frame(j/96).points[i+1];
      if(p)curve.push(project(p));
    }
    if(curve.length>1)path(ctx,curve,mode==='gravity'&&orbit.contact?'#edb48971':'#7ab3cd76',focus>=0?1.65:1);
  }
}

function render() {
  if(!state)return;
  const {ctx,w,h}=clip('orbit-scene'),{sys,kind,extent,geodesic,preset,bench,driven}=state;
  const current=frame(phase),centers=current.points;
  const focus=setting('focus'),selected=centers[focus+1];
  const compact=mode==='kerr'&&preset!=='formation';
  const sceneRadius=compact?(geodesic?.r||Number(preset))*sys.gravityRadius:mode==='gravity'?extent:sys.r+sys.bodyRadius;
  const focusRadius=compact?sys.gravityRadius*.3:sys.bodyRadius;
  const scale=Math.min(w,h)/(2.35*(focus>=0&&selected?3.1*focusRadius:sceneRadius));
  const project=camera.projector(w,h,scale,focus>=0&&selected?selected:zero);
  const bg=ctx.createRadialGradient(w*.42,h*.4,0,w*.42,h*.4,Math.max(w,h)*.74);
  bg.addColorStop(0,'#203952');bg.addColorStop(1,'#0a1321');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  for(const [axis,i] of [[[1,0,0],0],[[0,1,0],1],[[0,0,1],2]]) {
    const center=focus>=0&&selected?selected:zero, length=(focus>=0?focusRadius:sceneRadius)*.99;
    path(ctx,[project(O.add(center,O.scale(axis,-length))),project(O.add(center,O.scale(axis,length)))],['#b37f815c','#8bc7ad5c','#8fa5da70'][i]);
  }
  trails(project,ctx,centers,focus);
  hits=[];
  const draw=centers.map((center,i)=>({center,i,p:project(center)})).sort((a,b)=>a.p[2]-b.p[2]);
  for(const {center,i,p} of draw) {
    if(focus>=0&&i!==focus+1)continue;
    const modelRadius=i?focusRadius:compact?sys.gravityRadius*(1+Math.sqrt(1-(geodesic?.a||0)**2)):sys.primaryRadius;
    const size=Math.max(i?4:7,modelRadius*project.scale);
    if(i&&sys.level===7&&focus===i-1&&!compact) {
      ctx.beginPath();ctx.arc(p[0],p[1],size,0,L.TAU);
      ctx.fillStyle='#4d9eb719';ctx.fill();ctx.strokeStyle='#88c4dc8c';ctx.lineWidth=1;ctx.stroke();
    } else sphere(ctx,p,size,i?sys.level===7?'#b9e7fa':'#c6f5de':'#ffdf9e',i?'#275874':'#9d5a40');
    if(i)hits.push({part:i-1,p,r:Math.max(8,size)});
    if(focus===i-1&&i) {
      label(ctx,p,(sys.level===7?'Ring ':'Planet ')+i,'#deefff',w);
      if(sys.level===7&&!compact) {
        const actual=current.groups?.[i-1];
        const child=actual?actual.map(p=>p.map((value,j)=>value-center[j])):mode==='gravity'?O.integrateFrame(O.system(7),kind==='flat'?'flat':'wide',phase).points.slice(1):
          Array.from({length:7},(_,j)=>mode==='kerr'&&bench.child?O.scale(bench.child.position(current.elapsed+bench.child.cycle*j/7),sys.child.r):
            mode==='driven'?O.drivenPoint(sys,driven.settings,current.elapsed,i-1,j).internal.p:O.polar(sys.child.r,L.TAU*j/7));
        const maximum=Math.max(...child.map(O.norm));
        const visual=Math.min(1,sys.child.r*1.6/maximum);
        if(actual) {
          const samples=Array.from({length:72},(_,j)=>O.integrateFrame(sys,kind,j/71));
          for(let j=1;j<8;j++)path(ctx,samples.map(({points,groups})=>{
            const local=groups[i-1][j].map((value,k)=>value-points[i][k]);
            return project(O.add(center,O.scale(local,visual)));
          }),'#8ab8ce62',.8);
        }
        for(const [index,p] of child.entries()) {
          const q=project(O.add(center,O.scale(p,visual)));
          const primary=actual&&index===0;
          sphere(ctx,q,Math.max(3,(primary?sys.child.primaryRadius:sys.child.bodyRadius)*project.scale),primary?'#ffdf9e':'#def8ca',primary?'#9d5a40':'#46764d');
        }
      }
      if(mode==='driven') {
        const point=O.drivenPoint(sys,driven.settings,current.elapsed,i-1);
        const q=project(point.p);path(ctx,[p,q],'#ffe6b2b0');sphere(ctx,q,4,'#ffe8b6','#9d6f57');
      }
    }
  }
  if(mode==='gravity'&&focus<0) {
    const probes=O.probes(sys,centers,state.far,state.near);
    for(const [i,probe] of probes.entries()) {
      const p=project(probe.p);
      if(p[0]<12||p[0]>w-12||p[1]<20||p[1]>h-12)continue;
      sphere(ctx,p,3.7,tones[i],'#4d6473');
      label(ctx,p,['Surface clock','Nearby clock','Far clock'][i],tones[i],w);
    }
  }
  text('time',time(current.elapsed));
  if(mode==='gravity')text('geometry-note',kind==='nested'?'Every visible planet and central body follows the same coupled integration. Select an outer ring to open it.':
    sys.level===7&&focus>=0?'The inset uses an independently integrated seven-planet ring. Its scale is fitted to the parent ring.':
    'Saved positions from the first '+time(state.orbit.duration*sys.timeUnit)+'. Drag to rotate, scroll to zoom, or select a body to inspect it.');
  else if(mode==='kerr')text('geometry-note',compact?'Compact benchmark. Marker sizes are schematic. The full-size planets and rings do not fit on these tracks.':
    'Individual geodesics share one Kerr background. Any nodal precession is drawn at its physical rate.');
  else text('geometry-note','Driven paths use the requested two-axis rate ratio. The fast time window resolves the inner motion. Switch to Outer rotation to see the full formation turn.');
  renderReadings();renderTrace();
}

function descriptions(items) {
  el('readings').replaceChildren(...items.flatMap(([name,value])=>{
    const term=document.createElement('dt'),reading=document.createElement('dd');term.textContent=name;reading.textContent=value;
    return [term,reading];
  }));
}

function renderReadings() {
  const {sys,orbit,kind,gravity,farResolved,bench,geodesic,preset,driven,combination,tide,baselineNear}=state;
  const status=el('status');
  if(mode==='gravity') {
    text('scene-note',kind==='nested'?'12 ring centers and 84 planets around one primary':sys.count+(sys.level===7?' rings':' planets')+' under mutual gravity');
    status.textContent=orbit.contact?'Contact in the integration':'No contact during the integration';
    status.dataset.passed=String(!orbit.contact);
    const index=Math.round(phase*(orbit.frames.length-1));
    const metrics=gravity.map(channel=>[channel.name,lag(channel.values?channel.values[index]:channel.mean)]);
    metrics.push(['Nearby swing / one-plane control',lag(gravity[1].span)+' / '+lag(baselineNear)],
      ['Closest surface gap during the run',orbit.contact?'Reached contact':length(orbit.gap*sys.r)],['Largest radial excursion',pct(orbit.radial)]);
    if(kind==='nested')metrics.push(['Largest inner neighbor spacing change',pct(orbit.drift)],['Coupled integration',number(orbit.orbits)+' inner periods']);
    if(tide!==null)metrics.push(['External tide / inner central pull · preview bound',pct(tide)]);
    descriptions(metrics);
    text('reading-note','Clocks use weak-field potential. The one-plane comparison uses the same distance and time window. '+(farResolved?'':'The far clock uses the steady monopole. ')+
      (kind==='nested'?'The coupled run spans a small fraction of the outer orbit.':sys.level===7?'The outer run treats each ring as one body. The tide bound estimates the effect of its surroundings.':''));
    return;
  }
  if(mode==='kerr') {
    text('scene-note',preset==='formation'?'Kerr spin benchmark at the existing orbital radius':'Exact Kerr test orbit at '+preset+' GM/c²');
    status.textContent=geodesic?(geodesic.stable?'Radially stable individual test orbit':'Radially unstable individual test orbit'):'No bound prograde solution at this radius';
    status.dataset.passed=String(geodesic?.stable===true);
    const metrics=[['Radii in the original formation',number(sys.r/sys.gravityRadius)+' GM/c²'],
      ['Central surface / gravitational radius',number(sys.primaryRadius/sys.gravityRadius)+' GM/c²']];
    if(geodesic)metrics.push(['Polar cycle',time(geodesic.cycle)],['Nodal precession',geodesic.nodalFrequency?time(1/Math.abs(geodesic.nodalFrequency)):'Zero'],
      ['Orbit rider’s mean lag',lag(3600*geodesic.meanLoss)],['Radial stability coefficient',number(geodesic.radial)]);
    if(bench.child)metrics.push(['Nested seven-planet track',bench.child.stable?'Radially stable test orbit':'Radially unstable test orbit'],
      ['Nested nodal precession',bench.child.nodalFrequency?time(1/Math.abs(bench.child.nodalFrequency)):'Zero']);
    descriptions(metrics);
    text('reading-note','The stability result is for a single test orbit in a specified Kerr metric. The formation’s mutual interactions are measured in the Newtonian runs.');
    return;
  }
  text('scene-note',sys.level===7?'Outer paths, inner planet orbits, and planet-surface rotation':'Dual-axis planetary paths and surface rotation');
  status.textContent='Driven motion · external support';status.dataset.passed='false';
  const s=driven.settings;
  const nested=O.velocities(combination[0],combination[1],1);
  descriptions([['Outer / inner speed bounds',pct(s.first)+' / '+pct(s.second)+' of c'],['Fastest angular rate / 2π',hz(s.fastest)],
    ['Peak actual rider speed',pct(driven.maxBeta)+' of c'],['Rider lag · mean',lag(driven.mean)],['Rider lag · peak to peak',lag(driven.span)],
    ['Dominant rider modulation',hz(driven.f)],['Aligned / perpendicular local boosts',pct(nested)+' / '+pct(O.velocities(combination[0],combination[1],0))+' of c'],
    ['Dipole drive → clock harmonic',hz(driven.magnetHz)+' → '+hz(2*driven.magnetHz)],
    ['Dipole clock swing at '+setting('dipole-probe')+' m',driven.retarded?'Retarded field required':lag(driven.magneticSpan)]]);
  text('reading-note',(s.cut<1?'The requested speeds were scaled together so the coordinate path stays subluminal. ':'')+
    'The rider uses the prescribed velocities. Computing the stationary clocks’ gravity during this drive requires the support forces and electromagnetic stress–energy.');
}

function renderTrace() {
  if(!state)return;
  const {ctx,w,h}=clip('orbit-trace'), {gravity,driven,geodesic,orbit,sys}=state;
  const rows=mode==='gravity'?gravity.map((entry,i)=>({...entry,color:tones[i],sub:entry.span===null?'Steady field only':lag(entry.span)+' swing'})):
    mode==='kerr'?[{name:'Orbit-averaged proper-time lag',values:geodesic?[3600*geodesic.meanLoss,3600*geodesic.meanLoss]:null,mean:geodesic?3600*geodesic.meanLoss:0,color:tones[0],sub:geodesic?lag(3600*geodesic.meanLoss):'No bound orbit'}]:
    [{name:'Rider’s motion-induced lag',values:driven.motion,mean:driven.mean,color:tones[0],sub:lag(driven.span)+' swing'},
      {name:'Dipole clock · magnetic contribution',values:driven.retarded?null:driven.magnetHz>0?driven.magnetic:driven.magnetic.slice(0,1),
        mean:driven.magnetic.length?mean(driven.magnetic):0,color:tones[2],sub:driven.retarded?'Retarded field required':lag(driven.magneticSpan)+' swing'}];
  const unit=h*.38,half=w*.42/unit,project=traceCamera.projector(w,h,unit);
  for(const [index,row] of rows.entries()) {
    const offset=(rows.length-1)/2-index,y=offset*.34,z=offset*.58;
    const pos=(u,v=0)=>project([(2*u-1)*half,y,z+v]);
    const top=pos(0,.21),right=pos(1,.21);
    path(ctx,[pos(0),pos(1)],'#466581');
    path(ctx,[pos(0,-.19),pos(0,.19),pos(1,.19),pos(1,-.19)],'#3b52678f');
    path(ctx,[pos(phase,-.19),pos(phase,.19)],'#bebfe28f');
    if(row.values) {
      const shift=row.values.map(v=>v-row.mean), height=Math.max(...shift.map(Math.abs));
      if(height&&row.values.length>1)path(ctx,shift.map((v,i)=>pos(i/(shift.length-1),.18*v/height)),row.color,1.65);
    }
    ctx.font='600 12px system-ui';ctx.fillStyle=row.color;ctx.fillText(row.name,Math.max(8,top[0]),Math.max(15,top[1]-6));
    ctx.textAlign='right';ctx.fillText(row.sub,Math.min(w-8,right[0]),Math.max(15,right[1]-6));ctx.textAlign='left';
  }
  text('trace-note',mode==='gravity'?'Variation around each mean over the saved '+time(orbit.duration*sys.timeUnit)+' preview.':
    mode==='kerr'?'The exact mean is integrated over a polar cycle. The line marks that mean.':
    'The rider spans '+time(driven.settings.window)+' of physical time. The dipole trace uses one precession cycle and its own vertical scale.');
}

function fillTable() {
  const {sys,kind,scan,combination,driven}=state,table=el('results');
  if(mode!=='driven') {
    text('result-title','Formation tests');
    text('result-note','The full runs continue beyond the 3D preview. The coarse and fine integrations use 96 and 192 steps per shortest initial orbit.');
    table.innerHTML='<thead><tr><th>Formation</th><th>Layout</th><th>Outcome</th><th>Periods tested</th><th>Closest gap</th><th>Radial excursion</th><th>Refinement</th></tr></thead><tbody></tbody>';
    for(const count of [6,7,12])for(const layout of ['flat','tilted','wide']) {
      const r=integratedOrbits[count+'-'+layout], system=O.system(count);
      const row=table.tBodies[0].insertRow();row.dataset.current=String(sys.count===count&&kind===layout);
      const cells=[count+(count===12?' rings':' planets'),{flat:'One plane',tilted:'Inclined, equal radii',wide:'Inclined, staggered radii'}[layout],
        r.contact?'Contact':'Clear over run',number(r.orbits)+' outer',r.contact?'Reached contact':length(r.gap*system.r),pct(r.radial),
        r.contact!==r.coarseContact?'Outcome changes':Math.abs(r.orbits-r.coarseOrbits)>.15?'Outcome agrees, contact time shifts':'Outcome agrees'];
      for(const value of cells)row.insertCell().textContent=value;
    }
    const joint=integratedOrbits['12-nested'],row=table.tBodies[0].insertRow();
    row.dataset.current=String(kind==='nested');
    for(const value of ['97 bodies','12 tilted rings + planets',joint.contact?'Contact':'Clear over run',number(joint.orbits)+' inner',
      joint.contact?'Reached contact':length(joint.gap*O.system(12).r),pct(joint.radial),
      joint.contact===joint.coarseContact?'Outcome agrees':'Outcome changes'])row.insertCell().textContent=value;
    return;
  }
  text('result-title','Axis and frequency sweeps');
  const strongest=scan.reduce((best,next)=>next.run.slope>best.run.slope?next:best,scan[0]);
  text('result-note','Fastest change in rider lag among the sampled settings: '+number(strongest.ratio)+' tilt/main rate ratio, '+
    (strongest.swapped?'speed budgets swapped.':'speed budgets as entered.')+' A large slope requires both frequency and amplitude.');
  table.innerHTML='<thead><tr><th>Speed budgets</th><th>Tilt / main rate</th><th>Rider peak speed</th><th>Dominant clock line</th><th>Lag swing</th><th>RMS change per physical second</th></tr></thead><tbody></tbody>';
  for(const entry of scan) {
    const row=table.tBodies[0].insertRow();row.dataset.current=String(!entry.swapped&&entry.ratio===combination[2]);
    for(const value of [entry.swapped?'Swapped':'As entered',number(entry.ratio),pct(entry.run.maxBeta)+' of c',hz(entry.run.f),lag(entry.run.span),lag(entry.run.slope)+' per s'])row.insertCell().textContent=value;
  }
  const extra=document.createElement('caption');
  const dipoles=ratios.map(ratio=>{
    const frequency=driven.magnetHz/combination[3]*ratio;
    const valid=L.TAU*frequency*setting('dipole-probe')/L.C<=.15;
    return number(ratio)+'× → '+hz(2*frequency)+(valid?'':' (retarded model required)');
  });
  extra.textContent='Dipole drive sweep, independent of the rider’s velocity spectrum. Clock harmonic by drive ratio · '+dipoles.join(' · ');
  table.prepend(extra);
}

const camera=labCamera.make(el('orbit-scene'),{yaw:.36,tilt:.68,zoom:1,panX:0,panY:0},render,point=>{
  const hit=hits.find(({p,r})=>Math.hypot(p[0]-point[0],p[1]-point[1])<=r);
  if(hit){el('focus').value=String(hit.part);camera.reset();render();}
});
const traceCamera=labCamera.make(el('orbit-trace'),{yaw:.06,tilt:1.21,zoom:1,panX:0,panY:0},renderTrace);

function pause() {
  if(animation!==null)cancelAnimationFrame(animation);
  animation=null;last=0;text('play','Play');
}

function tick(now) {
  if(!last)last=now;
  if(now-last>55) {
    phase=(phase+(now-last)/12000)%1;
    last=now;el('phase').value=Math.round(phase*1000);render();
  }
  animation=requestAnimationFrame(tick);
}

el('play').onclick=()=>{if(animation!==null)pause();else{text('play','Pause');animation=requestAnimationFrame(tick);}};
el('phase').oninput=()=>{pause();phase=setting('phase')/1000;render();};
el('fit').onclick=()=>{el('focus').value='-1';camera.reset();render();};
el('trace-fit').onclick=()=>{traceCamera.reset();renderTrace();};
el('focus').onchange=()=>{camera.reset();render();};
el('timescale').onchange=render;
el('system').onchange=()=>{phase=0;pause();camera.reset();el('phase').value=0;setup();};
for(const id of ['layout','distance','spin','inclination','kerr-radius','outer','inner','axis-ratio','drive-ratio','frequency-ref','dipole-probe'])el(id).onchange=setup;
for(const button of document.querySelectorAll('[data-mode]'))button.onclick=()=>{
  mode=button.dataset.mode;
  for(const item of document.querySelectorAll('[data-mode]'))item.ariaPressed=String(item===button);
  phase=0;el('phase').value=0;pause();camera.reset();setup();
};
el('swap').onclick=()=>{const tmp=el('outer').value;el('outer').value=el('inner').value;el('inner').value=tmp;setup();};
el('invert').onclick=()=>{el('drive-ratio').value=String(1/setting('drive-ratio'));setup();};
window.addEventListener('resize',render);
setup();

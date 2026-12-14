'use strict';

const E=levelEight,L=fieldLab,O=orbitLab,D=clockDesigns;
const el=id=>document.getElementById(id);
const zero=[0,0,0];
const names=['','One chamber','Eight-chamber cube','48-chamber network','Planet lattice','Binary','Seven-planet ring','Twelve-ring formation','Black-hole formation'];
const layouts={baseline:'Baseline layout',compact:'Closer / denser layout',wide:'Wider layout'};
const chosen=Array(9).fill('auto');
const formatting=new Intl.NumberFormat(undefined,{maximumSignificantDigits:5});
let data,embedding,cavity,tuning,phase=0,animation=null,last=0,checkKey='',savedCheck=null,hits=[],tuneKey,trace;
let inspection,cluster,clusterInputs,alternates,alternativeKey;

const number=x=>x!==0&&Math.abs(x)<1e-4?x.toExponential(3):formatting.format(x);
const pct=x=>number(100*x)+'%';
const get=(id,otherwise,lo=0,hi=Infinity)=>{
  const value=el(id).valueAsNumber;
  return Math.max(lo,Math.min(hi,Number.isFinite(value)?value:otherwise));
};
const text=(id,value)=>{el(id).textContent=value;};

function units(value,hour=false) {
  if(value===null)return '—';
  if(value===0)return hour?'0 s/h':'0 s';
  const scales=hour?[[1,'s'],[.001,'ms'],[1e-6,'µs'],[1e-9,'ns'],[1e-12,'ps'],[1e-15,'fs'],[1e-18,'as']]:
    [[3600,'h'],[60,'min'],[1,'s'],[.001,'ms'],[1e-6,'µs'],[1e-9,'ns'],[1e-12,'ps'],[1e-15,'fs'],[1e-18,'as']];
  for(const [scale,name] of scales)if(Math.abs(value)>=scale)return number(value/scale)+' '+name+(hour?'/h':'');
  return value.toExponential(3)+(hour?' s/h':' s');
}

function rate(loss) {
  if(loss===null)return '—';
  if(Math.abs(loss)<1e-7&&loss!==0)return '1 '+(loss>=0?'−':'+')+' '+Math.abs(loss).toExponential(4);
  return (1-loss).toFixed(10).replace(/0+$/,'').replace(/\.$/,'');
}

function length(r) {
  if(r>=D.PC)return number(r/D.PC)+' pc';
  if(r>=E.AU)return number(r/E.AU)+' AU';
  return r>=1000?number(r/1000)+' km':number(r)+' m';
}

const scope=()=>el('inspection-level').value;
const usesHole=()=>scope()==='hole';
const plainLevel=()=>Number(scope());

function readData() {
  return E.setup({mass:get('mass',10,.001,100)*1e9,spin:get('spin',.6,0,.998),inclination:get('inclination',12,0,45),
    limit:Number(el('limit').value),margin:get('margin',1,1,5),hover:get('hover',2.2,2.02,20),
    near:get('near',.5,.001,1e5),far:get('far',365.25,.01,3.6525e10),rider:get('speed',0,0,75)/100});
}

function physicsKey(s) {return [s.mass,s.spin,s.inclination,s.limit,s.margin,s.rider].join('/');}

function update() {
  data=readData();
  const key=physicsKey(data);
  if(checkKey!==key) {
    checkKey=key;
    const match=data.mass===1e10&&data.spin===.6&&data.inclination===12&&data.margin===1&&data.rider===0&&levelEightChecks.find(item=>item.limit===data.limit);
    savedCheck=match?match.result:null;
  }
  const galactic=el('galaxy').checked,placement=el('placement').value;
  embedding=E.embedded(data,placement,data.rider,galactic);
  cavity=placement==='cavity'?embedding:E.embedded(data,'cavity',data.rider,galactic);
  text('speed-display',data.rider?pct(data.rider)+' of c':'Baseline');
  if(!el('focus').dataset.ready) {
    el('focus').replaceChildren(new Option('Whole formation','-1'),...Array.from({length:12},(_,i)=>new Option('Level 7 formation '+(i+1),i)));
    el('focus').dataset.ready='true';
  }
  updateExperiments();
  updateLedger();updateTuning();
  if(usesHole()){updateTide();sampleTrace();}
  render();
}

function updateExperiments() {
  const level=plainLevel(),layout=el('inspection-layout'), layoutValue=layout.value;
  const canAlternate=level===6||level===7;
  layout.querySelector('option[value=alternate]').disabled=!canAlternate;
  if(!canAlternate&&layoutValue==='alternate')layout.value='baseline';
  el('inspection-layout-label').hidden=!level;
  el('original-choice').hidden=level!==1;
  el('dipole-choice').hidden=level>3||!level;
  el('level-links').hidden=!level;
  for(const id of ['bh-controls','bh-scene','bh-trace','bh-assumptions'])el(id).hidden=!usesHole();
  text('galaxy-label',usesHole()?'Include modeled galactic background':'Include background in the Earth comparison');
  const beta=data.rider;
  const budget=Number(el('alternate-tide').value), compactCore=el('alternate-core').value==='compact';
  const key=[beta,budget,compactCore,el('placement').value].join('/');
  if(key!==alternativeKey){
    const planet=embedding.ledger.find(entry=>entry.name.startsWith('4')).total;
    alternates=D.alternatives(beta,budget,planet,compactCore);
    alternativeKey=key;
  }
  const alternate=layout.value==='alternate'?alternates[level-6]?.alternate:undefined;
  inspection=level?E.inspection(level,beta,alternate?'baseline':layout.value,data.far,el('original-chamber').checked,get('dipole',1,0,1000),alternate):null;
  if(level)el('level-view').href='index.html?level='+level+(level===1&&el('original-chamber').checked?'&original=1':'');
  clusterInputs={suns:get('cluster-mass',1e12,1,1e14),radius:D.PC*get('cluster-radius',15000,1e-8,1e9),
    hole:get('cluster-inner',1,.01,30)/100,unit:Number(el('cluster-unit').value),beta};
  cluster=D.cluster(clusterInputs);
  showAlternates();showCluster();
}

function referenceLoss() {
  const selected=el('reference').value;
  if(selected==='earth')return embedding.normalEarth;
  if(selected!=='far')return 0;
  return usesHole()?embedding.far:scope()==='cluster'&&cluster.valid?cluster.loss(clusterFar()):inspection?.clocks[2].loss??0;
}

function compared(loss) {
  if(loss===null)return null;
  const reference=referenceLoss();
  return (loss-reference)/(1-reference);
}

function cell(row,value) {row.insertCell().textContent=value;}

function blackHoleClocks(t) {
  const current=E.readings(data,t);
  const galactic=el('galaxy').checked;
  const background=galactic?E.galaxy(0).potential:0;
  const absolute=x=>x===null?null:E.join(x,background);
  return [
    ['Clock embedded in a planet',embedding.total,'Follows the location and layers selected below.'],
    ['Free probe near the stability boundary',absolute(current.edge),'Small Kerr probe at 1.05 times the marginal stability radius.'],
    ['Standing on the Level 7 core',absolute(current.core),'Core surface carried through the Level 8 orbit.'],
    ['Clock hovering beside the black hole',absolute(current.hover),'Supported at '+number(data.hover)+' GM/c². The horizon has no stationary clock.'],
    ['Level 8 formation center',absolute(current.formation),'Bulk clock on its inclined free orbit.'],
    ['Nested Level 6 central body',absolute(current.ring),'Surface of a seven-planet ring’s core inside a Level 7 formation.'],
    ['Driven rider within a formation',absolute(current.rider),'Selected local speed applied on top of the orbit and local well.'],
    ['Free probe at 8 GM/c²',absolute(current.probe8),'Independent compact test orbit.'],
    ['Nearby held clock',absolute(current.nearby),'Fixed in space. The passing formations produce a small changing contribution.'],
    ['Level 8 far clock',embedding.far,'At rest '+number(data.farDistance/L.LIGHT_DAY)+' light-days from the hole.'],
    ['Earth center · Earth’s gravity alone',embedding.earth.loss,'Radial density from the Preliminary Reference Earth Model.'],
    ['Ordinary Earth center · orbiting the Sun',embedding.normalEarth,galactic?'Includes Earth’s solar motion and the modeled galaxy.':'Includes the Sun and Earth’s orbital speed.'],
    ['White dwarf surface',current.whiteDwarf,'Isolated 0.6-solar-mass example with a 9,000 km radius.'],
    ['Neutron-star surface',current.neutron,'Isolated 1.4-solar-mass example with a 12 km radius.'],
  ];
}

function clusterFar() {return Math.max(data.far*L.LIGHT_DAY,1.05*clusterInputs.radius);}

function inspectedClocks() {
  const level=plainLevel();
  if(scope()==='cluster') {
    if(!cluster.valid)return [['Radial-stability screen',null,'Choose a larger outer radius or smaller total mass.']];
    const chamber=E.inspection(1,data.rider,'baseline',data.far,true,1).clocks[0].loss;
    const center=E.join(cluster.atCenter,chamber);
    const edge=cluster.outer;
    return [
      ['Original chamber at the center',center,'The local chamber plus the gravitational well of the surrounding cluster.'],
      ['Held at the cluster’s outer edge',edge,length(clusterInputs.radius)+' from center.'],
      ['Far held clock',cluster.loss(clusterFar()),length(clusterFar())+' from center.'],
      ['Circular clock at the outer edge',E.join(edge,L.deficit(cluster.betaOuter)),pct(cluster.betaOuter)+' of c in local free orbit.'],
      ['Driven clock in the chamber',E.join(center,L.deficit(data.rider)),'Selected speed relative to the local center clock.'],
      ['Original chamber on its own',chamber,'Local gravity and ideal 1 T dipole.'],
    ];
  }
  if(!inspection)return [['Layout has overlapping chamber envelopes',null,'Choose a layout with clearance.']];
  const {c,clocks,held,exterior,far}=inspection;
  const info=item=>item.magnetic?' Gravity '+units(item.gravity*3600,true)+'. Dipole '+units(item.magnetic*3600,true)+'.':'';
  const alternate=el('inspection-layout').value==='alternate'?alternates[level-6]:null;
  const planet=embedding.ledger.find(entry=>entry.name.startsWith(String(level)))?.total;
  const items=[
    [held,clocks[0].loss,(level===1?'Chamber mass '+number(c.mass)+' kg.':'Held in this level’s frame.')+info(clocks[0])],
    ['Nearby held clock',clocks[1].loss,length(exterior)+' from center.'+info(clocks[1])],
    ['Far held clock',clocks[2].loss,length(far)+' from center. Exterior mass monopole.'],
    ['Driven clock near the exterior',clocks[3].loss,'Local motion contributes '+units(clocks[3].motion*3600,true)+'.'],
  ];
  if(level>=4)items.push([alternate?'Clock carried inside a planet':'Baseline clock carried inside a planet',alternate?.planet??planet,
    'Follows the position selected in the clock ledger.']);
  if(alternate?.center!=null)items.push(['Held at the alternate core center',alternate.center,'Dense-core model. '+(alternate.pass?'The finite spacing tests passed.':'The selected system did not pass the finite spacing tests.')]);
  return items;
}

function showClocks(t) {
  const over=Number(el('duration').value), level=plainLevel();
  const items=usesHole()?blackHoleClocks(t):inspectedClocks();
  text('clocks-title',usesHole()?'Level 8 · Black-hole comparison':scope()==='cluster'?'Level 8 · Hollow cluster readings':'Level '+level+' · '+names[level]+' readings');
  if(!el('featured').children.length)for(let i=0;i<3;i++) {
    const card=document.createElement('article');card.className='featured';
    card.innerHTML='<h3></h3><strong></strong><small></small>';el('featured').append(card);
  }
  for(const [i,card] of [...el('featured').children].entries()) {
    card.hidden=i>=items.length;
    if(card.hidden)continue;
    const [name,loss]=items[i], d=compared(loss);
    card.querySelector('h3').textContent=name;
    card.querySelector('strong').textContent=d===null?'—':units(over*d);
    card.querySelector('small').textContent=rate(d)+' seconds elapsed per reference second';
  }
  const tbody=el('clocks');
  if(tbody.rows.length!==items.length){
    tbody.replaceChildren();
    for(let i=0;i<items.length;i++) {
      const tr=tbody.insertRow();tr.dataset.primary=String(i<3);for(let j=0;j<4;j++)tr.insertCell();
    }
  }
  for(const [i,[name,loss,note]] of items.entries()) {
    const d=compared(loss),row=tbody.rows[i];
    for(const [j,value] of [name,rate(d),d===null?'—':units(d*over),note].entries())row.cells[j].textContent=value;
  }
  text('clock-context',(usesHole()?'Flights and held clocks use the selected Kerr system.':level?'These clocks include this level’s own sources.':'The cluster is the only external well in this view.')+' Negative lag means the clock gains time against the reference.');
}

function updateLedger() {
  const rows=el('ledger');rows.replaceChildren();
  const reference=referenceLoss();
  const entries=usesHole()?embedding.ledger:embedding.ledger.slice(0,embedding.ledger.findIndex(entry=>entry.name.startsWith('8')));
  for(const entry of entries) {
    const row=rows.insertRow();row.dataset.branch=String(entry.name.startsWith('5'));
    row.dataset.selected=String(entry.name.startsWith(scope()+' ·'));
    const quantity=entry.increment===null?null:3600*entry.increment/(1-reference);
    for(const value of [entry.name,units(quantity,true),units(3600*compared(entry.total),true),entry.note])cell(row,value);
  }
  if(scope()==='cluster'&&cluster.valid){
    const initial=entries.at(-1).total;
    const fits=cluster.inner>data.child.extent&&clusterInputs.suns*E.SUN>100*data.child.mass;
    if(fits){
      const row=rows.insertRow();
      for(const value of ['8 · Hollow cluster',units(3600*(1-initial)*cluster.atCenter/(1-reference),true),
        units(3600*compared(E.join(initial,cluster.atCenter)),true),'The Level 7 formation fits inside the cavity as a low-mass probe.'])cell(row,value);
    }
  }
  text('ledger-context',usesHole()?'Follow the same planet clock through the original hierarchy into the Kerr orbit.':
    'Follow one planet clock through the baseline hierarchy. The upper readings use the selected level and layout.');
  const center=embedding.earth.loss, surface=L.earthLag/3600;
  const hollow=E.tuning(data,4,data.rider,'baseline','held').loss;
  text('earth-comparison','Earth’s own field contributes '+units(3600*center,true)+' of lag at Earth’s center and '+units(3600*surface,true)+
    ' at its surface. The isolated engineered planet’s cavity yields '+units(3600*hollow,true)+'. In the ordinary Earth example the Sun and Earth’s orbit add '+
    units(3600*embedding.solar,true)+(el('galaxy').checked?', and the modeled galaxy and solar-system motion through it add '+units(3600*embedding.galacticEarth,true):'')+'.');
  const cutoff=usesHole()?entry=>entry.ledger.at(-1).total:entry=>entry.ledger.find(row=>row.name.startsWith('7')).total;
  const change=3600*(cutoff(embedding)-cutoff(cavity))/(1-reference);
  text('placement-comparison',el('placement').value==='cavity'?'The cavity clock is held at the center of the engineered planet.':
    'Through Level '+(usesHole()?'8':'7')+', the selected clock '+(change>0?'loses ':'gains ')+units(Math.abs(change),true)+' relative to the cavity clock.');
}

function updateTuning() {
  const role=el('role').value;
  const levels=usesHole()?8:7;
  const original=el('original-chamber').checked;
  const key=[physicsKey(data),role,data.nearDistance,levels,original].join('/');
  if(tuneKey!==key) {
    tuning=Array.from({length:levels},(_,i)=>Object.fromEntries(Object.keys(layouts).map(preset=>[preset,E.tuning(data,i+1,data.rider,preset,role,original)])));
    tuneKey=key;
  }
  const rows=el('tuning');rows.replaceChildren();
  const score=entry=>entry.contribution??entry.loss;
  const movingFactor=role==='driven'?1-L.deficit(data.rider):1;
  for(const [i,items] of tuning.entries()) {
    const failed=i===7&&data.margin===1&&savedCheck&&!E.retained(savedCheck);
    const best=Object.entries(items).filter(([layout,entry])=>entry&&(layout!=='compact'||!failed)).sort((a,b)=>score(b[1])-score(a[1]))[0];
    const row=rows.insertRow();
    const inspect=document.createElement('button');inspect.type='button';inspect.dataset.inspect=i===7?'hole':i+1;
    inspect.textContent=(i+1)+' · '+names[i+1];row.insertCell().append(inspect);
    const select=document.createElement('select');select.dataset.level=i+1;
    select.setAttribute('aria-label','Arrangement for Level '+(i+1));
    select.append(new Option('Best modeled','auto'),...Object.entries(layouts).map(([key,label])=>new Option(label,key)));
    select.value=chosen[i+1];row.insertCell().append(select);
    const current=chosen[i+1]==='auto'?best?.[1]:items[chosen[i+1]];
    inspect.dataset.layout=chosen[i+1]==='auto'?best?.[0]??'baseline':chosen[i+1];
    cell(row,current?units(3600*current.loss,true):'—');
    const value=best?units(3600*best[1].loss,true):'—';
    cell(row,best?value+' · '+layouts[best[0]]:value);row.lastChild.className='best';
    const change=current&&items.baseline?3600*movingFactor*(score(current)-score(items.baseline)):null;
    cell(row,(change>0?'+':'')+units(change,true));
    cell(row,chosen[i+1]==='compact'&&failed?current.note+'. Failed the finite spacing check.':current?.note||'A free stable orbit is unresolved at this scale.');
  }
  if(!usesHole()){
    const row=rows.insertRow(), inspect=document.createElement('button');
    inspect.type='button';inspect.dataset.inspect='cluster';inspect.textContent='8 · Hollow cluster';row.insertCell().append(inspect);
    const loss=cluster.valid?(role==='near'?cluster.outer:role==='free'?E.join(cluster.outer,L.deficit(cluster.betaOuter)):
      role==='driven'?E.join(cluster.atCenter,L.deficit(data.rider)):cluster.atCenter):null;
    for(const value of ['Cluster controls',loss===null?'—':units(3600*loss,true),'—','—',role==='near'?'Held at outer edge':role==='free'?'Circular orbit at outer edge':'Clock in the cavity'])cell(row,value);
  }
  text('tune-note',usesHole()?'The table uses a reference at infinity. A Level 8 candidate that failed the finite spacing check is excluded from the best result.':
    'Use a level button to open its readings. The table ranks the selected kind of clock against a reference at infinity. The alternate systems below include separate spacing tests.');
}

function showAlternates() {
  const rows=el('alternates');rows.replaceChildren();
  for(const design of alternates) {
    const {level,base,alternate,baseSurface,surface,center,basePlanet,planet,own,nested,pass}=design;
    const row=rows.insertRow();
    for(const value of ['Level '+level+' baseline',length(base.r),units(basePlanet*3600,true),units(baseSurface*3600,true),'—','—'])cell(row,value);
    const comparedRow=rows.insertRow();comparedRow.dataset.selected='true';
    const inspect=document.createElement('button');inspect.type='button';inspect.dataset.inspect=level;inspect.dataset.layout='alternate';
    inspect.textContent='Read alternate '+level;comparedRow.insertCell().append(inspect);
    const check=level===6?(pass?'Kept spacing · ':'Failed · ')+pct(own.fine.drift)+' drift':nested?
      pct(own.fine.drift)+' outer · '+pct(nested.fine.drift)+' nested drift':'No passing nested configuration found';
    for(const value of [length(alternate.r)+' · '+pct(alternate.tide)+' tide',units(planet*3600,true),units(surface*3600,true),units(center===null?null:center*3600,true),
      check])cell(comparedRow,value);
  }
  text('alternate-note','Rates use a reference at infinity. The core-center estimates use polytropic density profiles. Point-mass checks allow 2% spacing drift over 24 periods at two resolutions. Level 7 also tests one perturbed Level 6 ring in the outer system’s time-dependent field, using a discrete radius sweep.');
}

function showCluster() {
  const {valid,u,source}=cluster;
  const entries=[['Outer compactness 2GM/(Rc²)',number(u)],['Inner edge',length(cluster.inner)]];
  if(valid){
    entries.push(['Held chamber lag',units(cluster.atCenter*3600,true)],['Held outer edge lag',units(cluster.outer*3600,true)],
      ['Far clock at 10 × radius',units(cluster.far*3600,true)],['Outer circular speed',pct(cluster.betaOuter)+' of c'],
      ['Typical spacing at the inner edge',length(cluster.spacing)],['Diameter of one module',length(2*source.extent)],
      ['Estimated encounters per inner-edge circuit',number(cluster.pathsPerLap)]);
  }
  el('cluster-stats').replaceChildren(...entries.flatMap(([name,value])=>{
    const term=document.createElement('dt'),description=document.createElement('dd');term.textContent=name;description.textContent=value;return [term,description];
  }));
  let finding='Radius is inside the conservative radial-stability screen. Increase the radius for a supported circular comparison.';
  if(valid)finding=cluster.fill>D.closePacking?'The requested modules exceed close packing at the inner edge. The strong clock result belongs to the ideal continuum.':
    cluster.pathsPerLap>=1?'The phase-mixed encounter estimate exceeds one per inner-edge circuit. Finite modules would interfere with the collisionless support.':
    'Individual circular test orbits pass the radial screen. Finite modules clear the packing check, with '+number(cluster.pathsPerLap)+' estimated geometric encounters per circuit at the inner edge.';
  text('cluster-note',finding);
  const flat=D.polygon(data.rider);
  text('polygon-note','Twelve Level 7 formations alone in a flat ring at '+length(flat.r)+' would give a held center lag of '+units(flat.loss*3600,true)+'. The equal-mass ring is linearly unstable.');
  renderCluster();
}

function updateTide() {
  const status=el('check-status'), list=el('system-readout');
  const earthSurfaceLoss=L.earthLag/3600;
  const earthEquivalent=2*data.rg/(earthSurfaceLoss*(2-earthSurfaceLoss));
  const dataRows=[['Orbital radius',length(data.radius)],['Gravitational radii',number(data.x)+' GM/c²'],
    ['Orbit cycle',number(data.geodesic.cycle/E.YEAR)+' years'],['Natural nodal precession',Number.isFinite(data.nodal)?number(data.nodal/E.YEAR)+' years / turn':'Zero'],
    ['Hill radius · Newtonian scale',length(data.hill)],['Static probe acceleration',number(data.hoverAcceleration)+' m/s²'],
    ['Earth-surface lag from hole alone',number(earthEquivalent/(L.C*E.YEAR))+' light-years away']];
  if(savedCheck) {
    const pass=E.retained(savedCheck);
    status.dataset.state=pass?'pass':'fail';
    status.textContent=pass?'Kept its spacing in the finite tide check':'The inner formation lost its spacing';
    dataRows.push(['Maximum neighbor drift',pct(savedCheck.fine.worstSpacing)],['Refined vs. coarse drift',pct(savedCheck.fine.worstSpacing)+' / '+pct(savedCheck.coarse.worstSpacing)],
      ['Duration tested',number(savedCheck.fine.innerCycles)+' inner / '+number(savedCheck.fine.outerCycles)+' outer cycles']);
  } else {status.dataset.state='';status.textContent='Selected radius has no completed tide check.';}
  list.replaceChildren(...dataRows.flatMap(([k,v])=>{
    const a=document.createElement('dt'),b=document.createElement('dd');a.textContent=k;b.textContent=v;return [a,b];
  }));
  const rows=el('sweep');rows.replaceChildren(...levelEightChecks.map(entry=>{
    const row=document.createElement('tr');
    const head=row.insertCell(),button=document.createElement('button');button.type='button';button.dataset.limit=entry.limit;
    button.textContent=pct(entry.limit)+' · '+units(entry.lag*3600,true);head.append(button);
    cell(row,pct(entry.result.fine.worstSpacing));cell(row,E.retained(entry.result)?'Yes, in the run':'No');return row;
  }));
}

function clip(id) {
  const canvas=el(id),w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(2,devicePixelRatio||1);
  if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);}
  const ctx=canvas.getContext('2d');ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);return {ctx,w,h};
}

function renderCluster() {
  if(!cluster)return;
  const {ctx,w,h}=clip('cluster-scene');
  const project=clusterCamera.projector(w,h,Math.min(w,h)*.42);
  const inner=clusterInputs.hole, tracks=[];
  for(let ring=0;ring<10;ring++){
    const r=inner+(1-inner)*(ring+1)/10;
    const tilt=.27+ring*.64, bearing=ring*2.399963;
    const path=Array.from({length:65},(_,i)=>{
      const a=i*L.TAU/64,x=r*Math.cos(a),y=r*Math.sin(a)*Math.cos(tilt);
      return project([x*Math.cos(bearing)-y*Math.sin(bearing),x*Math.sin(bearing)+y*Math.cos(bearing),r*Math.sin(a)*Math.sin(tilt)]);
    });
    tracks.push({path,dots:[path[(ring*11)%64],path[(ring*11+32)%64]]});
  }
  for(const track of tracks)line(ctx,track.path,cluster.valid?'#78bad16a':'#b58b6860');
  for(const track of tracks)for(const position of track.dots)dot(ctx,position,2.8,'#97d9e5');
  const center=project(zero);dot(ctx,center,5,'#ffd486');mapLabel(ctx,center,'Held chamber',w,'#ffda9a');
  text('cluster-caption','Representative circular tracks. Drag to rotate, scroll to zoom. The clock marker is enlarged.');
}

function line(ctx,points,stroke,width=1) {
  ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();
}

function dot(ctx,p,r,color) {
  ctx.beginPath();ctx.arc(p[0],p[1],r,0,L.TAU);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#c8eafd76';ctx.stroke();
}

function mapLabel(ctx,p,value,w,color) {
  ctx.font='600 12px system-ui';const span=ctx.measureText(value).width;
  const x=Math.min(w-span-9,Math.max(9,p[0]+10)), y=p[1]-9;
  ctx.fillStyle='#0a1421e7';ctx.fillRect(x-3,y-11,span+6,15);ctx.fillStyle=color;ctx.fillText(value,x,y);
}

function childFrame(t) {
  const guide=(el('transport').checked?1:0), apsis=guide*L.TAU*t/data.geodesic.cycle*1.5/data.x;
  const node=guide*L.TAU*data.geodesic.nodalFrequency*t;
  const polar=data.i, zTilt=guide*polar;
  const transform=([x,y,z])=>{
    const u=x*Math.cos(apsis)-y*Math.sin(apsis),v=x*Math.sin(apsis)+y*Math.cos(apsis);
    const a=v*Math.cos(zTilt)-z*Math.sin(zTilt),b=v*Math.sin(zTilt)+z*Math.cos(zTilt);
    return [u*Math.cos(node)-a*Math.sin(node),u*Math.sin(node)+a*Math.cos(node),b];
  };
  const child=data.child,p=child.omega*t*(1-data.geodesic.meanLoss);
  return {transform,points:Array.from({length:12},(_,i)=>{
    const angle=L.TAU*i/12+p;
    return transform([child.r*Math.cos(angle),child.r*Math.sin(angle),0]);
  })};
}

function renderScene() {
  const {ctx,w,h}=clip('scene'),s=data,t=phase*s.geodesic.cycle,points=E.centers(s,t);
  const selected=Number(el('focus').value),inside=selected>=0;
  const world=inside?2.55*s.child.extent:2.47*Math.max(s.radius,s.nearDistance);
  const project=camera.projector(w,h,Math.min(w,h)/world);
  const bg=ctx.createRadialGradient(w*.43,h*.43,0,w*.43,h*.43,Math.max(w,h)*.7);
  bg.addColorStop(0,'#1c3450');bg.addColorStop(1,'#081321');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  const center=project(zero);
  hits=[];
  if(inside) {
    const nested=childFrame(t);
    const guide=Array.from({length:81},(_,i)=>{
      const a=i/80*L.TAU;
      return project(nested.transform([s.child.r*Math.cos(a),s.child.r*Math.sin(a),0]));
    });
    line(ctx,guide,'#60b2cfb3',1.2);
    dot(ctx,center,Math.max(8,s.child.primaryRadius*project.scale),'#efbc7c');mapLabel(ctx,center,'Level 7 surface clock',w,'#ffda9a');
    for(const p of nested.points)dot(ctx,project(p),5,'#99d9e4');
    text('scene-note','Formation '+(selected+1)+' · Twelve internal rings, animated in its transported local axes');
  } else {
    const tracks=Array.from({length:91},(_,j)=>E.centers(s,j/90*s.geodesic.cycle));
    for(let i=0;i<12;i++)line(ctx,tracks.map(points=>project(points[i])),'#6390b46c');
    dot(ctx,center,Math.max(8,s.horizon*project.scale),'#080d13');mapLabel(ctx,center,'Black hole',w,'#ffd486');
    points.map((x,i)=>({i,p:project(x)})).sort((a,b)=>a.p[2]-b.p[2]).forEach(({i,p})=>{
      dot(ctx,p,5,'#adcfe8');hits.push({i,p});
    });
    const receiver=project(O.scale(s.nearDirection,s.nearDistance));
    dot(ctx,receiver,4,'#f1bce9');mapLabel(ctx,receiver,'Nearby held clock',w,'#f1bce9');
    text('scene-note','Inclined test tracks in one Kerr field. The markers are enlarged for selection.');
  }
  text('phase-text',number(phase*s.geodesic.cycle/E.YEAR)+' years into preview');
}

function sampleTrace() {
  const s=data,p=O.scale(s.nearDirection,s.nearDistance);
  const bg=E.surfaceLoss(s,p), short=el('trace-window').value==='pass';
  const distance=s.nearDistance-s.radius, speed=L.TAU*s.radius/s.geodesic.cycle;
  const width=short?Math.min(16*distance/speed,s.geodesic.cycle):s.geodesic.cycle, offset=short?-width/2:0;
  const values=Array.from({length:513},(_,i)=>3600*(1-bg)*E.localContribution(s,E.centers(s,offset+width*i/512),p));
  trace={values,min:Math.min(...values),max:Math.max(...values),width,short};
  text('trace-note','Added lag from passing formations. The black hole itself contributes '+units(bg*3600,true)+' to this held clock.');
}

function renderTrace() {
  const {ctx,w,h}=clip('trace'),{values,min,max,width,short}=trace;
  const margin=24,base=h-23,top=40;
  const spread=max-min;
  const coordinates=values.map((v,i)=>[margin+i/(values.length-1)*(w-2*margin),spread?base-8-(v-min)/spread*(base-top-15):h/2]);
  for(let i=0;i<=4;i++) {
    const y=top+(base-top)*i/4;
    line(ctx,[[margin,y],[w-margin,y]],'#354c657c');
  }
  line(ctx,coordinates,'#e7baf7',1.9);
  ctx.fillStyle='#f1c9fa';ctx.font='600 12px system-ui';ctx.fillText('Peak '+units(max,true)+' · swing '+units(spread,true),margin,21);
  ctx.fillStyle='#adc2d8';ctx.font='12px system-ui';ctx.fillText(short?'Before closest passage':'Start of orbit',margin,h-6);
  ctx.textAlign='right';ctx.fillText(number(width/(short?3600:E.YEAR))+(short?' hours shown':' years shown'),w-margin,h-6);ctx.textAlign='left';
}

function render() {
  if(!data)return;
  showClocks(usesHole()?phase*data.geodesic.cycle:0);
  if(usesHole()){renderScene();renderTrace();}
}

const clusterCamera=labCamera.make(el('cluster-scene'),{yaw:.3,tilt:.35,zoom:1,panX:0,panY:0},renderCluster);

const camera=labCamera.make(el('scene'),{yaw:.35,tilt:.62,zoom:1,panX:0,panY:0},renderScene,point=>{
  const hit=hits.find(({p})=>Math.hypot(p[0]-point[0],p[1]-point[1])<=9);
  if(hit){el('focus').value=String(hit.i);camera.reset();renderScene();}
});

function pause() {
  if(animation!==null)cancelAnimationFrame(animation);
  last=0;animation=null;text('play','Play');
}

function tick(now) {
  if(!last)last=now;
  if(now-last>90){phase=(phase+(now-last)/10000)%1;last=now;el('phase').value=Math.round(phase*1000);render();}
  animation=requestAnimationFrame(tick);
}

el('play').onclick=()=>{if(animation!==null)pause();else{text('play','Pause');animation=requestAnimationFrame(tick);}};
el('phase').oninput=()=>{pause();phase=Number(el('phase').value)/1000;render();};
el('focus').onchange=()=>{camera.reset();renderScene();};
el('fit').onclick=()=>{camera.reset();el('focus').value='-1';renderScene();};
el('transport').onchange=renderScene;
el('trace-window').onchange=()=>{sampleTrace();renderTrace();};
for(const id of ['mass','spin','inclination','limit','margin','near','far','hover','galaxy','placement','original-chamber','dipole',
  'inspection-layout','alternate-tide','alternate-core','cluster-mass','cluster-radius','cluster-inner','cluster-unit'])el(id).onchange=update;
el('inspection-level').onchange=()=>{pause();update();};
el('speed').oninput=update;
el('role').onchange=updateTuning;
el('duration').onchange=render;
el('reference').onchange=()=>{updateLedger();render();};
el('tuning').onchange=event=>{if(event.target.dataset.level){chosen[Number(event.target.dataset.level)]=event.target.value;updateTuning();}};
function viewReading(level,layout='baseline') {
  el('inspection-level').value=level;el('inspection-layout').value=layout;
  pause();update();el('clocks-title').scrollIntoView({block:'center'});
}
for(const id of ['tuning','alternates'])el(id).onclick=event=>{
  const target=event.target.closest('[data-inspect]');
  if(target)viewReading(target.dataset.inspect,target.dataset.layout);
};
el('cluster-inspect').onclick=()=>viewReading('cluster');
el('cluster-diffuse').onclick=()=>{
  el('cluster-mass').value=1e12;el('cluster-radius').value=15000;el('cluster-inner').value=1;update();
};
el('cluster-sparse').onclick=()=>{
  el('cluster-radius').value=D.sparseRadius(clusterInputs,.01)/D.PC;update();
};
el('cluster-extreme').onclick=()=>{
  el('cluster-mass').value=1e12;el('cluster-radius').value=2*L.coefficient*1e12*E.SUN/(.30*D.PC);el('cluster-inner').value=1;update();
};
el('sweep').onclick=event=>{
  const target=event.target.closest('button[data-limit]');
  if(!target)return;
  el('mass').value=10;el('spin').value=.6;el('inclination').value=12;el('margin').value=1;el('speed').value=0;el('limit').value=target.dataset.limit;update();
};
el('run-check').onclick=()=>{
  const selected=data,key=physicsKey(selected);pause();
  el('run-check').disabled=true;text('check-status','Integrating the selected system at two resolutions…');
  requestAnimationFrame(()=>setTimeout(()=>{
    try {
      const result=E.test(selected);
      if(checkKey===key){savedCheck=result;updateTide();updateTuning();}
    } finally {el('run-check').disabled=false;}
  },30));
};
window.addEventListener('resize',()=>{render();renderCluster();});
const initialLevel=new URLSearchParams(location.search).get('level');
if([...el('inspection-level').options].some(option=>option.value===initialLevel))el('inspection-level').value=initialLevel;
update();

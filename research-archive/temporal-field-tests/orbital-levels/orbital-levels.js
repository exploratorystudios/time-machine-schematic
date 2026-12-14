'use strict';

const orbitalLevels = (() => {
  const au = 149597870700;
  const year = 365.25*86400;
  const formatter = new Intl.NumberFormat(undefined,{maximumSignificantDigits:3});
  const format = value => formatter.format(value);
  let models, elapsed=0, animation=null, lastFrame=null, currentFocus='', previousNavigation=false;
  // Chamber time runs separately from the compressed orbital clock, at the page's playback speed.
  let chamberClock=0;
  const allMotions=new Proxy({},{get:()=>chamberClock});

  // Same pose index the frozen inspection data used, now evaluated at the live chamber clock.
  function liveParts(site, planet) {
    const seed=site.address.reduce((value,index)=>(value*17+index)%29,planet);
    // The page defines identity after this script loads, so build the chamber here.
    return worldSolids({c:[0,0,0],s:5,psi:0,orient:identity},(seed+29)%29,'traveling',allMotions);
  }

  function ring3(radius,u,v) {
    return Array.from({length:49},(_,i)=>add(mul(u,radius*Math.cos(TAU*i/48)),mul(v,radius*Math.sin(TAU*i/48))));
  }

  function animate(detail) {
    if(detail.kind==='site') {
      const parts=liveParts(detail.site,detail.planet);
      detail.bodies=detail.bodies.map((body,i)=>({...body,p:parts[i].p,solid:parts[i]}));
      // The first three guides are the chamber shell; the frozen magnet orbits follow them.
      detail.guides=[...detail.guides.slice(0,3),
        ...parts.flatMap(part=>part.orbit?[{path:ring3(part.orbit.r,part.orbit.b,part.orbit.d),color:'#6284aa88'}]:[])];
      detail.info='Live chamber motion from the simulator. Six mass spheres and four magnets move together, with every chamber motion running at the page playback speed.';
    }else if(detail.kind==='part') {
      const part={...liveParts(detail.site,detail.planet)[detail.part],p:[0,0,0]};
      detail.bodies=[{...detail.bodies[0],solid:part}];
      detail.info=detail.info.replace(/frozen/g,'live');
    }else if(detail.kind==='planet') {
      // A tidally locked planet turns once per orbit, about the orbit normal.
      const turn=TAU*phase(models[6]),c=Math.cos(turn),s=Math.sin(turn);
      const spin=([x,y,z])=>[x*c-y*s,x*s+y*c,z];
      detail.bodies=detail.bodies.map(body=>({...body,p:spin(body.p)}));
      detail.edges=detail.edges?.map(edge=>edge.map(spin));
      detail.info+=' The lattice turns once per orbit, keeping one face toward the ring center.';
    }
    return detail;
  }

  function ring(count, radius, satelliteMass, satelliteRadius, primaryRatio, primaryRadius, probeAltitude) {
    const primaryMass=primaryRatio*satelliteMass;
    const totalMass=primaryMass+count*satelliteMass;
    // Project each neighbor's inverse-square force onto the inward radial direction.
    let radialFactor=primaryRatio;
    for(let i=1;i<count;i++)radialFactor+=1/(4*Math.sin(Math.PI*i/count));
    const rate=Math.sqrt(G_NEWTON*satelliteMass*radialFactor/radius**3);
    const extent=radius+satelliteRadius;
    const compactness=(mass,r)=>2*G_NEWTON*mass/(r*C_LIGHT**2);
    return {
      count,radius,satelliteRadius,satelliteMass,primaryRatio,primaryRadius,primaryMass,totalMass,rate,extent,
      period:TAU/rate,spacing:2*radius*Math.sin(Math.PI/count),probeRadius:extent+probeAltitude,probeAltitude,
      compactness:compactness(totalMass,extent),primaryCompactness:compactness(primaryMass,primaryRadius),
    };
  }

  function orbitPoint(radius,angle) {
    return [radius*Math.cos(angle),0,radius*Math.sin(angle)];
  }

  function phase(model) {
    return elapsed%model.period/model.period;
  }

  function activeModel(level) {
    if(level===7&&focusedId==='')return models[7];
    if(!focusedId||(level===7&&/^ring-\d+$/.test(focusedId)))return models[6];
    return null;
  }

  function prefix(level) {
    return level===7&&focusedId.startsWith('ring-')?focusedId.split('/')[0]:'';
  }

  function navigationName(segment) {
    if(segment==='primary')return 'Level 7 central mass';
    if(segment==='core')return 'Ring central mass';
    const [category,number]=segment.split('-');
    const i=Number(number);
    if(category==='ring')return 'Ring '+(i+1);
    if(category==='planet')return 'Planet '+(i+1);
    if(category==='site')return 'FCC site '+inspectionData.sites[i].address.join(', ');
    const name=inspectionData.names[i];
    return name[0].toUpperCase()+name.slice(1);
  }

  function target(id, parent, p, hit, fit, clickOnly=false) {
    const text=navigationName(id.split('/').at(-1));
    return {id,parent,p,hit,fit,clickOnly,label:text,nested:true};
  }

  function applyNavigation(children, extent) {
    const ancestors=[];
    let id='';
    for(const segment of focusedId.split('/').filter(Boolean)) {
      const parent=id;
      id=id?`${id}/${segment}`:segment;
      ancestors.push(target(id,parent,[0,0,0],0,extent,true));
    }
    cameraOrigin=[0,0,0];
    cameraFrameOrigin=[0,0,0];
    cameraScale=Math.min(W,H)*.4*zoom/extent;
    prepareNavigation([...ancestors,...children]);
  }

  function backdrop() {
    const gradient=ctx.createRadialGradient(W/2,H/2,10,W/2,H/2,Math.max(W,H)*.7);
    gradient.addColorStop(0,'#14273a');
    gradient.addColorStop(1,'#08121e');
    ctx.fillStyle=gradient;
    ctx.fillRect(0,0,W,H);
  }

  function coloredSphere([x,y],r,light,dark,edge) {
    const gradient=ctx.createRadialGradient(x-r*.3,y-r*.33,r*.05,x,y,r);
    gradient.addColorStop(0,light);
    gradient.addColorStop(1,dark);
    ctx.beginPath();ctx.arc(x,y,r,0,TAU);
    ctx.fillStyle=gradient;ctx.fill();
    ctx.strokeStyle=edge;ctx.lineWidth=1;ctx.stroke();
  }

  function addOrbitLines(center,radius,color) {
    path(circle3(radius,X,Z,1,p=>add(center,p)),1,color);
  }

  function drawRingSymbol(center, radius, angle) {
    addOrbitLines(center,radius,'#74aaca9e');
    gravityDisk(center,2,'#f6c175');
    for(let i=0;i<models[6].count;i++) {
      gravityDisk(add(center,orbitPoint(radius,angle+TAU*i/models[6].count)),1.75,'#a1e6d1');
    }
  }

  function potentialAt(point,sources) {
    let potential=0;
    for(const {p,r,m} of sources) {
      const distance=Math.hypot(...sub(point,p));
      if(distance<r)return NaN;
      potential+=G_NEWTON*m/(distance*C_LIGHT**2);
    }
    return potential;
  }

  // Gravitational potential of one tier, as a fraction of c², at a point in its static layout.
  function tierPotential(model,point,skip=-1) {
    const sources=[{p:[0,0,0],r:model.primaryRadius,m:model.primaryMass},
      ...Array.from({length:model.count},(_,i)=>({p:orbitPoint(model.radius,TAU*i/model.count),r:model.satelliteRadius,m:model.satelliteMass}))
        .filter((_,i)=>i!==skip)];
    return potentialAt(point,sources);
  }
  const motion=speed=>speed**2/(2*C_LIGHT**2);
  const justOutside=1+1e-7;

  // Weak-field clock lag fractions: potential/c² plus v²/2c², compared with a distant clock at rest.
  function clockModel() {
    const inner=models[6],outer=models[7];
    const surface=inner.radius+inner.satelliteRadius*justOutside;
    const lags={
      exterior6:tierPotential(inner,orbitPoint(inner.probeRadius,0)),
      rider6:tierPotential(inner,orbitPoint(surface,0))+motion(inner.rate*surface),
      core6:tierPotential(inner,orbitPoint(inner.primaryRadius*justOutside,Math.PI/inner.count)),
      exterior7:tierPotential(outer,orbitPoint(outer.probeRadius,0)),
      core7:tierPotential(outer,orbitPoint(outer.primaryRadius*justOutside,Math.PI/outer.count)),
      // A ring's own surroundings in Level 7: the other eleven rings, the big central mass, and the ring's orbital speed.
      // Its inner and outer velocities are perpendicular on average, so their squares add.
      ring7:tierPotential(outer,orbitPoint(outer.radius,0),0)+motion(outer.rate*outer.radius),
    };
    return lags;
  }

  function clockChoices(level,model,detailKey) {
    const L=clockModel(),inLevel7=level===7,env=inLevel7?L.ring7:0;
    const ringName=inLevel7&&focusedId.startsWith('ring-')?'Ring '+(+focusedId.split('/')[0].split('-')[1]+1):'the ring';
    const planetIndex=Number((focusedId.match(/planet-(\d+)/)||[0,0])[1]);
    const extra=inLevel7?' It also carries the pull of the other eleven rings and the Level 7 central mass, plus '+ringName+'’s speed around it.':'';
    if(detailKey==='primary')return [{id:'core7',label:'Level 7 central-mass clock',lag:L.core7,where:'core',
      note:'A clock resting on the surface of the Level 7 central mass. It sits deepest in the formation’s gravity.'}];
    if(detailKey==='core')return [{id:'core6',label:'Ring central-mass clock',lag:L.core6+env,where:'core',
      note:'A clock resting on the surface of '+ringName+'’s central mass.'+extra}];
    if(!model)return [{id:'rider6',label:'Chamber clock',lag:L.rider6+env,where:'rider',
      note:'A clock in this chamber, estimated at Planet '+(planetIndex+1)+'’s outer surface. It rides the planet around the ring center, so both gravity and speed slow it.'+extra}];
    if(model===models[7])return [
      {id:'exterior7',label:'Exterior stationary clock',lag:L.exterior7,where:'exterior',
        note:'A clock held still 500,000 km outside Ring 1’s envelope. It feels the whole formation’s gravity but does not move.'},
      {id:'rider7',label:'Planet clock in Ring 1',lag:L.ring7+L.rider6,where:'rider',
        note:'A clock on the outer surface of a planet in Ring 1. It circles the ring center every 28 hours while the ring circles the formation every 3 years.'},
      {id:'ringcore7',label:'Ring 1 central-mass clock',lag:L.ring7+L.core6,where:'rider',
        note:'A clock on Ring 1’s central mass. It moves with the ring around the formation.'},
      {id:'core7',label:'Level 7 central-mass clock',lag:L.core7,where:'core',
        note:'A clock resting on the surface of the Level 7 central mass. It sits deepest in the formation’s gravity.'},
    ];
    return [
      {id:'exterior6',label:'Exterior stationary clock',lag:L.exterior6+env,where:'exterior',
        note:'A clock held still 10,000 km outside Planet 1’s surface, on the far side from the ring center.'+extra},
      {id:'rider6',label:'Clock on Planet 1',lag:L.rider6+env,where:'rider',
        note:'A clock on Planet 1’s outer surface. It feels the planet, its neighbors and the central mass, and it moves with the orbit.'+extra},
      {id:'core6',label:'Ring central-mass clock',lag:L.core6+env,where:'core',
        note:'A clock resting on the surface of '+ringName+'’s central mass.'+extra},
    ];
  }

  function reportClock(level,model,detailKey,angle) {
    const choices=clockChoices(level,model,detailKey);
    const select=$('clockProbe');
    const signature=choices.map(choice=>choice.id).join('|');
    if(select.dataset.choices!==signature){
      const keep=select.value;
      select.replaceChildren(...choices.map(choice=>new Option(choice.label,choice.id)));
      select.dataset.choices=signature;
      if(choices.some(choice=>choice.id===keep))select.value=keep;
    }
    $('clockProbeControl').hidden=choices.length<2;
    const chosen=choices.find(choice=>choice.id===select.value)||choices[0];
    clockCompare.update({key:'L'+level+'-'+focusedId+'-'+chosen.id,label:chosen.label,note:chosen.note,
      lagPerHour:3600*chosen.lag,distant:elapsed});
    if(model&&angle!==null){
      const at={exterior:orbitPoint(model.probeRadius,angle),
        rider:orbitPoint(model===models[7]?model.radius:model.radius+model.satelliteRadius,angle),
        core:orbitPoint(model.primaryRadius,angle+Math.PI/model.count)}[chosen.where];
      const [x,y]=project(at);
      ctx.beginPath();ctx.arc(x,y,13,0,TAU);
      ctx.strokeStyle='#d5b5ff';ctx.lineWidth=2.2;ctx.setLineDash([4,3]);ctx.stroke();ctx.setLineDash([]);
      if($('labels').checked&&chosen.where!=='exterior'){
        ctx.font='12px system-ui,sans-serif';ctx.textAlign='left';ctx.fillStyle='#efe2ff';
        ctx.fillText('Probe clock',x+16,y-12);
      }
    }
  }

  function formation(level,model) {
    const outer=model===models[7];
    const rotating=$('orbitReferenceFrame').value==='rotating';
    const angle=rotating?0:TAU*phase(model);
    const innerAngle=TAU*(phase(models[6])-(rotating?phase(models[7]):0));
    const parent=prefix(level);
    const idFor=key=>parent?`${parent}/${key}`:key;
    const primary=[0,0,0];
    const positions=Array.from({length:model.count},(_,i)=>orbitPoint(model.radius,angle+TAU*i/model.count));
    const miniRing=.054*model.radius;
    const centers=positions.map((p,i)=>target(idFor((outer?'ring-':'planet-')+i),parent,p,outer?miniRing:model.satelliteRadius,model.satelliteRadius));
    const primaryTarget=target(idFor(outer?'primary':'core'),parent,primary,model.primaryRadius,model.primaryRadius);
    applyNavigation([...centers,primaryTarget],model.probeRadius*(outer?1.10:1.14));
    const sources=[{p:primary,r:model.primaryRadius,m:model.primaryMass},
      ...positions.map(p=>({p,r:model.satelliteRadius,m:model.satelliteMass}))];
    drawStudyFields(p=>potentialAt(p,sources),p=>model.rate*Math.hypot(p[0],p[2]),primary,true,false);
    if($('axes').checked)drawStudyAxes(model.extent);
    if($('trails').checked)addOrbitLines(primary,model.radius,'#6da3b5a6');
    if($('guide').checked)path([...positions,positions[0]],1,'#597d9d98',1,[3,4]);

    for(const node of [...centers,primaryTarget].sort((a,b)=>project(a.p)[2]-project(b.p)[2])) {
      const isPrimary=node===primaryTarget;
      if(outer&&!isPrimary)drawRingSymbol(node.p,miniRing,innerAngle);
      else if(isPrimary)coloredSphere(project(node.p),Math.max(10,model.primaryRadius*cameraScale),'#ffecbe','#ab5d30','#ebbd83');
      else coloredSphere(project(node.p),Math.max(5,model.satelliteRadius*cameraScale),'#c6fff0','#2f897b','#9be5d0');
    }

    const probe=orbitPoint(model.probeRadius,angle);
    gravityDisk(probe,4,'#efe2ff','#d5b5ff');
    if($('labels').checked) {
      label(primary,1,'Central mass','#ffdb9b',4,17);
      label(positions[0],1,outer?'Ring 1':'Planet 1','#adf7e1',-43,-14);
      label(probe,1,'Exterior clock','#efe2ff',project(probe)[0]>W-105?-103:4,21);
    }
    return {exteriorLag:3600*potentialAt(probe,sources),angle};
  }

  function detailScene(level) {
    const branch=focusedId.split('/');
    const key=branch.at(-1);
    const local=level===7?branch.slice(1):branch;
    const ringIndex=level===7?branch[0].split('-')[1]:'0';
    if(key==='primary')return {...latticeInspection.scene(['star']),title:'Level 7 central mass'};
    if(key==='core')return {...latticeInspection.scene([ringIndex,'core']),
      title:level===7?'Ring '+(+ringIndex+1)+' · Central mass':'Ring central mass'};
    const indices=local.map(segment=>segment.split('-')[1]);
    const detail=latticeInspection.scene([ringIndex,...indices]);
    if(local.length===1)detail.title=navigationName(key)+' · layered FCC lattice';
    detail.kind=['planet','site','part'][local.length-1];
    detail.planet=Number(indices[0]);
    if(local.length>=2)detail.site=inspectionData.sites[Number(indices[1])];
    if(local.length===3)detail.part=Number(indices[2]);
    return animate(detail);
  }

  function drawDetail(level) {
    const detail=detailScene(level);
    const localDepth=focusedId.split('/').length-(level===7?1:0);
    const next=localDepth===1?'site':'part';
    const fromInspection=([x,y,z])=>[x,z,y];
    const children=detail.bodies.filter(body=>body.key!==null).map(body=>target(
      focusedId+'/'+next+'-'+body.key,focusedId,fromInspection(body.p),
      Math.hypot(body.r,(body.solid?.len||0)/2),body.r,
    ));
    applyNavigation(children,detail.radius);

    const line=(points,color,width=1,dash=[])=>{
      ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
    };
    latticeInspection.paint({...detail,edges:$('guide').checked?detail.edges:[],guides:$('shell').checked?detail.guides:[]},{
      project:p=>project(fromInspection(p)),pixelScale:cameraScale,line,sphere:coloredSphere,
      dot:([x,y],r,color)=>{ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fillStyle=color;ctx.fill();},
      polygon:(points,fill)=>{
        ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
        ctx.closePath();ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle='#254159';ctx.stroke();
      },
      addTarget:()=>{},
    });
    return detail;
  }

  function facts(items) {
    const container=$('orbitHierarchyFacts');
    const key=JSON.stringify(items);
    if(container.dataset.items===key)return;
    container.dataset.items=key;
    container.replaceChildren(...items.map(([name,value])=>{
      const item=document.createElement('div');item.className='fact';
      const label=document.createElement('small');label.textContent=name;
      const result=document.createElement('strong');result.textContent=value;
      item.append(label,result);return item;
    }));
  }

  function draw(level) {
    const model=activeModel(level);
    if(currentFocus!==focusedId){
      currentFocus=focusedId;
      // Every orbital view plays as soon as it opens; Pause orbit still stops it.
      pause();
      start();
    }
    const outer=model===models[7];
    const overlay=$('overlay').value;
    main.dataset.study='orbital-hierarchy';
    main.dataset.level=level;
    main.dataset.orbitDetail=String(!model);
    $('planetaryPanel').hidden=$('gravityStudy').hidden=true;
    $('orbitHierarchy').hidden=false;
    $('studyFieldLegend').hidden=!model||overlay==='none';
    $('potentialLegend').hidden=overlay==='temp';
    $('clockRateLegend').hidden=overlay==='grav';
    $('illustrativeWaveLegend').hidden=true;
    $('zoomText').textContent=zoom.toFixed(2)+'×';
    backdrop();
    if(model) {
      const {exteriorLag,angle}=formation(level,model);
      reportClock(level,model,null,angle);
      const title=outer?'Level 7 · Twelve-ring formation':'Level 6 · Seven-planet ring';
      const lagText=planetaryDelay(exteriorLag);
      $('viewTitle').textContent=focusedId?navigationName(focusedId):title;
      $('orbitHierarchyTitle').textContent=title;
      $('orbitHierarchyText').textContent=outer
        ? 'Twelve seven-planet rings share a circular orbit under gravity alone.'
        : 'Seven planet-sized lattices share a circular orbit under gravity alone.';
      $('summaryBox').textContent=$('orbitReferenceFrame').value==='rotating'
        ? 'Co-rotating view · Neighbors hold their spacing as they orbit.'
        : 'Inertial view · Follow the bodies around their common center.';
      $('helpBox').textContent=outer?'Open a ring, then a planet, FCC site, or chamber part.':'Open a planet to see its FCC sites and chambers.';
      $('metricsBox').textContent='Exterior stationary clock · '+lagText;
      $('orbitTimeline').value=Math.floor(phase(model)*1000);
      $('orbitTime').textContent=format(100*phase(model))+'% of current orbit · '+format(elapsed/(outer?year:3600))+(outer?' years':' hours')+' elapsed';
      $('orbitHierarchyModel').textContent='The exterior probe samples an instantaneous clock rate '+
        formatter.format(model.probeAltitude/1000)+' km outside the selected '+(outer?'ring envelope.':'planet surface.');
      facts([
        ['Orbital period',format(model.period/(outer?year:3600))+(outer?' years':' hours')],
        ['Neighbor spacing',outer?format(model.spacing/au)+' AU':format(model.spacing/1000)+' km'],
        ['Central mass / '+(outer?'ring mass':'planet mass'),String(model.primaryRatio)+'×'],
        ['Central mass compactness',model.primaryCompactness.toExponential(2)],
        ['Enclosing compactness',model.compactness.toExponential(2)],
        ['Exterior clock lag per hour',lagText],
      ]);
    }else{
      const detail=drawDetail(level);
      reportClock(level,null,focusedId.split('/').at(-1),null);
      $('viewTitle').textContent=$('orbitHierarchyTitle').textContent=detail.title;
      $('orbitHierarchyText').textContent=detail.info;
      $('summaryBox').textContent='Live motion · chamber parts at '+(+$('speed').value).toFixed(2)+'× speed';
      $('helpBox').textContent='Use the component path to return to the orbit.';
      $('metricsBox').textContent=detail.bodies.length>1?detail.bodies.length+' visible components':'Single component';
      $('orbitHierarchyModel').textContent='Component inspection shows the reference geometry used in this test.';
      facts([]);
    }
  }

  function pause() {
    if(animation!==null)cancelAnimationFrame(animation);
    animation=null;
    lastFrame=null;
    $('orbitHierarchyPlay').textContent='Play orbit';
  }

  function tick(now) {
    const level=+$('level').value;
    if(level<6){pause();return;}
    const model=activeModel(level)||models[6];
    if(lastFrame!==null){
      const step=Math.min(now-lastFrame,100);
      elapsed+=step*model.period/12000;
      chamberClock+=step/1000*(+$('speed').value);
    }
    lastFrame=now;
    draw(level);
    animation=requestAnimationFrame(tick);
  }

  function start() {
    if(animation!==null)return;
    $('orbitHierarchyPlay').textContent='Pause orbit';
    animation=requestAnimationFrame(tick);
  }

  function switchLevel(level) {
    const wasOrbit=Number(main.dataset.level)>=6;
    pause();
    if(level>=6&&!wasOrbit){
      elapsed=0;
      previousNavigation=navigating;
      focusedId='';
      setNavigation(true);
    }
    if(level>=6){currentFocus=focusedId;start();}else if(level<6&&wasOrbit)setNavigation(previousNavigation);
  }

  function bind() {
    // Same planet mass, radius and orbital radius as the seven-planet benchmark.
    // The gravity-only test uses a larger primary mass than the original 136:1 test.
    const inner=ring(7,300e6,7.615178607309e24,6371.0084e3,200,60e6,10e6);
    const outer=ring(12,au/(2*Math.sin(Math.PI/12)),inner.totalMass,inner.extent,1000,350e6,500e6);
    models={6:inner,7:outer};
    $('orbitHierarchyPlay').onclick=()=>{
      if(animation!==null){pause();return;}
      start();
    };
    $('orbitHierarchyReset').onclick=()=>{pause();elapsed=0;draw(+$('level').value);};
    $('orbitReferenceFrame').onchange=()=>draw(+$('level').value);
    $('clockProbe').onchange=()=>draw(+$('level').value);
    $('orbitTimeline').oninput=event=>{
      const level=+$('level').value,model=activeModel(level);
      if(!model)return;
      pause();
      elapsed=(Math.floor(elapsed/model.period)+event.target.valueAsNumber/1000)*model.period;
      draw(level);
    };
  }

  return {bind,draw,switchLevel};
})();

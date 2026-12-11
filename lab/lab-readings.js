'use strict';

const labReadings=(()=>{
  const L=fieldLab,E=levelEight,D=clockDesigns,T=temporalSources;
  const zero=[0,0,0], dirs=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
  const mean=values=>values.reduce((a,b)=>a+b,0)/values.length;
  const add=(a,b)=>a.map((v,i)=>v+b[i]);
  const sub=(a,b)=>a.map((v,i)=>v-b[i]);
  const scale=(a,k)=>a.map(v=>v*k);
  const norm=a=>Math.hypot(...a);
  const unit=a=>{const n=norm(a);return n?scale(a,1/n):[1,0,0];};
  const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
  const xy=(r,a)=>[r*Math.cos(a),r*Math.sin(a),0];
  const staticLoss=u=>u/(1+Math.sqrt(1-u));
  const join=E.join;

  function galaxy(mode,inputs,beta,source) {
    if(mode==='kerr'){
      const model=E.setup({rider:beta,source});
      return {kind:'kerr',level:8,mode,model,mass:model.M+12*model.child.mass,source,beta,
        period:model.geodesic.cycle,extent:model.radius+model.child.extent,near:model.nearDistance};
    }
    const model=D.cluster({...inputs,beta,source}), extent=inputs.radius;
    const period=model.valid?L.TAU*extent/(L.C*model.betaOuter*(1-model.outer)):0;
    return {kind:'cluster',level:8,mode,model,mass:inputs.suns*E.SUN,source,beta,period,extent,near:1.06*extent,unit:inputs.unit};
  }

  // Level 9: Einstein cluster of cubes. Units ride one ring per radius.
  function einstein(inputs) {
    const model=D.cubeCluster(inputs);
    return {kind:'cluster',level:9,mode:'lanes',model,mass:model.mass,source:'all',beta:0,
      period:model.period(model.R),extent:model.R,near:1.06*model.R,unit:model.unit};
  }
  // Display: 36 of its rings. Each ring is tilted on two axes from the one
  // inside it (golden-angle turn about Z, even spread of tilt), so together
  // they make a sphere. Inner rings lap faster: rate = c·β·α/r.
  function laneTracks(c,time) {
    const {model,extent}=c, n=36;
    return Array.from({length:n},(_,i)=>{
      const r=extent*(.06+.94*i/(n-1)), a=2.399963*i, tilt=Math.acos(1-2*(i+.5)/n);
      const point=phase=>{
        const x=r*Math.cos(phase), y=r*Math.sin(phase);
        return [x*Math.cos(a)-y*Math.cos(tilt)*Math.sin(a),x*Math.sin(a)+y*Math.cos(tilt)*Math.cos(a),y*Math.sin(tilt)];
      };
      const angle=L.C*model.betaAt(r)*(1-model.loss(r))/r*time;
      return {point,markers:Array.from({length:6},(_,k)=>point(a+angle+L.TAU*k/6))};
    });
  }

  // Levels 10 and 11: held well with counter-rotating ring stacks in its
  // cavity. Level 10: two coaxial stacks. Level 11: the stability shell.
  function stackWell(inputs) {
    const model=D.heldStack(inputs), level=model.layout==='shell'?11:10;
    return {kind:'cluster',level,mode:'stack',model,mass:model.mass,source:'all',beta:0,family:inputs.family,
      viewExtent:inputs.frame==='cavity'?1.08*model.inner:null,
      period:Math.max(model.lap(0),model.turnPeriod||0),extent:model.R,near:1.06*model.R,unit:2};
  }
  // Every ring of every stack. Drawn radii are spread out; each stack's
  // frame turns as the model says. Rings also carry their energy (true
  // radius and speed) for the stacks' own temporal field.
  function stackTracks(c,time) {
    const {model}=c, tracks=[], rings=[], tau=model.alpha*time;
    for(const st of model.stacks){
      const [e1,e2,n]=model.basisOf[st.plane], Q=model.frameQ(st,tau);
      const E1=model.apply(Q,e1), E2=model.apply(Q,e2), N=model.apply(Q,n);
      st.shown.forEach((r,i)=>{
        const point=ph=>[0,1,2].map(k=>r*(Math.cos(ph)*E1[k]+Math.sin(ph)*E2[k])+st.lift*N[k]);
        const angle=st.phase+st.sign*L.C*model.speeds[i]/st.radii[i]*tau, count=i===model.layers-1?8:4;
        tracks.push({point,sign:st.sign,pair:st.pair,ring:i,top:i===model.layers-1,
          markers:Array.from({length:count},(_,k)=>point(angle+L.TAU*k/count+(st.sign>0?0:Math.PI/count)))});
        const g=Math.cosh((i+1)*model.phi);
        rings.push({r,e1:E1,e2:E2,c:N.map(v=>v*st.lift),E:L.TAU*st.radii[i]*g/model.d*g*model.source.mass*L.C*L.C});
      });
    }
    return {tracks,rings};
  }
  // The stacks' own clock-rate field, from each ring's energy spread over
  // 16 points on its drawn circle (softened within 0.12 radius, so the
  // points blur into a smooth band). It moves when the stacks turn.
  function stackField(scene,p) {
    let sum=0;
    for(const ring of scene.rings){
      const w=L.G*ring.E/(16*L.C**4), floor2=(.12*ring.r)**2;
      for(let k=0;k<16;k++){
        const a=L.TAU*k/16, ca=Math.cos(a), sa=Math.sin(a);
        const dx=p[0]-ring.c[0]-ring.r*(ca*ring.e1[0]+sa*ring.e2[0]), dy=p[1]-ring.c[1]-ring.r*(ca*ring.e1[1]+sa*ring.e2[1]), dz=p[2]-ring.c[2]-ring.r*(ca*ring.e1[2]+sa*ring.e2[2]);
        sum+=w/Math.sqrt(dx*dx+dy*dy+dz*dz+floor2);
      }
    }
    return sum;
  }

  // One circular track per selected radius and orientation. These are tracer
  // orbits in the mean field. The number of markers is a display choice.
  function clusterTracks(c,time) {
    const {model,extent}=c;
    if(!model.valid)return [];
    return Array.from({length:12},(_,i)=>{
      const r=model.inner+(extent-model.inner)*(.17+.79*i/11), a=2.399963*i;
      const tilt=Math.acos(1-2*(i+.5)/12);
      const point=phase=>{
        const x=r*Math.cos(phase), y=r*Math.sin(phase);
        return [x*Math.cos(a)-y*Math.cos(tilt)*Math.sin(a),x*Math.sin(a)+y*Math.cos(tilt)*Math.cos(a),y*Math.sin(tilt)];
      };
      const rate=L.C*model.betaAt(r)*(1-model.loss(r))/r;
      return {point,markers:[point(a+time*rate),point(a+time*rate+Math.PI)]};
    });
  }

  function frame(c,time,preview=false) {
    if(c.kind==='cluster'){
      if(c.level>=10){const {tracks,rings}=stackTracks(c,time);return {tracks,rings,bodies:tracks.flatMap(track=>track.markers.map(p=>({p,r:c.model.source.extent,type:'module',level:2})))};}
      const tracks=c.level===9?laneTracks(c,time):clusterTracks(c,time);
      return {tracks,bodies:tracks.flatMap(track=>track.markers.map(p=>({p,r:c.model.source.extent,type:'module',level:c.unit})))};
    }
    if(c.kind==='kerr'){
      const centers=E.centers(c.model,time);
      return {tracks:[],centers,bodies:centers.map(p=>({p,r:c.model.child.extent,type:'module',level:7}))};
    }
    const phase=c.period?time/c.period%1:0;
    return L.snapshot(c,phase,preview);
  }

  function gravity(c,scene,p) {
    if(c.level>=10&&c.family==='riding')return c.model.ridingLoss(p);
    if(c.kind==='cluster')return c.model.valid?c.model.loss(Math.hypot(...p)):null;
    if(c.kind==='kerr'){
      const loss=E.surfaceLoss(c.model,p);
      return loss===null?null:join(loss,E.localContribution(c.model,scene.centers,p));
    }
    if(c.kind==='ring'&&c.primaryRadius&&Math.hypot(...p)>=c.primaryRadius){
      const u=L.coefficient*c.primaryMass/Math.hypot(...p);
      return join(staticLoss(2*u),L.gravity(c,scene,...p)-u);
    }
    return L.gravity(c,scene,...p);
  }

  // Magnetic sources. In "orbit" timescale above Level 3 the chamber spin is
  // far faster than the frame, so the field is averaged over spin phases.
  function sources(c,time,spinHz,tesla,scene=frame(c,time),averageSpin=false) {
    if(!averageSpin||c.kind==='chamber'||!spinHz)return [T.build(c,scene,time,spinHz,tesla)];
    return Array.from({length:6},(_,k)=>T.build(c,scene,time+k/(6*spinHz),spinHz,tesla));
  }

  // Clock-rate layers at a point: gravity, magnetic field energy (own),
  // overlap of fields, and the combined temporal field.
  function layers(c,scene,sets,p) {
    const g=gravity(c,scene,p);
    let magnetic=0,overlap=0;
    for(const set of sets){const t=T.terms(set,scene,p);magnetic+=t.magnetic;overlap+=t.overlap;}
    magnetic/=sets.length;overlap/=sets.length;
    const out={gravity:g,magnetic,overlap,total:g===null?null:join(g,magnetic+overlap)};
    if(scene&&scene.rings)Object.defineProperty(out,'stacks',{get:()=>stackField(scene,p)});
    return out;
  }

  function levelEightProbes(c,near,far,bearing,steps=128) {
    const vector=r=>[r*Math.cos(bearing),r*Math.sin(bearing),0];
    const targets=[zero,vector(near),vector(far)];
    if(c.kind==='cluster'){
      const v=c.model.valid?[c.model.atCenter,c.model.loss(near),c.model.loss(far)]:[null,null,null];
      return v.map((loss,i)=>({loss,point:targets[i]}));
    }
    const first=E.readings(c.model,0);
    const values=Array.from({length:steps+1},(_,i)=>{
      const scene=frame(c,c.period*i/steps);
      return E.localContribution(c.model,scene.centers,targets[1]);
    });
    const background=E.surfaceLoss(c.model,targets[1]), meanDelta=mean(values.slice(0,-1));
    return [
      {loss:first.core,point:frame(c,0).centers[0],motion:0},
      {loss:join(background,meanDelta),point:targets[1],delta:values.map(v=>(1-background)*(v-meanDelta))},
      {loss:gravity(c,frame(c,0),targets[2]),point:targets[2]},
    ];
  }

  // ---- Highest time dilation at each level ------------------------------
  // Candidates are physically placeable clocks: held at a fixed point, or
  // carried on a body (with its speed). The largest mean lag wins.
  // Frames, sources and velocities are shared by every candidate in one search.
  let memo=null;
  const remember=(key,make)=>{if(!memo)return make();if(!memo.has(key))memo.set(key,make());return memo.get(key);};
  function averaged(c,steps,pointAt,motion=0,tesla,spinHz,motionAt=null) {
    let g=0,m=0,o=0,v=0,lo=Infinity,hi=-Infinity;
    for(let i=0;i<steps;i++){
      const time=c.period*i/steps, scene=remember('f'+time,()=>frame(c,time)), p=pointAt(i/steps,time);
      const l=layers(c,scene,remember('s'+time,()=>sources(c,time,spinHz,tesla,scene,true)),p);
      const mv=motionAt?motionAt(i/steps):motion, total=join(join(l.gravity,l.magnetic+l.overlap),mv);
      g+=l.gravity;m+=l.magnetic;o+=l.overlap;v+=mv;lo=Math.min(lo,total);hi=Math.max(hi,total);
    }
    g/=steps;m/=steps;o/=steps;v/=steps;
    // Wobble: half the swing of the clock's rate over the cycle.
    return {gravity:g,magnetic:m,overlap:o,motion:v,loss:join(join(g,m+o),v),wobble:steps>1?(hi-lo)/2:0};
  }

  // A clock fixed to a chamber part, at the research positions and speeds.
  // Spheres spin at −100/s Hz about their axes; a clock on a sphere's surface
  // carries that spin speed too.
  function mounted(c,phase,index,kind) {
    const scene=remember('p'+phase,()=>L.snapshot(c,phase,true)), list=scene.bodies, i=list.indexOf(list.filter(b=>b.type===kind)[index]);
    const body=list[i], v=remember('v'+phase,()=>L.velocities(c,phase))[i];
    if(kind==='core'){
      const out=norm(body.center)?unit(scale(body.center,-1)):[1,0,0];
      return {p:add(body.p,scale(out,c.magnetRadius*1.0001)),v};
    }
    const d=scale(unit(sub(body.center,body.p)),body.r*1.0001);
    const spin=scale(body.axis,-L.TAU*100/c.scale);
    return {p:add(body.p,d),v:add(v,cross(spin,d))};
  }

  function chamberCandidates(c) {
    const list=[];
    const steps=12;
    // Mirror symmetry makes every chamber of a cube equivalent, and every
    // inner (or outer) chamber of the network. One of each class is enough.
    // Level 3: chambers of a central cube, nearest and farthest from the
    // network center (the two central cubes are inversion images).
    let chosen=[0];
    if(c.level===3){
      const first=L.snapshot(c,0,true).bodies.filter(b=>b.type==='core'&&b.cube===0).map(b=>({i:b.chamber,r:norm(b.p)})).sort((a,b)=>a.r-b.r);
      chosen=[first[0].i,first.at(-1).i];
    }
    const fast=c.beta>0&&L.retuned(c.source,'body');
    const speedOf=item=>phase=>{
      const v=mounted(c,phase,item.index,item.kind).v;
      return item.kind==='body'&&fast?L.deficit(c.beta):L.deficit(norm(v)/L.C);
    };
    for(const i of chosen){
      const where=c.level===1?'':c.level===2?' in a cube chamber':' in a central cube';
      const core={kind:'core',index:i};
      list.push({name:'On the central magnet'+where,pointAt:phase=>mounted(c,phase,i,'core').p,motionAt:speedOf(core),carried:true,part:core});
      for(let s=0;s<6;s++){
        const item={kind:'body',index:i*6+s};
        list.push({name:'Riding a heavy sphere'+where,pointAt:phase=>mounted(c,phase,item.index,'body').p,motionAt:speedOf(item),carried:true,part:item});
      }
    }
    // Held at the formation center.
    if(c.level>1)list.push({name:c.level===2?'Held at the cube center':'Held at the network center',pointAt:()=>zero,motion:0});
    return {list,steps};
  }

  function planetCavity(beta,source) {
    const planet=L.configuration(4,beta,false,source);
    return L.gravity(planet,null,0,0,0);
  }

  // A planet's hollow center while it orbits in a ring or binary host.
  function hostedCavity(host,beta,source) {
    let potential=host.primaryMass?host.primaryMass/host.r:0;
    for(let j=1;j<host.count;j++)potential+=host.m/(2*host.r*Math.sin(Math.PI*j/host.count));
    const g=join(planetCavity(beta,source),L.coefficient*potential), motion=L.deficit(host.omega*host.r/L.C);
    return {gravity:g,motion,loss:join(g,motion)};
  }

  function peak(c,tesla,spinHz,deep=false,hosts={}) {
    if(c.level>=10){const m=c.model;return {loss:m.riderLoss,gravity:m.atCenter,magnetic:0,overlap:0,motion:m.motionLoss,wobble:m.riderWobble,p:[m.shown.at(-1),0,m.stacks[0].lift],name:'Riding the top ring (γ = '+m.gamma.toPrecision(3)+(m.turn?', frame turning':'')+')'};}
    if(c.kind==='cluster')return c.model.valid?{loss:c.model.atCenter,gravity:c.model.atCenter,magnetic:0,overlap:0,motion:0,p:zero,name:c.level===9?'Held in the 1 km central cavity':'Held in the central cavity'}:null;
    if(c.kind==='kerr'){const loss=E.readings(c.model,0).hover;return {loss,gravity:loss,magnetic:0,overlap:0,motion:0,p:[c.model.rg*c.model.hover,0,0],name:'Supported hover at 2.2 GM/c²'};}
    const results=[];
    if(c.kind==='chamber'){
      memo=new Map();
      const {list}=chamberCandidates(c), steps=48;
      // Screen with one phase, then average the best few over the cycle.
      const screened=list.map(item=>{
        let score=0;
        for(let k=0;k<4;k++){const ph=k/4;score+=join(gravity(c,L.snapshot(c,ph,true),item.pointAt(ph,0)),item.motionAt?item.motionAt(ph):item.motion||0);}
        return {item,score};
      }).sort((a,b)=>b.score-a.score).slice(0,4);
      for(const {item} of screened){
        const value=averaged(c,steps,item.pointAt,item.motion||0,tesla,spinHz,item.motionAt);
        results.push({...value,name:item.name,p:item.pointAt(0,0),carried:item.carried,part:item.part});
      }
      memo=null;
    }
    if(c.kind==='shell'){
      const value=averaged(c,c.period?24:1,()=>zero,0,tesla,spinHz);
      results.push({...value,name:'Held at the cavity center',p:zero});
    }
    if(c.level===5){
      for(const d of dirs){
        const point=phase=>add(xy(c.r,L.TAU*phase/c.count),scale(d,c.bodyRadius));
        const speed=c.omega*Math.hypot(c.r+d[0]*c.bodyRadius,d[1]*c.bodyRadius);
        const value=averaged(c,24,point,L.deficit(speed/L.C),tesla,spinHz);
        results.push({...value,name:'Carried on a lattice surface',p:point(0),rotates:true});
      }
      const cavity=hostedCavity({...c,primaryMass:0},c.beta,c.source);
      results.push({...cavity,magnetic:0,overlap:0,name:'Carried at a lattice’s hollow center',p:[c.r,0,0],rotates:true});
    }
    if(c.kind==='ring'&&c.primaryRadius){
      const pole=[0,0,c.primaryRadius];
      const ringAverage=averaged(c,24,()=>pole,0,tesla,spinHz);
      results.push({...ringAverage,name:'Held on the central body’s pole',p:pole});
      if(c.level===6){
        const value=hostedCavity(c,c.beta,c.source);
        results.push({...value,magnetic:0,overlap:0,name:'Carried at a planet’s hollow center',p:[c.r,0,0],rotates:true});
      }
      if(c.level===7&&hosts.six){
        const inner=hostedCavity(hosts.six,c.beta,c.source);
        let potential=c.primaryMass/c.r;
        for(let j=1;j<c.count;j++)potential+=c.m/(2*c.r*Math.sin(Math.PI*j/c.count));
        const g=join(inner.gravity,L.coefficient*potential), motion=join(inner.motion,L.deficit(c.omega*c.r/L.C));
        results.push({gravity:g,motion,loss:join(g,motion),magnetic:0,overlap:0,name:'Carried at a planet’s hollow center',p:[c.r,0,0],rotates:true});
      }
      if(deep&&c.coreCenterLoss!=null)results.push({loss:c.coreCenterLoss,gravity:c.coreCenterLoss,magnetic:0,overlap:0,motion:0,name:'Idealized clock inside the dense core',p:zero});
    }
    return results.reduce((best,item)=>!best||item.loss>best.loss?item:best,null);
  }

  function peakPosition(peak,c,time) {
    if(!peak)return null;
    if(peak.part&&c.kind==='chamber'){
      const phase=c.period?time/c.period%1:0;
      return mounted(c,phase,peak.part.index,peak.part.kind).p;
    }
    if(!peak.rotates)return peak.p;
    const a=c.omega*time,x=peak.p[0],y=peak.p[1];
    return [x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a),peak.p[2]];
  }

  // ---- One clock from the chamber up -----------------------------------
  // Follows the same clock through every parent level that holds it. Each
  // step multiplies clock rates, so the totals combine with join().
  function ledger({placement,beta,source,tesla,spinHz,six,seven,galaxyConfig,einsteinConfig,stackConfig,shellConfig}) {
    const planet=L.configuration(4,beta,false,source);
    const rows=[];let total=0;
    const append=(name,value,note,branch=false)=>{
      if(branch){rows.push({name,local:value,increment:null,total:join(total,value),note,branch:true});return;}
      const increment=(1-total)*value;total=join(total,value);rows.push({name,local:value,increment,total,note});
    };
    const r=placement==='cavity'?0:.82*planet.extent;
    let networkMass=0;
    if(placement==='cavity'){
      for(const label of ['1 · Chamber parts','2 · Cube','3 · Network'])rows.push({name:label,local:null,increment:null,total,note:'No equipment at the hollow center.'});
    } else {
      // The clock sits in a piece of the planet's own diamond lattice of
      // cubes (5,050 t chambers), in a central cube.
      const network=L.configuration(3,beta,false,source);
      networkMass=network.mass;
      const rider=placement==='rider', fast=beta>0&&L.retuned(source,'body');
      const samples=Array.from({length:60},(_,i)=>{
        const phase=i/60, scene=L.snapshot(network,phase), live=L.snapshot(network,phase,true);
        const at=mounted(network,phase,0,rider?'body':'core'), point=at.p;
        const mine=b=>b.chamber===0, cube=b=>b.chamber>0&&b.cube===0, rest=b=>b.cube>0;
        const part=test=>L.gravity(network,{bodies:scene.bodies.filter(test)},...point);
        const own=rider&&beta>0?L.gravity(network,{bodies:live.bodies.filter(mine)},...point):part(mine);
        const set=T.build(network,scene,phase*network.period,spinHz,tesla);
        const ownSet={...set,list:set.list.filter(s=>s.group===0),pairs:set.pairs.filter(q=>q.a.group===0&&q.b.group===0)};
        const mag=T.terms(ownSet,null,point), all=T.terms(set,null,point);
        const speed=rider&&fast?L.deficit(beta):L.deficit(norm(at.v)/L.C);
        return [own,part(cube),part(rest),mag.own,mag.overlap,all.magnetic+all.overlap-mag.own-mag.overlap,speed];
      });
      const col=k=>mean(samples.map(row=>row[k]));
      append('1 · Chamber parts',col(0),rider?'Riding a heavy sphere of its own chamber.':'Riding its chamber’s central magnet.');
      append('Magnetic field energy, own chamber',col(3),'Each magnet’s own exterior field and stress at '+rounded(tesla)+' T.');
      append('Magnetic interference, own chamber',col(4),'Where the four magnets’ fields cross. It can add or remove energy.');
      append('2 · Other chambers in the cube',col(1),'Seven neighbouring chambers.');
      append('3 · Other cubes in the network',col(2),(network.cubes-1)+' neighbouring cubes on the diamond lattice ('+network.mode+').');
      append('Magnetic fields of the other chambers',col(5),'Their field energy and overlaps at the clock.');
      append(rider?'Motion of the sphere’s surface':'Motion of the magnet',col(6),rider?'Orbit, breathing, tilts, chamber and network turns, and the sphere’s own spin.':'The magnet sits at its chamber center, which breathes and turns with the network.');
    }
    const bulk=L.gravity(planet,null,r,0,0)*(1-networkMass/planet.mass);
    append('4 · Rest of the planet',bulk,'Spherical density bands, minus the resolved network.');
    const planetSet=T.build(planet,null,0,spinHz,tesla), pm=T.terms(planetSet,{bodies:[]},[r,0,0]);
    append('Magnetic field energy of the planet’s chambers',pm.magnetic*(1-networkMass/planet.mass),'Mirrored chambers cancel each network’s net moment, so the planet has no large-scale field. Each chamber’s local field energy gravitates with it.');
    const binary=L.configuration(5,beta,false,source);
    const binaryLoss=join(L.coefficient*binary.m/(2*binary.r),L.deficit(binary.omega*binary.r/L.C));
    append('5 · Binary host (alternate path)',binaryLoss,'Not added. The ring hierarchy branches from Level 4.',true);
    const hosted=(ring,offset)=>{
      let potential=ring.primaryMass/ring.r;
      for(let j=1;j<ring.count;j++)potential+=ring.m/(2*ring.r*Math.sin(Math.PI*j/ring.count));
      return join(L.coefficient*potential,L.deficit(ring.omega*ring.r/L.C));
    };
    append('6 · Planet’s seven-body ring',hosted(six),'Central mass, six other planets, orbital speed. Ring radius '+distance(six.r)+'.');
    append('7 · Ring’s twelve-ring host',hosted(seven),'Primary, eleven other rings, orbital speed. Orbit radius '+distance(seven.r)+'.');
    if(galaxyConfig?.kind==='cluster'&&galaxyConfig.model.valid){
      const m=galaxyConfig.model, rr=(m.inner+galaxyConfig.extent)/2;
      append('8 · Hollow galaxy host',join(m.loss(rr),L.deficit(m.betaAt(rr))),'Formation on a circular orbit at the mass-median radius, '+rounded(rr/D.PC)+' pc.');
    } else if(galaxyConfig?.kind==='kerr'){
      append('8 · Black-hole orbit (comparison)',E.readings(galaxyConfig.model,0).formation,'Kerr test orbit plus the other eleven formations.');
    } else rows.push({name:'8 · Galactic host',local:null,increment:null,total,note:'The selected galaxy is outside its stability screen.'});
    if(einsteinConfig?.model?.valid){
      const m=einsteinConfig.model, unitName=m.unit===2?'cube':m.unit===3?'diamond network':'planet lattice';
      rows.push({name:'9 · Einstein cluster (alternate path)',local:m.atCenter,increment:null,total,branch:true,
        note:'Not added. Built straight from '+unitName+'s on nested rings; its clock is held in the central cavity.'});
    }
    for(const [config,label] of [[stackConfig,'10 · Held well and ring stack'],[shellConfig,'11 · Held well and stability shell']])if(config?.model){
      const m=config.model;
      rows.push({name:label+' (alternate path)',local:m.riderLoss,increment:null,total,branch:true,
        note:'Not added. A held ball of the planet lattice; the clock rides the top of a '+m.layers+'-ring stack in its cavity.'});
    }
    const earth=E.earthCenter(), solar=join(staticLoss(2*L.coefficient*E.SUN/E.AU),L.deficit(Math.sqrt(L.coefficient*E.SUN/E.AU)));
    return {rows,total,earth:earth.loss,earthSolar:join(earth.loss,solar)};
  }
  const rounded=v=>new Intl.NumberFormat(undefined,{maximumSignificantDigits:3}).format(v);
  const distance=m=>m>=E.AU*.1?rounded(m/E.AU)+' AU':rounded(m/1000)+' km';

  // ---- Tune clock rates at every level -----------------------------------
  function tuner({beta,source,role,alternates,clusterInputs}) {
    const presets=['baseline','compact','wide'];
    const out=[];
    for(let level=1;level<=7;level++){
      const items=(level===1?['baseline']:presets).map(preset=>({preset,...(E.tuning(null,level,beta,preset,role)||{loss:null,note:'Not available'})}));
      if(level===1)items[0].note+=' · one chamber has no layout to change';
      if(level>=6&&role==='held'&&alternates){
        const alt=alternates[level-6];
        items.push({preset:'alternate',loss:alt.surface,note:alt.pass?'Tide-screened ring · spacing check passed':'Tide-screened ring · spacing check failed'});
      }
      out.push({level,items});
    }
    if(role==='held'||role==='near'){
      const radius=D.sparseRadius({...clusterInputs,beta,source},.01);
      const items=[[1,'baseline'],[.6,'compact'],[2.5,'wide']].map(([k,preset])=>{
        const model=D.cluster({...clusterInputs,radius:radius*k,beta,source});
        return {preset,loss:model.valid?(role==='held'?model.atCenter:model.loss(1.06*radius*k)):null,
          note:model.valid?(k<1?'Inside the encounter screen':'Hollow-galaxy cavity')+' · '+rounded(radius*k/D.PC)+' pc':'Fails the circular-orbit screen'};
      });
      out.push({level:8,items});
    }
    return out;
  }

  return {galaxy,einstein,stackWell,frame,gravity,sources,layers,levelEightProbes,peak,peakPosition,planetCavity,ledger,tuner};
})();

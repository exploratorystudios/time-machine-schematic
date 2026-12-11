'use strict';

const levelEight = (() => {
  const L=fieldLab,O=orbitLab,{G,C,TAU,DAY,LIGHT_DAY,coefficient}=L;
  const AU=149597870700,SUN=1.98847e30,YEAR=365.25*DAY;
  const zero=[0,0,0];
  const count=12, angles=Array.from({length:count},(_,i)=>TAU*i/count);
  const add=(a,b)=>a.map((v,i)=>v+b[i]);
  const sub=(a,b)=>a.map((v,i)=>v-b[i]);
  const scale=(p,k)=>p.map(v=>v*k);
  const norm=p=>Math.hypot(...p);
  const xy=(r,a)=>[r*Math.cos(a),r*Math.sin(a),0];
  const average=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
  const staticLoss=(radius,rg,z=0,a=0)=>{
    const x=radius/rg;
    const u=2*x/(x*x+a*a*z*z);
    return u<1?u/(1+Math.sqrt(1-u)):null;
  };
  const join=(a,b)=>a+b-a*b;

  // Test geodesics are independent in the prescribed Kerr field. The planet
  // and ring dimensions enter the physical radius through the tide screen.
  function setup({mass=1e10,spin=.6,inclination=12,limit=.006,margin=1,near=0.5,far=365.25,hover=2.2,rider=0,source='all'}={}) {
    const M=mass*SUN,rg=coefficient*M,i=inclination*Math.PI/180;
    const child=L.configuration(7,rider,false,source),moon=L.configuration(6,rider,false,source);
    const tideRadius=child.extent+child.r*Math.cbrt(2*M/(child.primaryMass*limit));
    const minRadius=Math.max(40*rg,tideRadius,child.extent/Math.sin(Math.PI/count)*1.1);
    const radius=minRadius*margin,x=radius/rg;
    const geodesic=O.kerr(x,spin,i,M);
    const horizon=rg*(1+Math.sqrt(1-spin*spin));
    const delta=hover*hover-2*hover+spin*spin;
    const hoverAcceleration=C*C/rg*Math.sqrt(delta)/(hover*hover*(hover-2));
    const tides=2*M/child.primaryMass*(child.r/(radius-child.extent))**3;
    const structure={mass,M,rg,spin,inclination,i,limit,margin,minRadius,radius,x,geodesic,horizon,hover,hoverAcceleration,tides,rider,child,moon,near,far,source};
    structure.nearDistance=radius+child.extent+near*AU;
    structure.farDistance=Math.max(1.15*structure.nearDistance,far*LIGHT_DAY);
    structure.hill=radius*Math.cbrt(child.mass/(3*M));
    structure.nodal=geodesic?.nodalFrequency?1/Math.abs(geodesic.nodalFrequency):Infinity;
    structure.nearDirection=geodesic?.position(0)||[1,0,0];
    structure.nodeAngles=angles.map((a,j)=>{
      const p=geodesic?.position(-geodesic.cycle*j/count)||[1,0,0];
      return a-Math.atan2(p[1],p[0]);
    });
    return structure;
  }

  function centers(s,t) {
    return angles.map((_,j)=>{
      const [x,y,z]=s.geodesic.position(t-s.geodesic.cycle*j/count);
      const a=s.nodeAngles[j],c=Math.cos(a),d=Math.sin(a);
      return scale([x*c-y*d,x*d+y*c,z],s.radius);
    });
  }

  function compactProbe(s,r=8) { return O.kerr(r,s.spin,s.i,s.M); }

  function edgeProbe(s) {
    let lo=1+Math.sqrt(1-s.spin*s.spin),hi=12;
    for(let i=0;i<40;i++) {
      const r=(lo+hi)/2,p=compactProbe(s,r);
      if(p?.stable)hi=r;else lo=r;
    }
    return compactProbe(s,hi*1.05);
  }

  function centralLoss(config) {
    return join(staticLoss(config.primaryRadius,coefficient*config.primaryMass),
      coefficient*config.count*config.m/Math.hypot(config.r,config.primaryRadius));
  }

  function ringClockLoss({child,moon}) {
    let potential=child.primaryMass/child.r;
    for(let i=1;i<child.count;i++)potential+=child.m/(2*child.r*Math.sin(Math.PI*i/child.count));
    return join(centralLoss(moon),join(coefficient*potential,L.deficit(child.omega*child.r/C)));
  }

  function companionLag(s) {
    return average(Array.from({length:48},(_,i)=>{
      const entries=centers(s,i*s.geodesic.cycle/48);
      return localContribution(s,entries.slice(1),entries[0]);
    }));
  }

  function surfaceLoss(s,p) {
    return staticLoss(norm(p),s.rg,p[2]/norm(p),s.spin);
  }

  function localContribution(s,centers,p) {
    const {child}=s;
    let result=0;
    for(const center of centers)result+=coefficient*child.mass/Math.max(child.extent,norm(sub(p,center)));
    return result;
  }

  function readings(s,t) {
    const {child}=s;
    const p=scale(s.nearDirection,s.nearDistance), fromHole=surfaceLoss(s,p);
    s.hostCompanions??=companionLag(s);
    const configClock=join(s.geodesic.meanLoss,s.hostCompanions);
    const ring=join(configClock,ringClockLoss(s)), surface=join(configClock,centralLoss(child));
    const nearbyExtra=localContribution(s,centers(s,t),p);
    s.clockProbes??={probe8:compactProbe(s)?.meanLoss??null,edge:edgeProbe(s)?.meanLoss??null};
    return {core:surface,ring,formation:configClock,rider:join(surface,L.deficit(s.rider)),
      nearby:join(fromHole,nearbyExtra),nearbyExtra:(1-fromHole)*nearbyExtra,far:join(staticLoss(s.farDistance,s.rg),coefficient*count*child.mass/s.farDistance),
      hover:staticLoss(s.hover*s.rg,s.rg),...s.clockProbes,
      whiteDwarf:staticLoss(9e6,.6*SUN*coefficient),neutron:staticLoss(12e3,1.4*SUN*coefficient)};
  }

  // Restricted multiscale check. The large hole follows its leading
  // differential Newtonian tide along one prescribed Kerr track, and the
  // representative Level 7 subsystem responds with full mutual Newtonian gravity.
  function integrateTide(s,resolution,cycles=24) {
    const {child}=s;
    const mu=child.m/child.primaryMass, mass=[1,...angles.map(()=>mu)];
    const radius=[child.primaryRadius/child.r,...angles.map(()=>child.bodyRadius/child.r)];
    const stepUnit=Math.sqrt(child.r**3/(G*child.primaryMass)), ratio=s.M/child.primaryMass;
    const v=Math.sqrt(1+angles.slice(1).reduce((total,a)=>total+mu/(4*Math.sin(a/2)),0));
    const tilt=s.i, rotate=([x,y,z])=>[x,y*Math.cos(tilt)-z*Math.sin(tilt),y*Math.sin(tilt)+z*Math.cos(tilt)];
    const p=[zero.slice(),...angles.map(a=>rotate(xy(1,a)))];
    const speeds=[zero.slice(),...angles.map(a=>rotate(xy(v,a+Math.PI/2)))];
    p[1]=add(p[1],[300e3/child.r,0,300e3/child.r]);
    const step=TAU/(v*resolution), weight=1/(2-Math.cbrt(2));
    let time=0, worstRadial=0,worstSpacing=0,gap=Infinity,stopAt=0;
    function acceleration(time) {
      const point=scale(s.geodesic.position(time*stepUnit/(1-s.geodesic.meanLoss)),s.radius/child.r);
      const base=scale(point,-ratio/(s.radius/child.r)**3);
      const a=p.map(position=>{
        const d=add(point,position);
        return sub(scale(d,-ratio/norm(d)**3),base);
      });
      for(let i=0;i<p.length;i++)for(let j=i+1;j<p.length;j++) {
        const d=sub(p[j],p[i]), inv=1/norm(d)**3;
        a[i]=add(a[i],scale(d,mass[j]*inv));a[j]=sub(a[j],scale(d,mass[i]*inv));
      }
      return a;
    }
    let force=acceleration(0);
    function propagate(dt) {
      for(let i=0;i<p.length;i++){speeds[i]=add(speeds[i],scale(force[i],dt/2));p[i]=add(p[i],scale(speeds[i],dt));}
      time+=dt;force=acceleration(time);
      for(let i=0;i<p.length;i++)speeds[i]=add(speeds[i],scale(force[i],dt/2));
    }
    const nominal=2*Math.sin(Math.PI/count);
    for(let index=0;index<=cycles*resolution;index++) {
      for(let j=1;j<p.length;j++) {
        worstRadial=Math.max(worstRadial,Math.abs(norm(sub(p[j],p[0]))-1));
        worstSpacing=Math.max(worstSpacing,Math.abs(norm(sub(p[j],p[j%count+1]))/nominal-1));
      }
      for(let j=0;j<p.length;j++)for(let k=j+1;k<p.length;k++)gap=Math.min(gap,norm(sub(p[j],p[k]))-radius[j]-radius[k]);
      stopAt=index/resolution;
      if(gap<=0||index===cycles*resolution)break;
      propagate(step*weight);propagate(step*(1-2*weight));propagate(step*weight);
    }
    return {innerCycles:stopAt,outerCycles:time*stepUnit/((1-s.geodesic.meanLoss)*s.geodesic.cycle),
      gap:gap*child.r,worstSpacing,worstRadial,contact:gap<=0};
  }

  function test(s) {
    let minimum=Infinity;
    for(let k=0;k<200;k++) {
      const points=centers(s,k*s.geodesic.cycle/200);
      for(let i=0;i<count;i++)for(let j=i+1;j<count;j++)minimum=Math.min(minimum,norm(sub(points[i],points[j]))-2*s.child.extent);
    }
    return {minimum,coarse:integrateTide(s,96),fine:integrateTide(s,192)};
  }

  function retained(result) {
    return !result.fine.contact&&!result.coarse.contact&&result.minimum>0&&
      result.fine.worstSpacing<=.10&&result.coarse.worstSpacing<=.10&&
      Math.abs(result.fine.worstSpacing-result.coarse.worstSpacing)<=.01;
  }

  // PREM density polynomials are in g/cm³ with x = r / 6371 km. The
  // potential at the center integrates dm/r, rather than the local force.
  function earthCenter() {
    const layers=[
      [1221.5,[13.0885,0,-8.8381]], [3480,[12.5815,-1.2638,-3.6426,-5.5281]],
      [5701,[7.9565,-6.4761,5.5283,-3.0807]], [5771,[5.3197,-1.4836]],
      [5971,[11.2494,-8.0298]], [6151,[7.1089,-3.8045]], [6346.6,[2.6910,.6924]],
      [6356,[2.9]], [6368,[2.6]], [6371,[1.02]],
    ];
    let from=0,sum=0,mass=0;
    for(const [radius,terms] of layers) {
      const to=radius/6371;
      terms.forEach((a,n)=>{
        sum+=a*(to**(n+2)-from**(n+2))/(n+2);
        mass+=a*(to**(n+3)-from**(n+3))/(n+3);
      });
      from=to;
    }
    return {loss:4*Math.PI*coefficient*1000*6371e3**2*sum,mass:4*Math.PI*1000*6371e3**3*mass};
  }

  function galaxy(rKiloparsecs) {
    const kpc=3.0856775814913673e19, r=rKiloparsecs*kpc,a=15*kpc,mu=coefficient*1e12*SUN;
    return {potential:mu/(r+a),motion:L.deficit(Math.sqrt(mu*r/(r+a)**2))};
  }

  function embedded(s,placement,beta,galactic) {
    const source=s.source??'all';
    const planet=L.configuration(4,beta,false,source),inner=L.configuration(6,beta,false,source),outer=L.configuration(7,beta,false,source);
    const r=placement==='cavity'?0:.82*planet.extent;
    const ledger=[];
    let total=0;
    const append=(name,value,note)=>{
      const increment=(1-total)*value;
      total=join(total,value);
      ledger.push({name,local:value,increment,total,note});
    };
    let moduleMass=0;
    if(placement!=='cavity') {
      const network=L.configuration(3,beta,false,source);
      moduleMass=network.mass;
      const rider=placement==='rider';
      const byGroup=Array.from({length:96},(_,i)=>{
        const phase=i/96,scene=L.snapshot(network,phase);
        const live=L.snapshot({...network,beta:0},phase).bodies;
        const core=live.find(b=>b.type==='core');
        let point=add(core.p,scale(norm(core.center)?scale(core.center,-1/norm(core.center)):[1,0,0],network.magnetRadius)),ownField=0;
        if(rider) {
          const body=live.find(b=>b.type==='body');
          const radius=sub(body.p,body.center);
          point=add(body.p,scale(radius,-body.r/norm(radius)));
          if(beta>0) {
            const smoothed=scene.bodies.find(b=>b.chamber===0&&b.type==='average');
            if(smoothed)ownField=coefficient*(body.m/body.r-smoothed.m/(6*norm(sub(point,body.center))));
          }
        }
        const block=scene.bodies.length/48;
        const groups=[b=>b.chamber===0,b=>b.chamber>0&&b.cube===0,b=>b.cube>0].map(test=>
          L.gravity(network,{bodies:scene.bodies.filter(test)},...point));
        return [...groups,L.magnetic(network,phase,...point,1),ownField];
      });
      append('1 · Chamber parts',average(byGroup.map(row=>row[0]+row[4])),rider?'Clock on a chosen orbiting mass. Its local self-gravity uses rest mass.':'Clock held on the central magnet surface.');
      append('Central magnet’s field energy',average(byGroup.map(row=>row[3])),'Exterior field and stresses for an ideal 1 T dipole.');
      append('2 · Other chambers in the cube',average(byGroup.map(row=>row[1])),'Seven neighboring chambers.');
      append('3 · Other cubes in the network',average(byGroup.map(row=>row[2])),'Forty neighboring chambers.');
      if(rider)append('Local driven motion',L.deficit(beta),'Special-relativistic lag at the selected speed of the mounted clock.');
    } else {
      for(const [level,label] of [[1,'Chamber parts'],[2,'Cube'],[3,'Network']])
        ledger.push({name:level+' · '+label,local:null,increment:null,total,note:'No equipment at the hollow center. The surrounding modules enter at Level 4.'});
    }
    const bulk=L.gravity(planet,L.snapshot(planet,0),r,0,0)*(1-moduleMass/planet.mass);
    append('4 · Rest of the planet',bulk,'Spherical density bands. The resolved local network’s mass is reserved.');
    const phaseAverage=fn=>average(Array.from({length:64},(_,i)=>fn(TAU*i/64)));
    const period5=L.configuration(5,beta,false,source);
    const binaryExtra=coefficient*period5.m*phaseAverage(a=>1/norm(add([2*period5.r,0,0],xy(r,a))));
    const binaryLoss=join(binaryExtra,L.deficit(period5.omega*period5.r/C));
    ledger.push({name:'5 · Binary comparison',local:binaryLoss,increment:null,total:join(total,binaryLoss),
      note:'Alternate host for the same planet. The ring path branches from Level 4.'});
    const hosted=(ring,offsets)=>{
      const external=average(offsets.map(offset=>{
        const point=add([ring.r,0,0],offset);
        let potential=ring.primaryMass/norm(point);
        for(let j=1;j<ring.count;j++)potential+=ring.m/norm(sub(point,xy(ring.r,TAU*j/ring.count)));
        return potential;
      }));
      return join(coefficient*external,L.deficit(ring.omega*ring.r/C));
    };
    const planetOffsets=Array.from({length:24},(_,i)=>xy(r,TAU*i/24));
    const ringOffsets=Array.from({length:24},(_,i)=>xy(inner.r,TAU*i/24)).flatMap(p=>planetOffsets.map(q=>add(p,q)));
    append('6 · Planet’s seven-body ring',hosted(inner,planetOffsets),'Central mass, the other planets, and the planet’s orbital speed.');
    append('7 · Ring’s twelve-ring host',hosted(outer,ringOffsets),'Larger primary, other rings, and the ring’s orbital speed.');
    append('8 · Formation’s black-hole orbit',s.geodesic.meanLoss,'Exact test orbit supplies the bulk factor. Inner velocities are phase-averaged.');
    s.hostCompanions??=companionLag(s);
    append('Other Level 7 formations',s.hostCompanions,'Orbit-averaged weak contribution from the eleven other formations.');
    if(galactic)append('Galactic background',galaxy(0).potential,'Finite spherical galaxy example. The formation orbits the central hole inside it.');
    const earth=earthCenter(), solar=join(staticLoss(AU,coefficient*SUN),L.deficit(Math.sqrt(coefficient*SUN/AU)));
    const g=galaxy(8.2);
    const normalEarth=join(join(earth.loss,solar),galactic?join(g.potential,g.motion):0);
    const fars=readings(s,0).far;
    return {ledger,total,earth,normalEarth,solar,galacticEarth:join(g.potential,g.motion),
      far:galactic?join(fars,galaxy(s.farDistance/3.0856775814913673e19).potential):fars};
  }

  // Closer or wider formations scale the breathing positions. A layout is
  // kept only if the chamber envelopes stay apart through the whole cycle.
  function chamberLayout(level,beta,arrangement,original=false) {
    const base=L.configuration(level,beta,original), spread=level===1?1:arrangement;
    const config={...base,spread};
    let extent=0;
    for(let k=0;k<40;k++){
      const centers=L.placements(config,base.period*k/40).map(p=>p.c);
      for(const c of centers)extent=Math.max(extent,norm(c));
      if(level>1)for(let i=0;i<centers.length;i++)for(let j=i+1;j<centers.length;j++)
        if(norm(sub(centers[i],centers[j]))<2*base.envelope)return null;
    }
    const centers=L.placements(config,0).map(p=>p.c);
    return {...config,centers,extent:extent+base.envelope,magnetCenter:centers[0]};
  }

  function lowLevels(level,beta,arrangement,role,original) {
    const tuned=chamberLayout(level,beta,arrangement,original&&level===1);
    if(!tuned)return null;
    const {extent,magnetRadius}=tuned;
    const point=role==='near'?[extent*1.015,0,0]:level===1?[magnetRadius,0,0]:zero;
    const values=Array.from({length:96},(_,i)=>L.gravity(tuned,L.snapshot(tuned,i/96),...point));
    return {loss:average(values),note:role==='near'?'Held just outside the envelope':level===1?'Held on the magnet surface':'Held at the center'};
  }

  function lowerConfiguration(level,beta,multiplier) {
    const original=L.configuration(level,beta);
    if(level===4) {
      const r=original.extent,cavity=r*(multiplier===1?.25:multiplier<1?.15:.4),boundary=(cavity+r)/2;
      const mass=original.mass, volume=4*Math.PI/3*((boundary**3-cavity**3)+.6*(r**3-boundary**3));
      return {...original,bands:[[cavity,boundary,mass/volume],[boundary,r,.6*mass/volume]]};
    }
    if(level<5)return original;
    const c=original, companion=level===5?c.m:c.primaryMass;
    const separation=level===5?2:1;
    const tidal=c.bodyRadius*Math.cbrt(2*companion/(.01*(level===7?c.m/1.035:c.m)))/separation;
    const min=Math.max(tidal,c.primaryRadius+c.bodyRadius*1.1,c.bodyRadius/Math.sin(Math.PI/c.count)*1.1);
    const r=Math.max(min,c.r*multiplier);
    const orbitRate=c.omega*(c.r/r)**1.5;
    return {...c,r,omega:orbitRate,extent:r+c.bodyRadius};
  }

  function arrangementFactor(level,preset) {
    return {baseline:1,compact:level===7?.045:level>=5?.58:.75,wide:1.3}[preset];
  }

  function inspection(level,beta,preset,lightDays,original,tesla,alternate) {
    const multiplier=arrangementFactor(level,preset);
    const c=alternate??(level<4?chamberLayout(level,beta,multiplier,original&&level===1):lowerConfiguration(level,beta,multiplier));
    if(!c)return null;
    const steps=c.kind==='shell'?1:192;
    const left=c.kind==='chamber'&&level===1?[c.magnetRadius,0,0]:
      c.kind==='shell'?[0,0,0]:[0,0,c.primaryRadius||0];
    const exterior=Math.max(c.extent*1.015,preset==='baseline'?c.near:0);
    const far=Math.max(10*c.extent,lightDays*LIGHT_DAY);
    const points=[left,[exterior,0,0]];
    const all=points.map(p=>{
      let gravity=0,magnetic=0;
      for(let i=0;i<steps;i++){
        const phase=i/steps;
        gravity+=L.gravity(c,L.snapshot(c,phase),...p);
        magnetic+=L.magnetic(c,phase,...p,tesla)??0;
      }
      gravity/=steps;magnetic/=steps;
      if(p===left&&c.primaryRadius){
        const rg=coefficient*c.primaryMass;
        gravity=join(staticLoss(c.primaryRadius,rg),gravity-rg/c.primaryRadius);
      }
      return {loss:join(gravity,magnetic),gravity,magnetic};
    });
    const gammaLoss=L.deficit(beta);
    const farGravity=staticLoss(far,coefficient*c.mass);
    const farMagnetic=L.magnetic(c,1/8,far,0,0,tesla)??0;
    const held=['','Central magnet surface','Cube center','Network center','Hollow planet center',
      'Binary barycenter','Level 6 central-mass surface','Level 7 central-mass surface'][level];
    return {c,exterior,far,held,clocks:[all[0],all[1],{loss:join(farGravity,farMagnetic),gravity:farGravity,magnetic:farMagnetic},
      {loss:join(all[1].loss,gammaLoss),gravity:all[1].gravity,magnetic:all[1].magnetic,motion:gammaLoss}]};
  }

  function tuning(s,level,beta,preset,role,original=false) {
    const multiplier=arrangementFactor(level,preset);
    const driven=(gravity,note)=>({loss:join(gravity,L.deficit(beta)),contribution:gravity,note});
    if(level===8) {
      const radiusFactor=preset==='compact'?1:preset==='wide'?2.5:1.5;
      const model=setup({...s,mass:s.mass,margin:radiusFactor});
      const hosted=join(model.geodesic.meanLoss,companionLag(model));
      if(role==='free')return {loss:hosted,note:'Formation barycenter in free orbit'};
      if(role==='driven')return driven(join(hosted,centralLoss(model.child)),'Driven clock inside the orbiting formation');
      if(role==='near')return {loss:average(Array.from({length:360},(_,i)=>{
        const point=scale(model.nearDirection,model.nearDistance),now=i*model.geodesic.cycle/360;
        return join(surfaceLoss(model,point),localContribution(model,centers(model,now),point));
      })),note:'Held outside the formation’s orbit'};
      return {loss:join(hosted,centralLoss(model.child)),note:'Standing on the orbiting Level 7 core'};
    }
    if(level<4&&role!=='driven')return role==='free'?null:lowLevels(level,beta,multiplier,role,original);
    if(level<4) {
      const anchor=lowLevels(level,beta,multiplier,'near',original);
      return anchor?driven(anchor.loss,'Driven probe at the exterior reference'):null;
    }
    const c=lowerConfiguration(level,beta,multiplier), ring=level>=5;
    if(role==='free') {
      // Nonspherical levels use a monopole at three enclosing radii.
      const r=c.extent*3;
      const u=3*coefficient*c.mass/r;
      return {loss:u/(1+Math.sqrt(1-u)),note:level===4?'Spherical exterior orbit':'Exterior monopole comparison orbit'};
    }
    let p;
    if(role==='near')p=[c.extent*1.015,0,0];
    else if(level===4)p=[c.bands[0][0],0,0];
    else if(level===5)p=[0,0,0];
    else p=[c.primaryRadius,0,0];
    if(role==='driven')p=[c.extent*1.015,0,0];
    const n=ring?192:1;
    const gravity=average(Array.from({length:n},(_,i)=>L.gravity(c,L.snapshot(c,i/n),...p)));
    if(role==='driven')return driven(gravity,'Driven probe outside the envelope');
    return {loss:gravity,note:role==='near'?'Held outside the envelope':
      level===4?'Held at inner cavity wall':level===5?'Held at the binary barycenter':'Standing on central mass'};
  }

  return {AU,SUN,YEAR,count,setup,centers,readings,test,retained,tuning,compactProbe,edgeProbe,surfaceLoss,localContribution,join,norm,
    embedded,earthCenter,galaxy,inspection};
})();

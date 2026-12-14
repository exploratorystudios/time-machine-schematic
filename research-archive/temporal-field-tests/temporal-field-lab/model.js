'use strict';

const fieldLab = (() => {
  const G = 6.67430e-11, C = 299792458, MU0 = 1.25663706212e-6;
  const TAU = 2*Math.PI, DAY = 86400, LIGHT_DAY = C*DAY, AU = 149597870700;
  const coefficient = G/C**2;
  const chamberMass = 5050000, planetRadius = 6371.0084e3;
  const vInner = 4*Math.PI/3*(.625**3-.25**3)*planetRadius**3;
  const vOuter = 4*Math.PI/3*(1-.625**3)*planetRadius**3;
  const basis = [[1,0,0],[0,1,0],[0,0,1]];
  const X = basis[0], Y = basis[1], Z = basis[2], DIAG = [1/Math.sqrt(3),1/Math.sqrt(3),1/Math.sqrt(3)];
  const magnetTracks = [.13,.09,.17];
  const signs = [-1,1];
  const earthLag = 3600*3.986004418e14/(6371008.4*C**2);
  const circlePoint = (r,a) => [r*Math.cos(a),r*Math.sin(a),0];
  const norm = p => Math.hypot(...p);
  const cross = ([a,b,c],[x,y,z]) => [b*z-c*y,c*x-a*z,a*y-b*x];
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const scale = (a,k) => a.map(v=>v*k);
  const plus = (a,b) => a.map((v,i)=>v+b[i]);
  const deficit = beta => beta**2/(1+Math.sqrt(1-beta**2));
  const fractions = {all:40.3/40.4,magnets:.3/40.4,spheres:40/40.4};
  const kineticFactor = beta => deficit(beta)/Math.sqrt(1-beta**2);
  const load = (beta,source='all') => fractions[source]*kineticFactor(beta);
  const retuned = (source,type) => type!=='core'&&(source==='all'||source==='magnets'&&type==='magnet'||source==='spheres'&&type==='body');
  const cache = new Map();

  // ---- The base chamber, exactly as in the research record ---------------
  // rotating_chambers_temporal_fields_report.html §6–7 and all_axis_chamber.py.
  // Rodrigues rotation of v about unit axis k by angle a.
  function rot(v,k,a) {
    const c = Math.cos(a), s = Math.sin(a), kv = cross(k,v), d = dot(k,v)*(1-c);
    return [v[0]*c+kv[0]*s+k[0]*d, v[1]*c+kv[1]*s+k[1]*d, v[2]*c+kv[2]*s+k[2]*d];
  }
  const sphereRadius = .07*Math.cbrt(2/3);           // 0.06115 m at s = 1
  const envelope = .35+.05+sphereRadius;              // 0.46115 m at s = 1
  const radialPhases = {fixed:[0,0,0],sync:[0,0,0],alternating:[0,Math.PI,0],traveling:[0,TAU/3,2*TAU/3]};
  const magnetPlanes = [[.13,X,Y,X,Z],[.09,Y,Z,Z,X],[.17,Z,X,Z,X]];   // radius, b, d, first axis k, second axis k2
  const research = {s:5,pattern:'traveling',mass:5050000,cycle:5};

  // Ten solids of one chamber at time t, in the chamber's own frame.
  // u = t/s. The whole chamber turns by Q = Rx(2π·10u) Rz(2π·10u).
  function chamberLocal(t,s,pattern=research.pattern,precessionHz=null) {
    const u = t/s, turn = TAU*10*u;
    const Q = v => rot(rot(v,Z,turn),X,turn);
    const amp = pattern==='fixed'?0:.05, phases = radialPhases[pattern]||radialPhases.traveling;
    const out = [];
    const z2 = TAU*2*u, spinAxis = rot(DIAG,Z,z2);
    for (let i=0;i<3;i++) {
      const radius = .35+amp*Math.cos(TAU*u+phases[i]);
      let e = rot(rot(basis[i],DIAG,TAU*10*u),Z,z2);
      const tiltX = .09*Math.sin(TAU*.8*u+i*TAU/3), tiltZ = .12*Math.sin(TAU*1.1*u+i*TAU/3);
      e = rot(rot(e,Z,tiltZ),X,tiltX);
      const n = Q(rot(rot(spinAxis,Z,tiltZ),X,tiltX)), q = Q(e);
      for (const sign of signs) out.push({type:'body',p:scale(q,sign*radius*s),n,r:sphereRadius*s,share:40/6/40.4,pair:i,sign});
    }
    const central = rot([Math.SQRT1_2,0,Math.SQRT1_2],Z,precessionHz==null?TAU*10*u:TAU*precessionHz*t);
    out.push({type:'core',p:[0,0,0],n:Q(central),r:.01*s,share:.1/40.4});
    magnetPlanes.forEach(([radius,b,d,k,k2],i) => {
      const theta = TAU*10*u+i*TAU/3, second = TAU*(1.3+.2*i)*u;
      const p = rot(rot(plus(scale(b,radius*Math.cos(theta)),scale(d,radius*Math.sin(theta))),k,z2),k2,second);
      const n = rot(rot(cross(b,d),k,z2),k2,second);
      out.push({type:'magnet',p:scale(Q(p),s),n:Q(n),r:Math.SQRT2*.01*s,share:.1/40.4,track:radius*s,plane:i});
    });
    return out;
  }

  // The whole-chamber rotation Q at time t.
  function chamberFrame(t,s) {
    const turn = TAU*10*t/s;
    return v => rot(rot(v,Z,turn),X,turn);
  }

  // ---- The cube and the network -------------------------------------------
  // Level 2: eight mirrored chambers at (±A, ±A, ±B) (moving_clock_network.py).
  // Level 3: six mirrored cubes, generated from (L+qB, A, A) by the 24 signed
  // cyclic permutations (hierarchical_clock_network.py). A, B and L breathe at
  // 0.2 Hz. The whole formation turns at 0.5 Hz about Z and 0.4 Hz about X.
  const matrixOf = (signsRow,j) => [0,1,2].map(r=>[0,1,2].map(c=>c===(r+j)%3?signsRow[c]:0));
  const multiply = (A,B) => A.map(row=>[0,1,2].map(c=>row[0]*B[0][c]+row[1]*B[1][c]+row[2]*B[2][c]));
  const apply = (M,v) => M.map(row=>row[0]*v[0]+row[1]*v[1]+row[2]*v[2]);
  const determinant = M => M[0][0]*(M[1][1]*M[2][2]-M[1][2]*M[2][1])-M[0][1]*(M[1][0]*M[2][2]-M[1][2]*M[2][0])+M[0][2]*(M[1][0]*M[2][1]-M[1][1]*M[2][0]);
  const diag = d => [[d[0],0,0],[0,d[1],0],[0,0,d[2]]];
  const octants = []; for (const a of signs) for (const b of signs) for (const c of signs) octants.push([a,b,c]);
  const networkSlots = [];
  // Each run of eight is one cube; inner chambers (q = −1) come first.
  for (let j=0;j<3;j++) for (const s0 of [1,-1]) for (const q of [-1,1]) for (const s1 of signs) for (const s2 of signs) {
    const op = matrixOf([s0,s1,s2],j), M = multiply(op,diag([q,1,1]));
    networkSlots.push({op,M,q,det:determinant(M)});
  }
  const cubeSlots = octants.map(S=>({S,M:diag(S),det:S[0]*S[1]*S[2]}));

  // ---- Level 3 v2: cubes on a diamond lattice ----------------------------
  // Each cube's four bonded neighbours sit on the other sublattice. Clusters
  // are the closed shells around a bond midpoint, so they are inversion
  // symmetric and hold equal numbers of cubes on each sublattice.
  // "flipped": the second sublattice runs half a breathing cycle (2.5 s) later,
  // so neighbouring cubes breathe in antiphase and can sit closer.
  // pulse: the whole planet lattice breathes by ±pulse over pulsePeriod.
  // ±1% stays inside the 0.2 m (1.2%) clearance margin of the bonds.
  const network = {layout:'diamond',mode:'flipped',size:56,margin:.2,pulse:0,pulsePeriod:86400};
  // Smallest bond length that keeps every chamber envelope apart through the
  // whole motion (measured over 10 s, including each cube's own rotation).
  const minimumBond = {flipped:16.736,'in step':17.810};
  const bondLength = (mode=network.mode) => minimumBond[mode]+network.margin;
  const diamondCache = new Map();
  function diamondSites(n) {
    if (diamondCache.has(n)) return diamondCache.get(n);
    const a = 4/Math.sqrt(3), fcc = [[0,0,0],[0,.5,.5],[.5,0,.5],[.5,.5,0]], sites = [];
    for (let i=-6;i<=6;i++) for (let j=-6;j<=6;j++) for (let k=-6;k<=6;k++) for (const f of fcc) for (const sub of [0,1]) {
      const p = [i+f[0]+sub*.25-.125,j+f[1]+sub*.25-.125,k+f[2]+sub*.25-.125].map(v=>v*a);
      sites.push({p,sub,r:norm(p)});
    }
    sites.sort((x,y)=>x.r-y.r||x.sub-y.sub||x.p[0]-y.p[0]||x.p[1]-y.p[1]||x.p[2]-y.p[2]);
    // Round up to a closed shell.
    let count = n;
    while (count<sites.length && Math.abs(sites[count].r-sites[count-1].r)<1e-9) count++;
    const out = sites.slice(0,count);
    diamondCache.set(n,out);
    return out;
  }
  function setNetwork(options) {
    Object.assign(network,options);
    cache.clear();
  }
  function breathing(t) {
    const a = TAU*.2*t;
    return {A:3.5+.7*Math.cos(a),B:3.5+.7*Math.cos(a+TAU/3),L:16+2*Math.cos(a+2*TAU/3)};
  }
  // Chamber placements of one research cube about its own center at time t.
  function cubePlacements(t,still=false) {
    const {A,B} = breathing(t), turn = still?(v=>v):formationTurn(t);
    return cubeSlots.map(({S,M,det})=>{
      const cols = [0,1,2].map(k=>turn([M[0][k],M[1][k],M[2][k]]));
      return {c:turn([S[0]*A,S[1]*A,S[2]*B]),M:[0,1,2].map(r=>cols.map(col=>col[r])),det};
    });
  }
  function formationTurn(t) {
    const z = TAU*.5*t, x = TAU*.4*t;
    return v => rot(rot(v,Z,z),X,x);
  }
  // Chamber placements at time t: center, local transform M and det(M).
  // The Hyper Time Cube: twelve base chambers on the corners of an icosahedron, 7 m from the centre.
  // The whole chambers slide ±0.25 m toward and away from the centre in step with the spheres'
  // in-sync breath (same phase, same 0.26c peak), so the cube breathes as one Temporal Emitter.
  const PHI = (1+Math.sqrt(5))/2, HYPER_RADIUS = 7, HYPER_STROKE = .25;
  const icosahedron = [[0,1,PHI],[0,-1,PHI],[0,1,-PHI],[0,-1,-PHI],[1,PHI,0],[-1,PHI,0],[1,-PHI,0],[-1,-PHI,0],
    [PHI,0,1],[-PHI,0,1],[PHI,0,-1],[-PHI,0,-1]].map(v=>scale(v,1/Math.hypot(...v)));
  function placements(config,t) {
    const level = config.level, spread = config.spread||1;
    if (config.hyper && !config.detail) {
      const s = research.s, radius = HYPER_RADIUS+(config.still?0:HYPER_STROKE*Math.cos(TAU*t/s));
      return icosahedron.map((v,i)=>({c:scale(v,radius),M:diag([1,1,1]),det:1,vertex:i,time:t}));
    }
    if (level===1 || config.detail) return [{c:[0,0,0],M:diag([1,1,1]),det:1}];
    const {A,B,L} = breathing(t), turn = config.still?(v=>v):formationTurn(t);
    const toWorld = (c,M,det) => {
      const cols = [0,1,2].map(k=>turn([M[0][k],M[1][k],M[2][k]]));
      return {c:turn(scale(c,spread)),M:[0,1,2].map(r=>cols.map(col=>col[r])),det};
    };
    if (level===2) return cubeSlots.map(({S,M,det})=>({...toWorld([S[0]*A,S[1]*A,S[2]*B],M,det),cube:0,time:t}));
    if ((config.layout||network.layout)==='research')
      return networkSlots.map(({op,M,q,det},i)=>({...toWorld(apply(op,[L+q*B,A,A]),M,det),cube:Math.floor(i/8),time:t}));
    // Diamond network: each cube turns and breathes about its own center.
    const mode = config.mode||network.mode, d = (config.bond||bondLength(mode))*spread;
    const out = [];
    diamondSites(config.size||network.size).forEach((site,k) => {
      const time = t+(mode==='flipped'&&site.sub?research.cycle/2:0), center = scale(site.p,d);
      for (const q of cubePlacements(time,config.still)) out.push({c:plus(center,q.c),M:q.M,det:q.det,cube:k,sub:site.sub,cubeCenter:center,time});
    });
    return out;
  }
  function chamberCenters(level,t=0,hyper=false) {
    return placements({level,hyper},t).map(p=>p.c);
  }

  function ring(count,r,m,bodyRadius,primaryMass,primaryRadius,near) {
    let neighbors = 0;
    for (let i=1;i<count;i++) neighbors+=1/(4*Math.sin(Math.PI*i/count));
    const omega = Math.sqrt(G*(primaryMass+m*neighbors)/r**3);
    return {count,r,m,bodyRadius,primaryMass,primaryRadius,near,omega,extent:r+bodyRadius,
      mass:primaryMass+count*m,period:TAU/(count*omega)};
  }

  function configuration(level, beta, detail=false, source='all', hyper=false) {
    hyper = hyper && level===1 && !detail;
    const key = [level,beta,detail,source,network.layout,network.mode,network.size,network.pulse,hyper].join('/');
    if (cache.has(key)) return cache.get(key);
    const extra = load(beta,source);
    // Planets are spherical cut-outs of the same diamond lattice of cubes:
    // eight 5,050 t chambers per site, 3√3/(8d³) sites per m³.
    const rho0 = 3*Math.sqrt(3)*chamberMass/bondLength()**3;
    const planetMass = rho0*(vInner+vOuter);
    const planet = planetMass*(1+extra), core6 = 200*planetMass, core7 = 1000*(core6+7*planetMass);
    let config;
    if (level<=3 || detail) {
      // Level 1 is the research's large chamber (s = 5) with the 1,000× mass
      // multiplier: 5,050 t. detail = the original 40.4 kg, s = 1 chamber.
      const scale = detail?1:research.s;
      const unitMass = detail?40.4:chamberMass;
      const lvl = detail?1:level;
      const probe = {level:lvl,detail,hyper};
      let extent = 0;
      for (let k=0;k<40;k++) for (const p of placements(probe,research.cycle*k/40)) extent=Math.max(extent,norm(p.c));
      extent += envelope*scale;
      const centers = chamberCenters(lvl,0,hyper);
      config = {level:lvl,kind:'chamber',detail,scale,unitMass,centers,extent,beta,extra,period:research.cycle*scale/research.s,
        layout:network.layout,mode:network.mode,size:network.size,bond:bondLength(),cubes:lvl===3?new Set(placements(probe,0).map(p=>p.cube)).size:lvl===2?1:0,
        pattern:research.pattern,envelope:envelope*scale,
        mass:unitMass*centers.length*(1+extra),near:detail?.5:[0,2.4,8.5,24.5][level],
        magnetic:true,magnetCenter:centers[0],magnetRadius:.01*scale,hyper};
      config.near=Math.max(config.near,1.005*extent);
    } else if (level===4) {
      const rho = rho0*(1+extra);
      config = {kind:'shell',level,beta,extra,extent:planetRadius,near:planetRadius+300e3,mass:planet,
        // Every cube in the lattice breathes on the 5 s research cycle, so the
        // planet plays on that cycle; a breathing planet plays over its day.
        period:network.pulse?network.pulsePeriod:research.cycle,pulse:network.pulse,mode:network.mode,
        bond:bondLength(),density:rho,lattice:'diamond',
        bands:[[.25*planetRadius,.625*planetRadius,rho],[.625*planetRadius,planetRadius,rho]]};
    } else if (level===5) {
      config = {kind:'ring',level,beta,extra,...ring(2,30e6,planet,planetRadius,0,0,43e6)};
    } else if (level===6) {
      config = {kind:'ring',level,beta,extra,...ring(7,300e6,planet,planetRadius,core6,60e6,300e6+planetRadius+10e6)};
    } else {
      const radius = AU/(2*Math.sin(Math.PI/12));
      const envelope = 300e6+planetRadius;
      config = {kind:'ring',level,beta,extra,...ring(12,radius,core6+7*planet,envelope,core7,350e6,radius+envelope+500e6)};
    }
    config.source=source;
    if (cache.size>64) cache.clear();
    cache.set(key,config);
    return config;
  }

  function spherePotential(m,r,s) {
    return m*(r>=s?1/r:(3-(r/s)**2)/(2*s));
  }

  function shellPotential(m,r,s) {
    return m/Math.max(r,s);
  }

  function bandPotential(r,a,b,density) {
    const inner = r>a ? (Math.min(r,b)**3-a**3)/(3*r) : 0;
    const outer = r<b ? (b*b-Math.max(r,a)**2)/2 : 0;
    return 4*Math.PI*density*(inner+outer);
  }

  function snapshot(config,phase,preview=false) {
    const angle = config.kind==='ring'?TAU*phase/config.count:TAU*phase;
    const bodies = [];
    const {level,kind,m,r,bodyRadius,primaryMass,primaryRadius,scale:s,beta} = config;
    if (kind==='shell') return {angle,bodies,scale:1+(config.pulse||0)*Math.cos(TAU*phase)};
    if (kind==='ring') {
      if (primaryMass) bodies.push({p:[0,0,0],m:primaryMass,r:primaryRadius,type:'core'});
      for (let i=0;i<config.count;i++) bodies.push({p:circlePoint(r,angle+TAU*i/config.count),m,r:bodyRadius,type:level===7?'ring':'planet'});
    }
    if (kind==='chamber') {
      const t = phase*config.period;
      const sphereMass = 40/6/40.4*config.unitMass, magnetMass = .1/40.4*config.unitMass;
      const gamma = 1/Math.sqrt(1-beta**2);
      const fastSpheres = beta>0&&retuned(config.source,'body')&&!preview;
      const fastMagnets = beta>0&&retuned(config.source,'magnet')&&!preview;
      const locals = new Map();
      const localAt = time => { if(!locals.has(time)) locals.set(time,chamberLocal(time,s,config.pattern,config.precessionHz)); return locals.get(time); };
      const groups = [];
      placements(config,t).forEach(({c,M,det,cube,sub,cubeCenter,time},i) => {
        const local = localAt(time??t);
        if (cube!=null && (!groups.length || groups.at(-1).cube!==cube)) groups.push({cube,sub,center:cubeCenter||[0,0,0],start:bodies.length});
        const world = part => plus(c,apply(M,part.p));
        for (const part of local) {
          if (part.type==='body'&&fastSpheres) continue;
          if (part.type==='magnet'&&fastMagnets) continue;
          // Magnetic moments are axial vectors: a mirrored chamber flips them.
          const axis = scale(apply(M,part.n),det);
          bodies.push({p:world(part),m:part.share*config.unitMass,r:part.r,type:part.type,axis,chamber:i,cube,sub,pair:part.pair,plane:part.plane,track:part.track,center:c});
        }
        if (fastSpheres) bodies.push({p:c,m:6*sphereMass*gamma,r:.35*s,type:'average',shell:true,chamber:i,cube});
        if (fastMagnets) for (const track of magnetTracks) bodies.push({p:c,m:magnetMass*gamma,r:track*s,type:'average',shell:true,chamber:i,cube});
      });
      // Far from a cube, its 80 solids act through their mass and quadrupole.
      // A cube is inversion symmetric, so odd moments vanish and the error is
      // of order (cube size / distance)^4.
      if (groups.length>8) {
        groups.forEach((g,k)=>{g.end=k+1<groups.length?groups[k+1].start:bodies.length;});
        for (const g of groups) {
          let m=0; const Q=[[0,0,0],[0,0,0],[0,0,0]]; let R=0;
          for (let i=g.start;i<g.end;i++){
            const b=bodies[i], r=[b.p[0]-g.center[0],b.p[1]-g.center[1],b.p[2]-g.center[2]], r2=dot(r,r);
            m+=b.m; R=Math.max(R,Math.sqrt(r2)+b.r);
            for(let x=0;x<3;x++)for(let y=0;y<3;y++)Q[x][y]+=b.m*(3*r[x]*r[y]-(x===y?r2:0));
          }
          Object.assign(g,{m,Q,R});
        }
        return {angle,bodies,groups};
      }
    }
    return {angle,bodies};
  }

  function gravity(config,scene,x,y,z=0) {
    if (config.kind==='shell') {
      // A breathing lattice keeps its mass: radii scale by s, density by 1/s³.
      const r = Math.hypot(x,y,z), k = scene&&scene.scale||1;
      return coefficient*config.bands.reduce((sum,[a,b,rho])=>sum+bandPotential(r,a*k,b*k,rho/k**3),0);
    }
    let sum = 0;
    const one = body => {
      const p = body.p, dx=x-p[0],dy=y-p[1],dz=z-p[2];
      const d = Math.sqrt(dx*dx+dy*dy+dz*dz);
      return body.shell?shellPotential(body.m,d,body.r):spherePotential(body.m,d,body.r);
    };
    if (scene.groups && scene.bodies.length===scene.groups.at(-1).end) {
      for (const g of scene.groups) {
        const dx=x-g.center[0],dy=y-g.center[1],dz=z-g.center[2], d=Math.sqrt(dx*dx+dy*dy+dz*dz);
        if (d>2.5*g.R) {
          const n=[dx/d,dy/d,dz/d], Q=g.Q;
          let q=0; for(let i=0;i<3;i++)for(let j=0;j<3;j++)q+=Q[i][j]*n[i]*n[j];
          sum += g.m/d+q/(2*d*d*d);
        } else for (let i=g.start;i<g.end;i++) sum+=one(scene.bodies[i]);
      }
      return coefficient*sum;
    }
    for (const body of scene.bodies) sum+=one(body);
    return coefficient*sum;
  }

  // Body velocities by central difference of the prescribed motion.
  function velocities(config,phase,preview=true) {
    const h = 1e-4, dt = 2*h*config.period;
    const a = snapshot(config,phase-h,preview).bodies, b = snapshot(config,phase+h,preview).bodies;
    return a.map((body,i)=>scale(plus(b[i].p,scale(body.p,-1)),1/dt));
  }

  // Exterior dipole energy and the trace of its Maxwell stresses contribute
  // to the near-zone lapse. The omitted interior and supports are not inferred.
  function magnetic(config,phase,x,y,z,tesla) {
    if (!config.magnetic) return null;
    const core = snapshot(config,phase,true).bodies.find(b=>b.type==='core');
    return dipoleLag({p:core.p,r:config.magnetRadius,axis:core.axis},x,y,z,tesla);
  }

  function dipoleLag(dipole,x,y,z,tesla) {
    const {p,r:a,axis}=dipole, dx=x-p[0],dy=y-p[1],dz=z-p[2];
    const r = Math.sqrt(dx*dx+dy*dy+dz*dz);
    if (r<a*(1-1e-12)) return null;
    const projected = (axis[0]*dx+axis[1]*dy+axis[2]*dz)/r;
    const u0 = tesla**2/(4*MU0), weight=8*Math.PI*G*u0/C**4;
    const q = a/r;
    return weight*a*a*(q/3-q**4/12 + (q**3/5-q**4/6)*(3*projected**2-1)/2);
  }

  // All four magnets of every chamber, at their research positions and axes.
  // Each is an ideal dipole sphere of the cylinder's radius (0.01 s).
  function chamberDipoles(config,phase,frequency=0) {
    if(!config.magnetic)return [];
    const fast=config.beta>0&&retuned(config.source,'magnet');
    return snapshot(config,phase,true).bodies.filter(b=>b.type==='core'||b.type==='magnet'&&!fast)
      .map(b=>({p:b.p,r:config.magnetRadius,axis:b.axis,frequency,kind:b.type==='core'?'central':'orbiting',chamber:b.chamber,cube:b.cube,track:b.track,center:b.center}));
  }

  function dipoleVector(dipoles,point) {
    let result=[0,0,0];
    for(const {p,r,axis} of dipoles){
      const offset=point.map((value,i)=>value-p[i]),distance=norm(offset);
      if(distance<r)return null;
      const direction=scale(offset,1/distance), projection=dot(direction,axis);
      result=plus(result,scale(plus(scale(direction,3*projection),scale(axis,-1)),.5*(r/distance)**3));
    }
    return result;
  }

  function samplePoints(config,phase,near,far,bearing,coreChoice) {
    let core = [0,0,0], speed = 0;
    if (config.level===1) core=[config.magnetRadius,0,0];
    if (config.level===4) core=[config.bands[0][0],0,0];
    if (config.level===5 && coreChoice==='surface') {
      const radius=config.r+config.bodyRadius;
      core=circlePoint(radius,Math.PI*phase);
      speed=config.omega*radius;
    }
    if (config.level>=6) core=[0,0,config.primaryRadius];
    return {core,near:circlePoint(near,bearing),far:circlePoint(far,bearing),speed};
  }

  // The binomial-series form resolves tiny n-fold variations without
  // subtracting two nearly equal values of the large, steady monopole.
  function distantRing(config,r) {
    const low = Math.min(r,config.r), high = Math.max(r,config.r), q = low/high;
    const terms = [1];
    for (let i=1;i<=120;i++) terms.push(terms.at(-1)*(1-1/(2*i)));
    let average=0;
    const harmonic=[];
    for (let k=0;k<64;k++) average+=terms[k]**2*q**(2*k);
    for (let n=config.count;n<=110;n+=config.count) {
      if (n>config.count && q**n<1e-17) break;
      let term=0;
      for (let k=0;k<Math.min(48,terms.length-n);k++) term+=terms[k+n]*terms[k]*q**(n+2*k);
      harmonic.push([n,2*term]);
    }
    const factor=coefficient*config.count*config.m/high;
    const primary=config.primaryMass?coefficient*spherePotential(config.primaryMass,r,config.primaryRadius):0;
    return {mean:primary+factor*average,
      delta:angle=>factor*harmonic.reduce((sum,[n,amplitude])=>sum+amplitude*Math.cos(n*angle),0)};
  }

  function radiativeBinary(config,distance) {
    if (config.level!==5 || distance < 10*C*config.period/TAU) return null;
    // The detector direction is in the orbital plane. Only plus polarization
    // remains, with half the face-on amplitude.
    return 2*G*(config.m/2)*(2*config.r)**2*config.omega**2/(C**4*distance);
  }

  function clockLabels(config,coreChoice) {
    if (config.hyper) return 'Empty centre of the cube';
    return [null,'Central magnet surface','Empty cube center','Empty network center','Inner cavity surface',
      coreChoice==='surface'?'Lattice A surface':'Empty barycenter','Ring central-mass surface','Main central-mass surface'][config.level];
  }

  return {G,C,TAU,DAY,LIGHT_DAY,coefficient,earthLag,chamberMass,research,network,setNetwork,bondLength,diamondSites,cubePlacements,envelope,chamberLocal,chamberFrame,placements,breathing,velocities,configuration,snapshot,gravity,magnetic,dipoleLag,chamberDipoles,dipoleVector,
    samplePoints,distantRing,radiativeBinary,deficit,load,kineticFactor,retuned,clockLabels};
})();

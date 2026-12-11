'use strict';

// Magnetic sources at every level and the clock-rate terms they produce.
//
// Field energy gravitates. For a set of magnets the energy density is
// |B1 + B2 + ...|² / 2μ0, so it has two parts:
//   self terms   |Bi|² / 2μ0      one per magnet (analytic, fieldLab.dipoleLag)
//   overlap      Bi·Bj / μ0       one per pair; can add or subtract
// Outside both magnets the overlap integrates to -(1/3) mj·Bi(rj) for
// well-separated spheres (checked against direct 3D integration to 0.4%).
// Electromagnetic stress has zero trace, so the near-zone clock source is
// twice the energy density, the same convention as the self terms.
//
// Above Level 3 the chambers spin in step, so their moments add into one
// precessing magnetic moment per planet. Each chamber's own near field keeps
// its energy too; that part is spread like the chamber matter.
const temporalSources = (() => {
  const L = fieldLab, {G, C, TAU} = L, MU0 = 1.25663706212e-6, K = MU0/(4*Math.PI);
  const basis = [[1,0,0],[0,1,0],[0,0,1]], tracks = [.13,.09,.17];
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const add = (a,b) => [a[0]+b[0],a[1]+b[1],a[2]+b[2]];
  const sub = (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const scale = (a,k) => [a[0]*k,a[1]*k,a[2]*k];
  const norm = a => Math.hypot(a[0],a[1],a[2]);
  const cross = ([a,b,c],[x,y,z]) => [b*z-c*y,c*x-a*z,a*y-b*x];
  const poleMoment = (a,tesla) => TAU*a**3*tesla/MU0;          // pole field B = μ0 m / (2π a³)
  const selfEnergy = (m,a) => MU0*dot(m,m)/(12*Math.PI*a**3);   // exterior field energy of a dipole sphere
  const chamberMassUnit = L.chamberMass;
  const block = L.configuration(1,0,false,'all');             // the building-block chamber
  const planetChambers = L.configuration(4,0).mass/chamberMassUnit;

  // The research precession: the central magnet turns about Z at 10/s Hz.
  // Levels above 3 are built from Level 1 chambers, so they inherit it.
  const defaultSpin = () => 10/block.scale;
  const orbitRate = config => 1/(config.kind==='chamber'?config.period:block.period);

  // The four magnets of every chamber, from the research source table.
  function chamberMoments(c, phase, spinHz, tesla) {
    const fast = c.beta>0 && L.retuned(c.source,'magnet');
    const tuned = {...c,precessionHz:spinHz};
    const groups = new Map();
    for (const d of L.chamberDipoles(tuned,phase)) {
      const src = {p:d.p,r:d.r,m:scale(d.axis,poleMoment(d.r,tesla)),kind:d.kind,group:d.chamber,cube:d.cube,center:d.center};
      if (!groups.has(d.chamber)) groups.set(d.chamber,[]);
      groups.get(d.chamber).push(src);
    }
    if (fast) {
      // Retuned magnets move too fast for a quasi-static field: their energy
      // is spread round each track.
      const one = poleMoment(c.magnetRadius,tesla);
      for (const [i,list] of groups) for (const track of [.13,.09,.17]) list.push({p:list[0].center,r:c.magnetRadius,m:[0,0,one],kind:'orbiting',smeared:true,track:track*c.scale,center:list[0].center,group:i});
    }
    return groups;
  }

  // Net moment of one Level 3 network. Mirrored chambers flip their moments,
  // so the 48 cancel exactly at every instant.
  function networkMoment(t, spinHz, tesla) {
    const net = L.configuration(3,0,false,'all');
    let total = [0,0,0];
    for (const list of chamberMoments(net,t/net.period,spinHz,tesla).values()) for (const s of list) total = add(total,s.m);
    return total;
  }

  function fieldOf(src, x) {
    const d = sub(x,src.p), r2 = dot(d,d), r = Math.sqrt(r2);
    if (r < src.r) return null;
    const md = dot(src.m,d)/r2, k = K/(r2*r);
    return [k*(3*d[0]*md-src.m[0]),k*(3*d[1]*md-src.m[1]),k*(3*d[2]*md-src.m[2])];
  }

  // Full field of a point magnetic dipole with retardation:
  // near (1/r³), induction (1/r²) and radiation (1/r) terms at t - r/c.
  function retardedField(src, x, t) {
    const d = sub(x,src.p), r = norm(d);
    if (r < src.r) return null;
    if (!src.at) return fieldOf(src,x);
    const tr = t - r/C, h = src.dt;
    const m = src.at(tr), m1 = scale(sub(src.at(tr+h),src.at(tr-h)),1/(2*h));
    const m2 = scale(add(sub(src.at(tr+h),scale(m,2)),src.at(tr-h)),1/(h*h));
    const n = scale(d,1/r), near = add(scale(n,3*dot(n,m)),scale(m,-1)), mid = add(scale(n,3*dot(n,m1)),scale(m1,-1));
    const far = cross(n,cross(n,m2));
    return scale(add(add(scale(near,1/r**3),scale(mid,1/(C*r*r))),scale(far,1/(C*C*r))),K);
  }

  const pairEnergy = (a,b) => {
    const f = fieldOf(a,b.p);
    return f ? -dot(b.m,f)/3 : 0;
  };

  // Self term of one magnet at point x (loss per unit time).
  function selfLag(src, x) {
    const m = norm(src.m);
    if (!m) return 0;
    if (src.smeared) {
      // A retuned magnet moves too fast for a quasi-static field. Spread
      // its field energy evenly round its track.
      const mass = 2*selfEnergy(src.m,src.r)/C**2;
      let sum = 0;
      for (let k=0;k<12;k++) {
        const a = TAU*k/12, q = [src.center[0]+src.track*Math.cos(a),src.center[1]+src.track*Math.sin(a),src.center[2]];
        sum += 1/Math.max(src.r,norm(sub(x,q)));
      }
      return G*mass*sum/(12*C**2);
    }
    // Inside a magnet the exterior-field term is held at its surface value.
    let d = sub(x,src.p);
    const r = norm(d);
    if (r < src.r) d = r ? scale(d,src.r/r) : [0,0,src.r];
    const q = add(src.p,d);
    return L.dipoleLag({p:src.p,r:src.r*(1-1e-9),axis:scale(src.m,1/m)},q[0],q[1],q[2],MU0*m/(TAU*src.r**3)) ?? 0;
  }

  // Overlap energy is spread over a region the size of the separation.
  function pairLag(pair, x) {
    return 2*G*pair.energy/(C**4*Math.max(norm(sub(x,pair.mid)),pair.soft));
  }

  // Magnetic energy that each chamber keeps in its own neighbourhood: every
  // magnet's own field, overlaps inside the chamber and with the rest of its
  // network. As an equivalent mass fraction of the chamber, time-averaged.
  const fractionCache = new Map();
  function nearFieldFraction(tesla) {
    const key = [tesla,L.network.layout,L.network.mode,L.network.size].join('/');
    if (fractionCache.has(key)) return fractionCache.get(key);
    const net = L.configuration(3,0,false,'all');
    let energy = 0;
    const samples = 6;
    for (let k=0;k<samples;k++) {
      const set = build(net,null,net.period*k/samples,defaultSpin(),tesla);
      energy += set.selfEnergy+set.overlapEnergy;
    }
    const value = 2*energy/samples/C**2/(net.centers.length*chamberMassUnit);
    fractionCache.set(key,value);
    return value;
  }

  function chamberMatterShare(level) {
    if (level===7) {
      const c = L.configuration(7,0);
      return 7*L.configuration(4,0).mass/c.m;
    }
    return 1;
  }

  const spherePotential = (m,r,s) => m*(r>=s?1/r:(3-(r/s)**2)/(2*s));

  // Gravity of the chamber-built matter only (cores are not made of chambers).
  function matterLag(config, scene, x) {
    if (config.kind==='shell') return L.gravity(config,scene,...x);
    if (config.kind==='ring') {
      let sum = 0;
      const share = chamberMatterShare(config.level);
      for (const body of scene.bodies) if (body.type==='planet'||body.type==='ring') sum += share*spherePotential(body.m,norm(sub(x,body.p)),body.r);
      return L.coefficient*sum;
    }
    if (config.kind==='cluster') return config.model.valid ? config.model.loss(norm(x))*clusterShare(config) : 0;
    if (config.kind==='kerr') {
      let sum = 0;
      for (const p of scene.centers) sum += config.model.child.mass/Math.max(config.model.child.extent,norm(sub(x,p)));
      return L.coefficient*sum*chamberMatterShare(7);
    }
    return 0;
  }

  function clusterShare(config) {
    return config.unit===7 ? chamberMatterShare(7) : 1;
  }

  // Build the source set for a configuration at time t.
  function build(config, scene, t, spinHz, tesla) {
    const list = [], groups = [];
    const quasi = r => TAU*Math.max(spinHz,orbitRate(config))*r/C <= .15;
    if (config.kind==='chamber') {
      for (const [i,members] of chamberMoments(config,t/config.period,spinHz,tesla)) {
        members.forEach(s=>{s.f=spinHz;});
        list.push(...members);
        groups.push({p:members[0].center,r:config.envelope,members,cube:members[0].cube,m:members.filter(s=>!s.smeared).reduce((sum,s)=>add(sum,s.m),[0,0,0])});
      }
      return finish(config,list,groups,0,spinHz,tesla,t);
    }
    // Above Level 3 every network's net moment is zero (mirror symmetry), so
    // planets carry no large-scale field. Each chamber keeps its local field
    // energy, which moves with the chamber matter.
    return finish(config,list,groups,nearFieldFraction(tesla),spinHz,tesla,t,quasi);
  }

  function finish(config, list, groups, fraction, spinHz, tesla, t, quasi=()=>true) {
    const pairs = [];
    const addPair = (a,b) => {
      const energy = pairEnergy(a,b), d = norm(sub(a.p,b.p));
      if (energy) pairs.push({energy,mid:scale(add(a.p,b.p),.5),soft:Math.max(d,a.r,b.r),a,b});
    };
    for (const g of groups) {
      const live = g.members.filter(s=>!s.smeared);
      for (let i=0;i<live.length;i++) for (let j=i+1;j<live.length;j++) addPair(live[i],live[j]);
    }
    // Between chambers of one cube, each chamber acts through its total
    // moment. A whole cube's moment is zero (mirror images), so cubes do not
    // interfere with each other at this order.
    const net = groups.map(g=>({p:g.p,r:g.r,m:g.m,cube:g.cube}));
    for (let i=0;i<net.length;i++) for (let j=i+1;j<net.length;j++) if (net[i].cube===net[j].cube) addPair(net[i],net[j]);
    // Far from a cube, its field energy acts like a point mass at the cube
    // center: each term falls as 1/d, with corrections of order (size/d)³.
    let cubes = null;
    if (groups.length>8 && groups[0].cube!=null) {
      cubes = new Map();
      const entry = id => { if(!cubes.has(id)) cubes.set(id,{list:[],pairs:[],own:0,overlap:0,sum:[0,0,0],n:0,radius:0}); return cubes.get(id); };
      for (const src of list) {
        const e = entry(src.cube); e.list.push(src);
        if (!src.smeared) { e.sum=add(e.sum,src.p); e.n++; }
      }
      for (const pair of pairs) entry(pair.a.cube).pairs.push(pair);
      for (const e of cubes.values()) {
        e.center = scale(e.sum,1/Math.max(1,e.n));
        for (const src of e.list) e.radius = Math.max(e.radius,norm(sub(src.p,e.center))+src.r);
        for (const src of e.list) { const far = add(src.p,[1e6*src.r,0,0]); e.own += selfLag(src,far)*1e6*src.r; }
        for (const pair of e.pairs) e.overlap += 2*G*pair.energy/C**4;
      }
    }
    return {config,list,groups,pairs,fraction,spinHz,tesla,t,quasi,cubes,
      selfEnergy:list.reduce((s,x)=>s+selfEnergy(x.m,x.r),0),
      overlapEnergy:pairs.reduce((s,p)=>s+p.energy,0)};
  }

  // Clock-rate terms at x. Values are fractional loss (seconds per second).
  function terms(set, scene, x) {
    let own = 0, overlap = 0;
    if (set.cubes) {
      for (const e of set.cubes.values()) {
        const d = norm(sub(x,e.center));
        if (d>2*e.radius) { own += e.own/d; overlap += e.overlap/d; continue; }
        for (const s of e.list) own += selfLag(s,x);
        for (const p of e.pairs) overlap += pairLag(p,x);
      }
    } else {
      for (const s of set.list) own += selfLag(s,x);
      for (const p of set.pairs) overlap += pairLag(p,x);
    }
    const background = set.fraction ? set.fraction*matterLag(set.config,scene,x) : 0;
    return {own, background, magnetic:own+background, overlap};
  }

  // Strength of the total field at x, for colouring field lines.
  function field(set, x, retarded=true) {
    let total = [0,0,0];
    for (const s of set.list) {
      if (s.smeared) continue;
      const b = retarded ? retardedField(s,x,set.t) : fieldOf(s,x);
      if (!b) return null;
      total = add(total,b);
    }
    return total;
  }

  return {MU0,build,terms,field,fieldOf,selfEnergy,pairEnergy,poleMoment,chamberMoments,networkMoment,
    nearFieldFraction,defaultSpin,orbitRate,planetChambers,block};
})();

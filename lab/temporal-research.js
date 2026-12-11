'use strict';

// v2 research: what makes temporal waves, and do they slow clocks?
// Definitions follow temporal_mechanics_guide.pdf:
//   D(x,v,t) = 1 − dτ/dt ≈ U + v²/2c²,   δD = D − D̄ (temporal wave),
//   lag over a window = ∫ D dt.
const temporalResearch = (() => {
  const L = fieldLab;
  const {G,C,TAU} = L, k = G/C**2, H = 3600;
  const norm = a => Math.hypot(a[0],a[1],a[2]);
  const mean = a => a.reduce((s,v)=>s+v,0)/a.length;
  const half = a => (Math.max(...a)-Math.min(...a))/2;
  function correlation(a,b) {
    const ma=mean(a), mb=mean(b);
    let ab=0,aa=0,bb=0;
    for (let i=0;i<a.length;i++){ab+=(a[i]-ma)*(b[i]-mb);aa+=(a[i]-ma)**2;bb+=(b[i]-mb)**2;}
    return aa&&bb?ab/Math.sqrt(aa*bb):0;
  }

  // ---- 1. The Level 3 network ------------------------------------------
  // Stationary clocks at the network center and at every cube's (empty)
  // center over 10 s: two breathing cycles and one full cube rotation.
  function networkStudy(samples=200, window=10) {
    const base = L.configuration(3,0);
    const variants = [
      {name:'Research network (48 chambers, 6 cubes)',config:{...base,layout:'research'}},
      {name:'Diamond, cubes in step',config:{...base,layout:'diamond',mode:'in step',bond:L.bondLength('in step')}},
      {name:'Diamond, flipped sublattices',config:{...base,layout:'diamond',mode:'flipped',bond:L.bondLength('flipped')}},
    ];
    return variants.map(({name,config}) => {
      const centers = [], series = [], center = [];
      for (let i=0;i<samples;i++) {
        const t = window*i/samples, scene = L.snapshot(config,t/config.period,true);
        if (!centers.length) {
          const byCube = new Map();
          for (const b of scene.bodies) if (b.type==='core') { if(!byCube.has(b.cube)) byCube.set(b.cube,[]); byCube.get(b.cube).push(b); }
          for (const list of byCube.values()) centers.push(null);
        }
        // Cube centers move only with the network layout, never with breathing.
        const byCube = new Map();
        for (const b of scene.bodies) if (b.type==='core') { if(!byCube.has(b.cube)) byCube.set(b.cube,[0,0,0,0]); const s=byCube.get(b.cube); s[0]+=b.center[0];s[1]+=b.center[1];s[2]+=b.center[2];s[3]++; }
        let j=0;
        for (const s of byCube.values()) {
          const p=[s[0]/s[3],s[1]/s[3],s[2]/s[3]];
          (series[j]||(series[j]=[])).push(L.gravity(config,{bodies:scene.bodies},...p));
          centers[j]=p; j++;
        }
        center.push(L.gravity(config,{bodies:scene.bodies},0,0,0));
      }
      const means = series.map(mean), swings = series.map(half);
      const mass = L.snapshot(config,0,true).bodies.reduce((s,b)=>s+b.m,0);
      return {name,cubes:series.length,mass,
        centerMean:center.reduce((s,v)=>s+v,0)/samples,centerSwing:half(center),
        cubeMean:mean(means),cubeSpread:(Math.max(...means)-Math.min(...means))/Math.max(...means),
        cubeSwing:Math.max(...swings),typicalSwing:mean(swings),
        flip:correlation(series[0],series[1]),
        trace:{center,first:series[0],second:series[1],window}};
    });
  }

  // ---- 2. A planet of breathing cubes ----------------------------------
  // Every cube on one sublattice has the same mass, orientation and phase,
  // so far away it acts through one shared quadrupole Q(t). At the cavity
  // center D(t) = k Σ m/r + k Σ_sub Q_sub(t) : S_sub, with
  // S = Σ n nᵀ/(2r³) over that sublattice's sites. Exact for distant cubes.
  function cubeQuadrupole(t) {
    const local = L.chamberLocal(t,5), m = L.chamberMass;
    const Q = [[0,0,0],[0,0,0],[0,0,0]];
    let mass = 0;
    for (const p of L.cubePlacements(t)) for (const part of local) {
      const r = p.c.map((v,i)=>v+p.M[i][0]*part.p[0]+p.M[i][1]*part.p[1]+p.M[i][2]*part.p[2]), r2 = r[0]**2+r[1]**2+r[2]**2, w = part.share*m;
      mass += w;
      for (let x=0;x<3;x++) for (let y=0;y<3;y++) Q[x][y] += w*(3*r[x]*r[y]-(x===y?r2:0));
    }
    return {Q,mass};
  }
  function planetStudy(mode='flipped', radii=[8,16,32], samples=100, window=10) {
    const d = L.bondLength(mode), a = 4/Math.sqrt(3);
    const qs = Array.from({length:samples},(_,i)=>{const t=window*i/samples;return [cubeQuadrupole(t),cubeQuadrupole(t+(mode==='flipped'?2.5:0))];});
    return radii.map(R => {
      const S = [[[0,0,0],[0,0,0],[0,0,0]],[[0,0,0],[0,0,0],[0,0,0]]];
      let inverse = 0, count = 0;
      const cells = Math.ceil(R/a)+1, fcc = [[0,0,0],[0,.5,.5],[.5,0,.5],[.5,.5,0]];
      for (let i=-cells;i<=cells;i++) for (let j=-cells;j<=cells;j++) for (let l=-cells;l<=cells;l++) for (const f of fcc) for (const sub of [0,1]) {
        const p = [(i+f[0]+sub*.25-.125)*a,(j+f[1]+sub*.25-.125)*a,(l+f[2]+sub*.25-.125)*a], r = norm(p);
        if (r<.25*R || r>R) continue;
        count++; inverse += 1/(r*d);
        const n = p.map(v=>v/r), w = 1/(2*(r*d)**3);
        for (let x=0;x<3;x++) for (let y=0;y<3;y++) S[sub][x][y] += w*n[x]*n[y];
      }
      const cubeMass = 8*L.chamberMass;
      const wave = qs.map(([qa,qb]) => {
        let s=0;
        for (let x=0;x<3;x++) for (let y=0;y<3;y++) s += qa.Q[x][y]*S[0][x][y]+qb.Q[x][y]*S[1][x][y];
        return k*s;
      });
      return {radius:R*d,cubes:count,mass:count*cubeMass,mean:k*cubeMass*inverse,swing:half(wave)};
    });
  }

  // ---- 3. Orbits: the big swings ---------------------------------------
  // A clock in free orbit around a mass M with semimajor axis a. For any
  // Kepler orbit the time averages are ⟨1/r⟩ = 1/a and ⟨v²⟩ = GM/a, so the
  // mean lag does not depend on eccentricity; only the swing does.
  function orbitStudy(eccentricities=[0,.5,.8], samples=2000) {
    const c7 = L.configuration(7,0), M = c7.primaryMass, Rb = c7.primaryRadius, a = 6*Rb, mu = G*M;
    return eccentricities.map(e => {
      const D = [];
      for (let i=0;i<samples;i++) {
        const meanAnomaly = TAU*i/samples;
        let E = meanAnomaly;
        for (let n=0;n<40;n++) E -= (E-e*Math.sin(E)-meanAnomaly)/(1-e*Math.cos(E));
        const r = a*(1-e*Math.cos(E)), v2 = mu*(2/r-1/a);
        D.push(mu/(C*C*r)+v2/(2*C*C));
      }
      return {e,a,pericenter:a*(1-e),apocenter:a*(1+e),mean:mean(D),swing:half(D),peak:Math.max(...D),
        period:TAU*Math.sqrt(a**3/mu),held:k*M/(a*(1-e))};
    });
  }

  // ---- 4. Rectification: a prescribed oscillating mass ------------------
  // R(t) = R0 − A cos ωt:  D̄ = GM/(c²√(R0²−A²)),  D_peak = GM/(c²(R0−A)).
  function rectification(ratios=[.25,.5,.75,.9]) {
    return ratios.map(e=>({e,meanGain:1/Math.sqrt(1-e*e)-1,peakGain:1/(1-e)-1}));
  }

  return {networkStudy,planetStudy,orbitStudy,rectification,cubeQuadrupole};
})();

'use strict';

// Steady scalar scattering and its time-averaged, weak-field contribution.
// The source excludes material supports and the drive. No collapse test is implied.
function createStasisWave(lab,emittedPulse,temporalCrystal,angular=480){
  const CRYSTAL_CENTER=[24,0,0];

  function scatteringStrength(crystal,k){
    if(crystal.strength!=='real')return Number(crystal.strength);
    const mass=(crystal.unit==='icosahedron'?1:12)*5.05e6;
    return k*lab.G*mass/lab.C**2;
  }

  const STASIS_SETS=(()=>{
    const g=(1+Math.sqrt(5))/2, unit=v=>{const n=Math.hypot(...v);return v.map(x=>x/n);}, pm=[-1,1];
    const cube=pm.flatMap(a=>pm.flatMap(b=>pm.map(c=>[a,b,c])));
    return {
      axes6:[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],
      cube8:cube.map(unit),
      ico12:[[0,1,g],[0,1,-g],[0,-1,g],[0,-1,-g],[1,g,0],[1,-g,0],[-1,g,0],[-1,-g,0],[g,0,1],[-g,0,1],[g,0,-1],[-g,0,-1]].map(unit),
      dodeca20:[...cube,...pm.flatMap(a=>pm.flatMap(b=>[[0,a/g,b*g],[a/g,b*g,0],[a*g,0,b/g]]))].map(unit),
    };
  })();
  // The 48 mirror symmetries of a cube about the core (axis permutations with sign flips).
  const OH=(()=>{const P=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]],out=[];
    for(const p of P)for(const a of [1,-1])for(const b of [1,-1])for(const c of [1,-1])out.push(d=>[a*d[p[0]],b*d[p[1]],c*d[p[2]]]);return out;})();
  const DESIGNS=typeof createDesignedStructures==='function'?createDesignedStructures():null;
  // Mirror-symmetric lasers: each disc is laid out with the symmetry of the direction it fires along
  // (for a cube corner: three-fold rotation and three mirror planes), by averaging its emitters over every
  // cube symmetry that leaves its beam line fixed. Each laser keeps its own phase.
  function mirrorEmitters(beam,frames,dirs,phases){
    const C=CRYSTAL_CENTER, amp=.45/beam.emitters.length, merged=new Map();
    frames.forEach((frame,b)=>{
      const dir=dirs[b], stab=OH.filter(g=>{const q=g(dir);return Math.hypot(q[0]-dir[0],q[1]-dir[1],q[2]-dir[2])<1e-9;});
      const wr=amp*Math.cos(phases[b])/stab.length, wi=amp*Math.sin(phases[b])/stab.length;
      for(const e of beam.emitters){
        const w=frame.toWorld(e.p), d=[w[0]-C[0],w[1]-C[1],w[2]-C[2]];
        for(const g of stab){
          const q=g(d), key=q.map(v=>Math.round(v*1e4)).join(',')+'|'+Math.round(e.delay*1e14);
          const o=merged.get(key);
          if(o){o.wr+=wr;o.wi+=wi;}else merged.set(key,{p:[q[0]+C[0],q[1]+C[1],q[2]+C[2]],delay:e.delay,wr,wi});
        }
      }
    });
    return [...merged.values()];
  }
  function emitterIncident(list,k,omega){
    const n=list.length, X=new Float64Array(n), Y=new Float64Array(n), Z=new Float64Array(n), D=new Float64Array(n), WR=new Float64Array(n), WI=new Float64Array(n);
    list.forEach((e,i)=>{X[i]=e.p[0];Y[i]=e.p[1];Z[i]=e.p[2];D[i]=omega*e.delay;WR[i]=e.wr;WI[i]=e.wi;});
    return p=>{
      let re=0,im=0;
      for(let i=0;i<n;i++){
        const dx=p[0]-X[i],dy=p[1]-Y[i],dz=p[2]-Z[i],r=Math.sqrt(dx*dx+dy*dy+dz*dz);
        if(r<.35)return null;
        const an=D[i]+k*r,cs=Math.cos(an)/r,sn=Math.sin(an)/r;
        re+=WR[i]*cs+WI[i]*sn;im+=WI[i]*cs-WR[i]*sn;
      }
      return [re,im];
    };
  }
  // Exact Foldy–Lax solve using the cube's mirror symmetry. When the drive and the structure are both
  // mirror-symmetric, every scatterer in a symmetric set carries the same wave, so there is one unknown
  // per set instead of one per scatterer. Returns null if the structure is not made of whole sets.
  // The grouping into symmetric sets depends only on the positions, so it is kept between solves
  // (the resonance trace re-solves the same structure at 25 frequencies).
  const orbitCache=new Map();
  function symmetricOrbits(sites){
    const C=CRYSTAL_CENTER;
    let sig=0;for(const p of sites)sig+=1.3*p[0]+2.7*p[1]+3.1*p[2]+.7*p[0]*p[1];
    const cacheKey=sites.length+':'+sig.toFixed(4);
    if(orbitCache.has(cacheKey))return orbitCache.get(cacheKey);
    const key=d=>d.map(v=>Math.round(v*1e4)).join(',');
    const index=new Map(sites.map((p,i)=>[key([p[0]-C[0],p[1]-C[1],p[2]-C[2]]),i]));
    const orbitOf=new Int32Array(sites.length).fill(-1);let orbits=[];
    for(let i=0;i<sites.length&&orbits;i++){
      if(orbitOf[i]>=0)continue;
      const d=[sites[i][0]-C[0],sites[i][1]-C[1],sites[i][2]-C[2]], members=[];
      for(const g of OH){const j=index.get(key(g(d)));if(j===undefined){orbits=null;break;}if(orbitOf[j]<0){orbitOf[j]=orbits.length;members.push(j);}}
      if(orbits)orbits.push(members);
    }
    // Distances from each set's first member to every scatterer, grouped by set (frequency-independent).
    let table=null;
    if(orbits){
      const order=orbits.flat(), starts=[0];for(const o of orbits)starts.push(starts[starts.length-1]+o.length);
      const n=order.length, dist=new Float64Array(orbits.length*n);
      orbits.forEach((o,a)=>{const p=sites[o[0]];for(let t=0;t<n;t++){const q=sites[order[t]],dx=p[0]-q[0],dy=p[1]-q[1],dz=p[2]-q[2];dist[a*n+t]=Math.sqrt(dx*dx+dy*dy+dz*dz);}});
      table={orbits,starts,dist,n};
    }
    if(orbitCache.size>8)orbitCache.delete(orbitCache.keys().next().value);
    orbitCache.set(cacheKey,table);
    return table;
  }
  function symmetricSolve(sites,k,strength,incident){
    const table=symmetricOrbits(sites);
    if(!table)return null;
    const {orbits,starts,dist,n:total}=table;
    // strength: one number for every scatterer, or one per scatterer (a tuned design: tan θ per chamber).
    const m=orbits.length, aR=new Float64Array(m), aI=new Float64Array(m);
    orbits.forEach((members,a)=>{const s=typeof strength==='number'?strength:strength[members[0]], alpha0=4*Math.PI*s/k, dIm=k*alpha0/(4*Math.PI), dd=1+dIm*dIm;aR[a]=alpha0/dd;aI[a]=-alpha0*dIm/dd;});
    const Kr=new Float64Array(m*m), Ki=new Float64Array(m*m), br=new Float64Array(m), bi=new Float64Array(m);
    for(let a=0;a<m;a++){
      const p=sites[orbits[a][0]], inc=incident(p);
      if(!inc)return {invalid:'A scatterer overlaps an emitter.'};
      br[a]=inc[0];bi[a]=inc[1];
      for(let b=0;b<m;b++){
        let gr=0,gi=0;
        for(let t=starts[b];t<starts[b+1];t++){const r=dist[a*total+t];if(r<1e-9)continue;const f=1/(4*Math.PI*r);gr+=Math.cos(k*r)*f;gi-=Math.sin(k*r)*f;}
        Kr[a*m+b]=(a===b?1:0)-(aR[b]*gr-aI[b]*gi);Ki[a*m+b]=-(aR[b]*gi+aI[b]*gr);
      }
    }
    for(let c=0;c<m;c++){
      let piv=c,best=-1;for(let r=c;r<m;r++){const v=Kr[r*m+c]**2+Ki[r*m+c]**2;if(v>best){best=v;piv=r;}}
      if(piv!==c){for(let q=0;q<m;q++){let t=Kr[c*m+q];Kr[c*m+q]=Kr[piv*m+q];Kr[piv*m+q]=t;t=Ki[c*m+q];Ki[c*m+q]=Ki[piv*m+q];Ki[piv*m+q]=t;}let t=br[c];br[c]=br[piv];br[piv]=t;t=bi[c];bi[c]=bi[piv];bi[piv]=t;}
      const pr=Kr[c*m+c],pi=Ki[c*m+c],pm=pr*pr+pi*pi;
      for(let r=c+1;r<m;r++){const xr=Kr[r*m+c],xi=Ki[r*m+c];if(!xr&&!xi)continue;const fr=(xr*pr+xi*pi)/pm,fi=(xi*pr-xr*pi)/pm;
        for(let q=c;q<m;q++){const ur=Kr[c*m+q],ui=Ki[c*m+q];Kr[r*m+q]-=fr*ur-fi*ui;Ki[r*m+q]-=fr*ui+fi*ur;}
        br[r]-=fr*br[c]-fi*bi[c];bi[r]-=fr*bi[c]+fi*br[c];}
    }
    const xr=new Float64Array(m),xi=new Float64Array(m);
    for(let r=m-1;r>=0;r--){let sr=br[r],si=bi[r];for(let q=r+1;q<m;q++){sr-=Kr[r*m+q]*xr[q]-Ki[r*m+q]*xi[q];si-=Kr[r*m+q]*xi[q]+Ki[r*m+q]*xr[q];}
      const pr=Kr[r*m+r],pi=Ki[r*m+r],pm=pr*pr+pi*pi;xr[r]=(sr*pr+si*pi)/pm;xi[r]=(si*pr-sr*pi)/pm;}
    // Each scatterer's outgoing strength α·x, copied to every member of its set.
    const n=sites.length, SX=new Float64Array(n), SY=new Float64Array(n), SZ=new Float64Array(n), UR=new Float64Array(n), UI=new Float64Array(n);
    orbits.forEach((members,a)=>{const ur=aR[a]*xr[a]-aI[a]*xi[a], ui=aR[a]*xi[a]+aI[a]*xr[a];for(const j of members){UR[j]=ur;UI[j]=ui;}});
    sites.forEach((p,j)=>{SX[j]=p[0];SY[j]=p[1];SZ[j]=p[2];});
    function field(p,inc=incident(p)){
      if(!inc)return null;
      let re=inc[0],im=inc[1];
      for(let j=0;j<n;j++){
        const dx=p[0]-SX[j],dy=p[1]-SY[j],dz=p[2]-SZ[j],r=Math.sqrt(dx*dx+dy*dy+dz*dz);
        if(r<.15)return null;
        const f=1/(4*Math.PI*r),gr=Math.cos(k*r)*f,gi=-Math.sin(k*r)*f;
        re+=UR[j]*gr-UI[j]*gi;im+=UR[j]*gi+UI[j]*gr;
      }
      return [re,im];
    }
    return {field,n,sets:m};
  }
  // Gaps between the beams: the dual directions of each beam set (cube corners for the axes, and so on).
  const STASIS_DUAL={axes6:'cube8',cube8:'axes6',ico12:'dodeca20',dodeca20:'ico12'};
  function stasisOuterDirections(stasis) {
    if(!stasis.outer||stasis.outer==='none')return [];
    if(stasis.outer==='four'&&stasis.set==='axes6')return [[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]].map(v=>v.map(x=>x/Math.sqrt(3)));
    return STASIS_SETS[STASIS_DUAL[stasis.set]];
  }
  const STASIS_LABELS={axes6:'6 axis beams',cube8:'8 cube-corner beams',ico12:'12 icosahedral beams',dodeca20:'20 dodecahedral beams'};
  // Phasing. Opposed beams are paired; the pairs' phases are spread evenly around the cycle.
  // bright: all in phase. steady: each opposed beam half a cycle later (the field itself is still at the core).
  // dark: opposed beams in phase (field and its slope both vanish at the core: no energy there).
  function stasisPhases(dirs,mode) {
    const ph=new Array(dirs.length).fill(0);if(mode==='bright')return ph;
    const used=new Set(), pairs=[];
    dirs.forEach((d,i)=>{if(used.has(i))return;const j=dirs.findIndex((e,jj)=>jj!==i&&!used.has(jj)&&d[0]*e[0]+d[1]*e[1]+d[2]*e[2]<-.999);used.add(i);used.add(j);pairs.push([i,j]);});
    pairs.forEach(([i,j],n)=>{const a=lab.TAU*n/pairs.length;ph[i]=a;ph[j]=a+(mode==='steady'?Math.PI:0);});
    return ph;
  }
  // Clock integral: radial Gauss–Legendre nodes × Fibonacci directions, skipping 0.5 m around each scatterer
  // (its body; a point scatterer's own near field is not physical). Fibonacci directions never line up with a beam
  // set: an earlier icosahedron/dodecahedron set sat on the cube-corner beams and counted their energy ~3× over.
  const STASIS_QUAD=(()=>{
    const nd=angular, dirs=[];
    for(let j=0;j<nd;j++){const z=1-2*(j+.5)/nd, r=Math.sqrt(1-z*z), a=j*Math.PI*(3-Math.sqrt(5))+.3;dirs.push([r*Math.cos(a),r*Math.sin(a),z]);}
    const weight=()=>4*Math.PI/nd;
    const radial=n=>{const out=[];for(let i=1;i<=n;i++){let x=Math.cos(Math.PI*(i-.25)/(n+.5)),dp=1;
      for(let it=0;it<60;it++){let p0=1,p1=x;for(let j=2;j<=n;j++){const p2=((2*j-1)*x*p1-(j-1)*p0)/j;p0=p1;p1=p2;}dp=n*(x*p1-p0)/(x*x-1);x-=p1/dp;}
      out.push([(x+1)/2,1/((1-x*x)*dp*dp)]);}return out;};
    return {dirs,weight,radial};
  })();
  // Is p within d (≤ 1 m) of a scatterer? A 1 m grid of the sites keeps this fast for thousands of scatterers.
  function nearSite(run,p,d){
    if(!run.siteGrid){run.siteGrid=new Map();for(const q of run.sites){const key=q.map(Math.floor).join(',');(run.siteGrid.get(key)||run.siteGrid.set(key,[]).get(key)).push(q);}}
    const fx=Math.floor(p[0]),fy=Math.floor(p[1]),fz=Math.floor(p[2]);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let l=-1;l<=1;l++){
      const list=run.siteGrid.get((fx+i)+','+(fy+j)+','+(fz+l));if(!list)continue;
      for(const q of list){const dx=q[0]-p[0],dy=q[1]-p[1],dz=q[2]-p[2];if(dx*dx+dy*dy+dz*dz<d*d)return true;}
    }
    return false;
  }
  function stasisSamples(run,R,nr,density=run.activeDensity) {
    const C=CRYSTAL_CENTER, out=[];
    for(const [x,wt] of STASIS_QUAD.radial(nr)){
      const r=R*x;
      STASIS_QUAD.dirs.forEach((n,i)=>{
        const p=[C[0]+r*n[0],C[1]+r*n[1],C[2]+r*n[2]];
        if(nearSite(run,p,.5))return;
        const u=density(p);if(u!==null)out.push({p,n,r,u,w:wt*R*r*r*STASIS_QUAD.weight(i)});
      });
    }
    return out;
  }
  function stasisFrame(ax) {
    const e1=ax.map(v=>-v), t=Math.abs(e1[0])<.9?[1,0,0]:[0,1,0];
    let e2=[e1[1]*t[2]-e1[2]*t[1],e1[2]*t[0]-e1[0]*t[2],e1[0]*t[1]-e1[1]*t[0]];
    const n=Math.hypot(...e2);e2=e2.map(v=>v/n);
    const e3=[e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2],e1[0]*e2[1]-e1[1]*e2[0]];
    const C=CRYSTAL_CENTER, dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    return {
      toBeam:p=>{const q=[p[0]-C[0],p[1]-C[1],p[2]-C[2]];return [C[0]+dot(q,e1),dot(q,e2),dot(q,e3)];},
      toWorld:p=>{const a=p[0]-C[0];return [0,1,2].map(m=>C[m]+a*e1[m]+p[1]*e2[m]+p[2]*e3[m]);},
    };
  }
  function stasisSolve(crystal,frequency=crystal.frequency,spacing=crystal.spacing,cavity=crystal.cavity) {
    const beam=emittedPulse.model({geometry:crystal.geometry,timing:'focus',frequency,coupling:'linear',cancel:crystal.cancel},lab.C);
    const k=lab.TAU*frequency/lab.C, omega=lab.TAU*frequency;
    const designName=crystal.design&&crystal.design!=='none'&&DESIGNS?.designs[crystal.design]?crystal.design:null;
    let sites=temporalCrystal.build({pattern:crystal.pattern,spacing,radius:crystal.radius,cavity,unit:crystal.unit,center:CRYSTAL_CENTER});
    // A designed structure replaces the crystal with the one it was designed around (crystal A) plus its added cubes.
    // A complete design (Level 15) brings every chamber and its own tuning; nothing is built around it.
    let designCrystal=0, siteStrengths=null;
    if(designName){
      const full=DESIGNS.designs[designName].full;
      const d=DESIGNS.sites(designName,CRYSTAL_CENTER,full?[]:temporalCrystal.build({pattern:'sc',spacing:2.818,radius:11,cavity:.5,unit:'point',center:CRYSTAL_CENTER}));
      sites=d.sites;designCrystal=d.crystalCount;siteStrengths=d.strengths??null;
    }
    // Outer crystals (radius 5 m, no hollow) sit in the gaps between the beams, so they never block a beam.
    const centralCount=designName?designCrystal:sites.length;
    const outerDirs=designName?[]:stasisOuterDirections(crystal.stasis), outerCenters=outerDirs.map(n=>CRYSTAL_CENTER.map((c,m)=>c+crystal.stasis.outerDistance*n[m]));
    for(const center of outerCenters)for(const q of temporalCrystal.build({pattern:crystal.pattern,spacing,radius:5,cavity:0,unit:crystal.unit,center}))
      if(!sites.some(o=>Math.hypot(o[0]-q[0],o[1]-q[1],o[2]-q[2])<.8*spacing))sites.push(q);
    const dirs=STASIS_SETS[crystal.stasis.set], phases=stasisPhases(dirs,crystal.stasis.phasing), frames=dirs.map(stasisFrame);
    // Crystal arms: three crystals (radius 3 m) joined in a row along each beam line, at 14, 17.5 and 21 m,
    // reaching from the central crystal toward each beam array.
    const armStart=sites.length;
    if(crystal.stasis.arms==='on'&&!designName)for(const n of dirs)for(const d of [14,17.5,21]){
      const center=CRYSTAL_CENTER.map((c,m)=>c+d*n[m]);
      for(const q of temporalCrystal.build({pattern:crystal.pattern,spacing,radius:3,cavity:0,unit:crystal.unit,center}))
        if(!sites.some(o=>Math.hypot(o[0]-q[0],o[1]-q[1],o[2]-q[2])<.8*spacing))sites.push(q);
    }
    const armCount=sites.length-armStart;
    const mirror=crystal.lasers==='mirror', emitters=mirror?mirrorEmitters(beam,frames,dirs,phases):null;
    const strength=scatteringStrength(crystal,k);
    // The crystal responds linearly, so one solve with all beams together gives the total field.
    const cs=phases.map(Math.cos), sn=phases.map(Math.sin);
    const incident=mirror?emitterIncident(emitters,k,omega):p=>{
      let re=0,im=0;
      for(let b=0;b<frames.length;b++){const v=beam.steadyWave(frames[b].toBeam(p));if(!v)return null;re+=v[0]*cs[b]-v[1]*sn[b];im+=v[0]*sn[b]+v[1]*cs[b];}
      return [re,im];
    };
    const base={beam,sites,frames,phases,emitters,outerCenters,centralCount,armStart,armCount,design:designName,full:Boolean(designName&&DESIGNS.designs[designName].full)};
    // Mirror-symmetric lasers, all in phase, on a cube-symmetric beam set: the whole drive is mirror-symmetric.
    const symmetricDrive=mirror&&['cube8','axes6'].includes(crystal.stasis.set)&&phases.every(v=>v===phases[0]);
    let field=incident, solver='none';
    if(sites.length&&symmetricDrive){
      const s=symmetricSolve(sites,k,siteStrengths??strength,incident);
      if(s?.invalid)return {...base,invalid:s.invalid};
      if(s){field=s.field;solver='symmetric';}
    }
    if(sites.length&&solver==='none'){
      if(sites.length>900)return {...base,tooMany:true,
        reason:designName?'This designed structure needs mirror-symmetric lasers firing in phase (the exact symmetric solver); with these lasers it would need a '+sites.length+'-scatterer dense solve.':null};
      const siteFields=new Map(sites.map(p=>[p,incident(p)]));
      if([...siteFields.values()].some(v=>v===null))return {...base,invalid:'A scatterer overlaps an emitter.'};
      field=temporalCrystal.solve(sites,k,strength,p=>siteFields.has(p)?siteFields.get(p):incident(p)).field;solver='dense';
    }
    const bare=p=>beam.steadyWave(p);
    // Cycle-averaged energy density u = (c²/64πG)(ω²|Ψ|² + c²|∇Ψ|²); for a plane wave
    // this is c²ω²A²/(32πG), matching the beam flux c³ω²A²/(32πG).
    const energyOf=fn=>p=>{
      const h=.04, v=fn(p);if(!v)return null;
      let g=0;
      for(let m=0;m<3;m++){const q=p.slice();q[m]+=h;const w=fn(q);if(!w)return null;g+=((w[0]-v[0])/h)**2+((w[1]-v[1])/h)**2;}
      return lab.C**2/(64*Math.PI*lab.G)*(omega**2*(v[0]**2+v[1]**2)+lab.C**2*g);
    };
    const energy=energyOf(field), bareEnergy=energyOf(bare);
    const u0=bareEnergy(CRYSTAL_CENTER);
    // Half the active source T00 + ΣTii. For a canonical massless scalar,
    // the spatial-gradient terms cancel in this sum.
    const activeDensity=p=>{
      const v=field(p);
      return v===null?null:lab.C**2/(32*Math.PI*lab.G)*omega**2*(v[0]**2+v[1]**2);
    };
    const extent=Math.max(crystal.radius,24+7,...sites.map(q=>Math.hypot(q[0]-CRYSTAL_CENTER[0],q[1]-CRYSTAL_CENTER[1],q[2]-CRYSTAL_CENTER[2])));
    const run={...base,k,omega,field,energy,activeDensity,u0,core:energy(CRYSTAL_CENTER)/u0,solver,extent};
    return run;
  }
  // Power the lasers actually deliver: the net flux leaving a sphere around everything. The structure stores
  // and redirects the wave but absorbs nothing, so this is exactly what the lasers must supply. (Waves sent
  // back into a laser reduce what it has to deliver.)
  function truePower(run,nd=1200){
    const C=CRYSTAL_CENTER, R=run.extent+12, h=.02;let flux=0;
    for(let j=0;j<nd;j++){
      const z=1-2*(j+.5)/nd, s=Math.sqrt(1-z*z), a=j*Math.PI*(3-Math.sqrt(5))+.7, n=[s*Math.cos(a),s*Math.sin(a),z];
      const v=run.field(C.map((c,m)=>c+R*n[m])), u=run.field(C.map((c,m)=>c+(R+h)*n[m]));
      if(!v||!u)return NaN;
      flux+=v[1]*(u[0]-v[0])/h-v[0]*(u[1]-v[1])/h;
    }
    return lab.C**4*run.omega*flux*R*R*4*Math.PI/nd/(32*Math.PI*lab.G);
  }
  function forwardPower(run){
    let flux=0;
    for(let y=-30;y<=30;y++)for(let z=-30;z<=30;z++){
      const [re,im,dr,di]=run.beam.steadyWave([6,y,z],true);
      flux+=im*dr-re*di;
    }
    return run.frames.length*lab.C**4*run.omega*flux/(32*Math.PI*lab.G);
  }

  function principalTide(h){
    const mean=(h[0][0]+h[1][1]+h[2][2])/3;
    const a=h.map((row,i)=>row.map((v,j)=>v-(i===j?mean:0)));
    const scale=Math.hypot(...a.flat())/Math.sqrt(6);
    if(!scale)return Math.abs(mean);
    const [[x,b,c],[,y,d],[,,z]]=a.map(row=>row.map(v=>v/scale));
    const determinant=x*y*z+2*b*c*d-x*d*d-y*c*c-z*b*b;
    const angle=Math.acos(Math.max(-1,Math.min(1,determinant/2)))/3;
    return Math.max(...[0,1,2].map(k=>Math.abs(mean+2*scale*Math.cos(angle+k*lab.TAU/3))));
  }

  function analyze(crystal,{radial=28,radius=29,includeSamples=false}={}){
    const run=stasisSolve(crystal);
    if(run.tooMany)return {invalid:run.reason||'More than 900 scatterers.'};
    if(run.invalid)return {invalid:run.invalid};
    const power=truePower(run);
    if(!Number.isFinite(power)||power<=0)return {invalid:'The power drawn could not be resolved.'};
    const samples=stasisSamples(run,radius,radial), u0=run.activeDensity(CRYSTAL_CENTER);
    if(u0===null)return {invalid:'The center lies inside a scatterer.'};
    let potential=0;
    const pull=[0,0,0], h=[[0,0,0],[0,0,0],[0,0,0]];
    for(const {r,n,u,w} of samples){
      potential+=u*w/r;
      for(let i=0;i<3;i++){
        pull[i]+=u*w*n[i]/r**2;
        for(let j=0;j<3;j++)h[i][j]+=(u-u0)*(3*n[i]*n[j]-(i===j?1:0))*w/r**3;
      }
    }
    for(let i=0;i<3;i++)h[i][i]-=4*Math.PI*u0/3;
    const factor=2*lab.G/(power*lab.C**2), lagPerW=factor*potential/lab.C**2;
    const tidePerW=factor*principalTide(h), pullPerW=factor*Math.hypot(...pull);
    if(!Number.isFinite(lagPerW)||!Number.isFinite(tidePerW))return {invalid:'The field integral did not converge.'};
    const result={power,forward:forwardPower(run),lagPerW,tidePerW,pullPerW,sites:run.sites.length,solver:run.solver};
    if(includeSamples){
      result.sources=new Float64Array(4*samples.length);
      for(const [i,{p,u,w}] of samples.entries())result.sources.set([...p,factor*u*w/lab.C**2],4*i);
    }
    return result;
  }

  return {solve:stasisSolve,analyze,nearSite,labels:STASIS_LABELS,scatteringStrength,designs:DESIGNS?.designs||{},truePower};
}

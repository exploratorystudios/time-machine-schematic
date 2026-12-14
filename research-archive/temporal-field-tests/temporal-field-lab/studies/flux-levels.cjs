// Everything in flux, level by level: new base chamber → Hyper Time Cube → Temporal Emitter → Temporal Laser.
// Two kinds of temporal wave are computed directly as clock-rate (temporal drag) swings:
//  ψ  : the temporal-charge wave. Exact scalar Liénard–Wiechert sum over every Mass Sphere, retarded, source Q·dτ/dt.
//  grav: plain relativity. The clock potential that any observer can measure (Bardeen potential) obeys
//        ∇²Φ = 4πG·(energy density)/c², so D = (G/c⁴)Σ E_i/|x−x_i|. Every joule is tracked: each sphere's
//        γmc² and each spring's stored energy, which trade places every half-breath.
const G=6.6743e-11,c=299792458,f=50e6,w=2*Math.PI*f,T=1/f;
const M=5.05e6,mS=5.0e6/6,R0=1.75,X=0.25,Rmin=R0-X;
const Q=Math.sqrt(M*Rmin*c*c/(2*G))/6;
const AX=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],NS=12;
const R=t=>R0+X*Math.cos(w*t),V=t=>-X*w*Math.sin(w*t),gam=t=>1/Math.sqrt(1-(V(t)/c)**2),gmax=1/Math.sqrt(1-(X*w/c)**2);
const Es=t=>mS*c*c*(gmax-gam(t));
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
// chamber = {o:centre, lag:time lead (s)}
function psiAt(x,t,chs){let s=0;for(const ch of chs)for(const a of AX){const pos=u=>a.map((v,i)=>ch.o[i]+v*R(u+ch.lag));
  let tr=t;for(let k=0;k<50;k++){const n=t-dist(x,pos(tr))/c;if(Math.abs(n-tr)<1e-15)break;tr=n;}
  const p=pos(tr),d=Math.max(dist(x,p),0.306),b=V(tr+ch.lag)/c,nb=a.reduce((z,v,i)=>z+v*(x[i]-p[i]),0)/d*b;
  s+=-4*G*Q*Math.sqrt(1-b*b)/(c*c*d*(1-nb));}return s;}
function gravAt(x,t,chs,spring='spokes'){let s=0;for(const ch of chs){const u=t+ch.lag;for(const a of AX){const p=a.map((v,i)=>ch.o[i]+v*R(u));
  s+=G*mS*gam(u)/(c*c*Math.max(dist(x,p),0.306));
  if(spring==='core')s+=G*Es(u)/(c**4*Math.max(dist(x,ch.o),0.05));
  else for(let k=0;k<NS;k++){const e=a.map((v,i)=>ch.o[i]+v*R(u)*(k+.5)/NS);s+=G*Es(u)/NS/(c**4*Math.max(dist(x,e),0.05));}}}return s;}
function swing(fn,N=96){let lo=1e99,hi=-1e99,m=0;for(let i=0;i<N;i++){const v=fn(20*T+i*T/N);lo=Math.min(lo,v);hi=Math.max(hi,v);m+=v/N;}return [(hi-lo)/2,m];}
const e=s=>s.toExponential(2);
// geometry
const phi=(1+Math.sqrt(5))/2,ico=[];for(const a of[-1,1])for(const b of[-phi,phi]){ico.push([0,a,b],[a,b,0],[b,0,a]);}
const icoAt=(r,o=[0,0,0])=>ico.map(v=>{const n=Math.hypot(...v);return v.map((z,i)=>o[i]+z*r/n);});
const dir=[1,0.6,0.35].map(v=>v/Math.hypot(1,0.6,0.35));
function table(name,chs,pts,spring){console.log('\n'+name);console.log('   point                     ψ wave swing        gravity swing (spokes | core)');
  for(const [label,x] of pts){const [ps]=swing(t=>psiAt(x,t,chs)),[gs]=swing(t=>gravAt(x,t,chs,'spokes')),[gc]=swing(t=>gravAt(x,t,chs,'core'));
    console.log(`   ${label.padEnd(26)} ±${e(ps)}         ±${e(gs)} | ±${e(gc)}`);}}
const level=process.argv[2]||'all';
if(level==='all'||level==='chamber'){const ch=[{o:[0,0,0],lag:0}];
  table('NEW BASE CHAMBER (5,050 t, 50 MHz)',ch,[['centre',[0,0,0]],['between spheres, 1 m',dir.map(v=>v)],['outside, 3 m',dir.map(v=>3*v)],['10 m',dir.map(v=>10*v)],['100 m',dir.map(v=>100*v)]]);}
if(level==='all'||level==='cube'){
  const opos=icoAt(4.83);
  const emitter=opos.map(o=>({o,lag:0}));
  // Hyper Time Cube idle: its six opposite pairs breathe a sixth of a cycle apart
  const pairs=[];opos.forEach((o,i)=>{let j=opos.findIndex(p=>dist(p,o.map(v=>-v))<1e-6);pairs.push(Math.min(i,j));});
  const ids=[...new Set(pairs)];const cube=opos.map((o,i)=>({o,lag:ids.indexOf(pairs[i])*T/6}));
  const pts=[['centre',[0,0,0]],['inside one chamber',opos[0]],['just outside, 8 m',dir.map(v=>8*v)],['24 m',dir.map(v=>24*v)],['100 m',dir.map(v=>100*v)],['1 km',dir.map(v=>1000*v)]];
  table('HYPER TIME CUBE (12 chambers at 4.83 m, six pairs a sixth of a cycle apart)',cube,pts);
  table('TEMPORAL EMITTER (the cube with all 12 breathing together)',emitter,pts);}
if(level==='all'||level==='laser'){
  // Temporal Laser: 24 emitters on a 3 m ring + 24 on a 6 m ring, outer ring 1.84 ns early, focus 24 m ahead.
  // Each emitter's ψ is taken from the 12-chamber emitter above, computed as a point source of the same strength.
  const one=icoAt(4.83).map(o=>({o,lag:0}));
  const far=100,[a]=swing(t=>psiAt([0,0,far],t,one)); const strength=a*far;  // ψ·r of one emitter, far field
  // phase of one emitter's far field
  let best=0,bt=0;for(let i=0;i<200;i++){const t=20*T+i*T/200,v=psiAt([0,0,far],t,one);if(Math.abs(v)>best){best=Math.abs(v);bt=t;}}
  const em=[];for(const [ring,lead] of [[3,0],[6,1.84e-9]])for(let k=0;k<24;k++){const th=2*Math.PI*(k+(ring===6?.5:0))/24;em.push({o:[ring*Math.cos(th),ring*Math.sin(th),0],lead});}
  const psiL=(x,t)=>em.reduce((s,q)=>{const d=dist(x,q.o);return s+strength/d*Math.cos(w*(t+q.lead-d/c));},0);
  console.log(`\nTEMPORAL LASER (48 emitters; one emitter's ψ far field = ${e(strength)} m / r)`);
  for(const [label,x] of [['focus, 24 m ahead',[0,0,24]],['24 m behind',[0,0,-24]],['24 m to the side',[24,0,0]],['100 m ahead',[0,0,100]]]){
    const [s]=swing(t=>psiL(x,t),200);console.log(`   ${label.padEnd(26)} ψ ±${e(s)}   (one emitter at that range: ±${e(strength/dist(x,[0,0,0]))})`);}
  console.log('   gravity: each emitter keeps its own energy, so outside the emitters the measurable gravity swing is the cube value above, summed with no gain.');}

// New base Time Chamber with everything in flux: clock-rate (temporal drag) swings from every source, retarded.
// Plain relativity (linearized, harmonic gauge): drag D = (G/c⁴)∫(T00+Tkk)_ret/|x−x'|, point sources get the
// Liénard–Wiechert factor 1/(1−n·β). Sources: six Mass Spheres (rest + kinetic energy + momentum flux),
// the magnetic springs (stored energy + the stress that pushes the spheres), plus the spheres' temporal charge ψ.
// Usage: node new-chamber-flux.cjs [spring=spokes|core]
const G=6.6743e-11,c=299792458,f=50e6,w=2*Math.PI*f,T=1/f;
const M=5.05e6, mS=5.0e6/6, R0=1.75, X=0.25, Rmin=R0-X;   // research-size new chamber
const where=process.argv[2]||'spokes';
const axes=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const R=t=>R0+X*Math.cos(w*t), V=t=>-X*w*Math.sin(w*t), A=t=>-X*w*w*Math.cos(w*t);
const gam=t=>1/Math.sqrt(1-(V(t)/c)**2), gmax=1/Math.sqrt(1-(X*w/c)**2);
const Es=t=>mS*c*c*(gmax-gam(t));                 // spring energy per sphere (energy conservation)
const F=t=>mS*gam(t)**3*A(t);                      // outward force the spring puts on a sphere (exact, radial)
const Qtot=Math.sqrt(M*Rmin*c*c/(2*G)), q=Qtot/6;  // temporal charge at the Strong-Wave limit
const NS=30;
function retarded(x,pos,t){let tr=t;for(let i=0;i<60;i++){const p=pos(tr),d=Math.hypot(x[0]-p[0],x[1]-p[1],x[2]-p[2]);const n=t-d/c;if(Math.abs(n-tr)<1e-16)break;tr=n;}return tr;}
function sample(x,t){let sph=0,spring=0,psi=0;
  for(const a of axes){
    const pos=s=>a.map(v=>v*R(s)), tr=retarded(x,pos,t), p=pos(tr), d=Math.hypot(x[0]-p[0],x[1]-p[1],x[2]-p[2]);
    const b=V(tr)/c, nb=((x[0]-p[0])*a[0]+(x[1]-p[1])*a[1]+(x[2]-p[2])*a[2])/d*b, lw=1/(1-nb), g=gam(tr);
    sph+=G*mS*g*(1+b*b)/(c*c*Math.max(d,0.306))*lw;             // T00+Tkk of a moving mass
    psi+=-4*G*q*Math.sqrt(1-b*b)/(c*c*Math.max(d,0.306))*lw;    // scalar Liénard–Wiechert, source Q·dτ/dt
    if(where==='core'){const tc=t-Math.hypot(...x)/c;spring+=G*(Es(tc)+F(tc)*R(tc))/(c**4*Math.max(Math.hypot(...x),0.05));}
    else for(let k=0;k<NS;k++){const s=(k+.5)/NS, ep=u=>a.map(v=>v*s*R(u)), te=retarded(x,ep,t), e=ep(te), de=Math.max(Math.hypot(x[0]-e[0],x[1]-e[1],x[2]-e[2]),0.05);
      const be=s*V(te)/c, nbe=((x[0]-e[0])*a[0]+(x[1]-e[1])*a[1]+(x[2]-e[2])*a[2])/de*be;
      spring+=G*(Es(te)+F(te)*R(te))/NS/(c**4*de)/(1-nbe);}      // spring energy + its stress (∫Tkk = F·R)
  }
  return {sph,spring,grav:sph+spring,psi};}
console.log(`New base chamber: ${M/1e3} t, breath ±${X} m at ${R0} m, ${f/1e6} MHz, peak ${(X*w/c).toFixed(3)}c; springs: ${where}`);
console.log(`kinetic⇄spring energy in flux: ${(6*mS*c*c*(gmax-1)).toExponential(3)} J per half-breath; peak spring force ${(mS*gmax**3*X*w*w).toExponential(3)} N per sphere`);
console.log(`temporal charge (Strong-Wave limit): ${Qtot.toExponential(3)} kg-eq total`);
const dir=[1,0.6,0.35].map(v=>v/Math.hypot(1,0.6,0.35)), N=160;
console.log('distance |  gravity: mean drag   swing (all sources)   [spheres / springs]  |  temporal-charge ψ: swing');
for(const r of [0,0.8,3,5,10,30,100,1000]){
  const x=dir.map(v=>v*r), keys=['sph','spring','grav','psi'], lo={},hi={},mean={};
  for(const k of keys){lo[k]=1e99;hi[k]=-1e99;mean[k]=0;}
  for(let i=0;i<N;i++){const s=sample(x,10*T+i*T/N);for(const k of keys){lo[k]=Math.min(lo[k],s[k]);hi[k]=Math.max(hi[k],s[k]);mean[k]+=s[k]/N;}}
  const sw=k=>((hi[k]-lo[k])/2).toExponential(2);
  console.log(`${String(r).padStart(6)} m | ${mean.grav.toExponential(3)}  ±${sw('grav')}  [${sw('sph')} / ${sw('spring')}] | ±${sw('psi')}  (mean ${mean.psi.toExponential(2)})`);
}

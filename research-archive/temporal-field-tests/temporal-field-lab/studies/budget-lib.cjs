// Lab engine with custom chamber sites, plus the Strong-Wave Law mass bill for any design.
const fs=require('fs');const D=require('path').resolve(__dirname,'..')+'/';
let sw=fs.readFileSync(D+'stasis-wave.js','utf8');
const p1="sites=d.sites;designCrystal=d.crystalCount;}", p2="return {field,n,sets:m};";
if(!sw.includes(p1)||!sw.includes(p2))throw 'patch points missing';
sw=sw.replace(p1,p1+"\n    if(crystal.customSites){sites=crystal.customSites.map(p=>p.slice());designCrystal=sites.length;}")
     .replace(p2,"globalThis.LAST={UR,UI,n,SX,SY,SZ};"+p2);
const src=['emitted-pulse.js','temporal-crystal.js','designed-structures.js'].map(f=>fs.readFileSync(D+f,'utf8')).concat([sw]).join('\n').replace(/'use strict';/g,'');
const engine=new Function(src+';return createStasisWave({C:299792458,G:6.674e-11,TAU:2*Math.PI},createEmittedPulse(),createTemporalCrystal(),600);')();
const base={pattern:'sc',unit:'point',spacing:2.818,radius:11,cavity:.5,strength:'5',frequency:50e6,geometry:'disk',cancel:'off',coupling:'energy',
  stasis:{set:'cube8',phasing:'bright',outer:'none',arms:'off',outerDistance:21},lasers:'mirror',design:'reflector'};
const G=6.674e-11,c=299792458,sigma=16*Math.PI*G/c**2,CEN=[24,0,0];
const k=2*Math.PI*50e6/c, Ru=2.08/k, j1=0.436, s=5, alpha=4*Math.PI*s/k/Math.sqrt(1+s*s);
const TARGET=1-0.952319;   // the same wave lag as today's chamber
// Evaluate a site list: wave lag per watt, power for the target lag, and the mass every unit must carry.
// Each chamber fills FIT of the gap to its nearest neighbour: breathing radius 60%, stroke 40% of that (capped at the ideal radius).
const FIT=0.45,XMAX=0.5;   // stroke capped at 0.5 m (kx ≈ 0.5) to stay in the linear regime
function nearest(X,Y,Z,n){const d=new Float64Array(n).fill(1e9);for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){const r=Math.hypot(X[i]-X[j],Y[i]-Y[j],Z[i]-Z[j]);if(r<d[i])d[i]=r;if(r<d[j])d[j]=r;}return d;}
function evaluate(sites,stroke=0.5){
  const a=engine.analyze({...base,customSites:sites});
  if(a.invalid)return {invalid:a.invalid};
  // re-run the solve to read each unit's local field (analyze's run is internal)
  engine.solve({...base,customSites:sites});
  const {UR,UI,n,SX,SY,SZ}=globalThis.LAST, Pw=engine.truePower; // same run as analyze up to determinism
  const P=TARGET/a.lagPerW, scale=Math.sqrt(P/a.power);
  let M=0,phi=0,Min=0;const per=new Float64Array(n),dnn=nearest(SX,SY,SZ,n);
  for(let j=0;j<n;j++){const Lj=FIT*dnn[j],Rj=Math.min(Ru,.6*Lj),xj=Math.min(XMAX,Lj-Rj),kr=k*Rj,J1=Math.sin(kr)/(kr*kr)-Math.cos(kr)/kr;
    const A=Math.hypot(UR[j],UI[j])/alpha*scale,Q=alpha*A/(sigma*k*J1*xj),m=2*G*Q*Q/(Rj*c*c),r=Math.hypot(SX[j]-CEN[0],SY[j],SZ[j]);
    per[j]=m;M+=m;phi+=G*m/(c*c*r);if(r<11)Min+=m;}
  return {lagPerW:a.lagPerW,power:P,mass:M,innerMass:Min,phi,weightRate:Math.sqrt(Math.max(0,1-2*phi)),per,n};
}
const ref=engine.solve(base).sites;   // today's 4,738 sites
module.exports={engine,base,evaluate,ref,CEN};

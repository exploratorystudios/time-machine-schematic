// How strong is the temporal wave at each unit at the 4e45 W operating point, and what charge/mass must a unit carry
// to re-throw it? A unit at strength s re-radiates f0 = |α|·A; a breathing charge Q with stroke x gives f0 = σ Q k j1(kR) x.
// No negative energy: a charge Q spread over radius R binds ≈ 2GQ²/R, so the unit needs gravitating mass ≥ 2GQ²/(R c²).
const fs=require('fs');const D='/home/thewindmage/Documents/time-machine/tests/temporal-field-lab/';
let sw=fs.readFileSync(D+'stasis-wave.js','utf8');
sw=sw.replace("return {field,n,sets:m};","globalThis.LAST={UR,UI,n,SX,SY,SZ};return {field,n,sets:m};");
const src=['emitted-pulse.js','temporal-crystal.js','designed-structures.js'].map(f=>fs.readFileSync(D+f,'utf8')).concat([sw]).join('\n').replace(/'use strict';/g,'');
const engine=new Function(src+';return createStasisWave({C:299792458,G:6.674e-11,TAU:2*Math.PI},createEmittedPulse(),createTemporalCrystal(),600);')();
const base={pattern:'sc',unit:'point',spacing:2.818,radius:11,cavity:.5,strength:'5',frequency:50e6,geometry:'disk',cancel:'off',coupling:'energy',
  stasis:{set:'cube8',phasing:'bright',outer:'none',arms:'off',outerDistance:21},lasers:'mirror',design:'reflector'};
const G=6.674e-11,c=299792458,sigma=16*Math.PI*G/c**2;
const run=engine.solve(base),k=run.k,s=5,PW=4e45,scale=Math.sqrt(PW/engine.truePower(run));
const {UR,UI,n,SX,SY,SZ}=globalThis.LAST;const alpha=4*Math.PI*s/k/Math.sqrt(1+s*s);
const core=run.field([24,0,0]);console.log('core wave amplitude ψ =',(Math.hypot(...core)*scale).toFixed(3));
const Ru=2.08/k, j1=0.436;                       // optimal breathing radius and its factor
const xs=(process.argv[2]||'0.25,0.5,1').split(',').map(Number);
const rows=[];for(let j=0;j<n;j++){const A=Math.hypot(UR[j],UI[j])/alpha*scale;rows.push({A,r:Math.hypot(SX[j]-24,SY[j],SZ[j])});}
rows.sort((a,b)=>a.r-b.r);
const pct=p=>rows.map(v=>v.A).sort((a,b)=>a-b)[Math.floor(p*(n-1))];
console.log(`units ${n}; wave amplitude at units: median ${pct(.5).toExponential(2)}, max ${pct(1).toExponential(2)}, min ${pct(0).toExponential(2)}`);
for(const band of [[0,5],[5,11],[11,20],[20,46]]){const b=rows.filter(v=>v.r>=band[0]&&v.r<band[1]);if(b.length)console.log(`  ${band[0]}–${band[1]} m: ${b.length} units, mean ψ ${(b.reduce((t,v)=>t+v.A,0)/b.length).toExponential(2)}`);}
for(const x of xs){
  let M=0,maxC=0;for(const v of rows){const Q=alpha*v.A/(sigma*k*j1*x),m=2*G*Q*Q/(Ru*c*c);M+=m;maxC=Math.max(maxC,2*G*m/(c*c*Ru));}
  const Cs=2*G*M/(c*c*46);
  console.log(`stroke ${x} m: total gravitating mass ≥ ${M.toExponential(2)} kg (${(M/1.989e30).toExponential(2)} Suns); structure 2GM/(Rc²) = ${Cs.toExponential(2)} (black hole at 1); worst unit ${maxC.toExponential(2)}`);
}
// The units' own weight: potential at the core and how the mass splits by band.
for(const x of xs){
  let phi=0;const band={};for(const v of rows){const Q=alpha*v.A/(sigma*k*j1*x),m=2*G*Q*Q/(Ru*c*c);phi+=G*m/(c*c*v.r);const b=v.r<5?'0-5':v.r<11?'5-11':v.r<20?'11-20':'20-46';band[b]=(band[b]||0)+m;}
  const g=k*Ru*j1*j1; // ideal coupling at the no-negative-energy edge
  console.log(`stroke ${x} m: core potential GM/(c²r) summed = ${phi.toFixed(3)} -> weight alone ≈ ${Math.sqrt(Math.max(0,1-2*phi)).toFixed(3)} s/s; mass by band (Earths):`,Object.fromEntries(Object.entries(band).map(([a,b])=>[a,+(b/5.97e24).toPrecision(3)])),`; coupling g ≈ ${g.toFixed(2)} → loss Q ≥ ${(1e7/g).toExponential(1)}`);
}

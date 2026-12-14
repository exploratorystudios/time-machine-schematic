// Lossy resonant scatterers in the real chamber solve. ETA = internal loss ÷ radiative loss of each unit.
const fs=require('fs');const D='/home/thewindmage/Documents/time-machine/tests/temporal-field-lab/';
let sw=fs.readFileSync(D+'stasis-wave.js','utf8');
const a="dIm=k*alpha0/(4*Math.PI)", b="return {field,n,sets:m};";
if(!sw.includes(a)||!sw.includes(b))throw 'patch points missing';
sw=sw.replace(a,"dIm=k*alpha0/(4*Math.PI)*(1+globalThis.ETA)").replace(b,"globalThis.LAST={UR,UI,n};"+b);
const src=['emitted-pulse.js','temporal-crystal.js','designed-structures.js'].map(f=>fs.readFileSync(D+f,'utf8')).concat([sw]).join('\n').replace(/'use strict';/g,'');
const engine=new Function(src+';return createStasisWave({C:299792458,G:6.674e-11,TAU:2*Math.PI},createEmittedPulse(),createTemporalCrystal(),600);')();
const base={pattern:'sc',unit:'point',spacing:2.818,radius:11,cavity:.5,strength:'5',frequency:50e6,geometry:'disk',cancel:'off',coupling:'energy',
  stasis:{set:'cube8',phasing:'bright',outer:'none',arms:'off',outerDistance:21}};
const G=6.674e-11,c=299792458;
const etas=(process.argv[2]||'0,1e-4,1e-3,1e-2,0.1,1').split(',').map(Number), S=process.argv[3]||'5';
let ref=null;
for(const eta of etas){
  globalThis.ETA=eta;
  const run=engine.solve({...base,strength:S,lasers:'mirror',design:'reflector'});
  const {UR,UI,n}=globalThis.LAST, K=c**4*run.omega/(32*Math.PI*G);
  let sc=0;for(let j=0;j<n;j++)sc+=K*run.k*(UR[j]**2+UI[j]**2)/(4*Math.PI);
  const out=engine.truePower(run), abs=eta*sc, P=out+abs, u=run.energy([24,0,0]);
  const perW=u/P; if(ref===null)ref=perW;
  console.log(JSON.stringify({eta,units:n,core:u.toExponential(3),leak:out.toExponential(3),absorbed:abs.toExponential(3),scatteredFlow:sc.toExponential(3),perWatt:(perW/ref).toFixed(4),scatterPerWatt:(sc/P).toExponential(3)}));
}

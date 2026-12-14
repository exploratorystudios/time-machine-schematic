// What happens if a Time Stasis Chamber (Option A) sits at the centre of a much larger one?
// Big chamber = Option A scaled up k× (room wall at 7.28k m, outer wall at 1042.6k m). Two versions:
//   SELFSIM: every part scaled k× too (its waves at 3.28 GHz/k), so alone it is exactly Option A, mass ×k;
//   fixed parts: same 50 MHz Time Chambers and Strong-Wave law, so the walls cost relatively less at large size.
// The small chamber (0.241 Suns, 1.04 km) floats in the big room. Exact GR (β = 0) with the small chamber's mass
// inside the big room wall. The passenger's clock = small chamber's own factor × the big room's lapse there.
const path=require('path'),{execFileSync}=require('child_process');
const kk=process.argv[2]?process.argv.slice(2).map(Number):[250,1000,1e4,1e6];
const smallClock=0.008590, smallM=0.2410*1476.6, smallR=1042.58;         // metres (geometric)
if(process.env.CHILD){
  const k=+process.env.K;const {model,L,SUN}=require('./nested-chamber-model.cjs');
  const M=model(0,-0.9,0.9,0.088), Ro=1042.58/7.279632092053167;
  const solve=Min=>{globalThis.MIN=Min;let c=0.0086,r;for(let i=0;i<5;i++){r=M.integrate(0,Ro,c);if(!r)return null;c=r.clock;}return r;};
  const alone=solve(0), nest=solve(smallM/L);
  // lapse in the big room: N(r) = C·sqrt(1−2Ms/r), matched to N(room wall) = nest.clock
  const C=nest?nest.clock/Math.sqrt(1-2*(smallM/L)):NaN;
  console.log(JSON.stringify({k,L,alone:alone&&{clock:alone.clock,Msun:alone.M/SUN,Rkm:alone.Ro*L/1e3,cmax:alone.cmax},
    nest:nest&&{roomWallLapse:nest.clock,C,passenger:smallClock*C,Msun:nest.M/SUN,cmax:nest.cmax}}));
  process.exit(0);}
for(const sim of ['SELFSIM','fixed']){
  console.log(`\n${sim==='SELFSIM'?'Everything scaled k× (waves at 3.28 GHz/k)':'Same 50 MHz parts, structure scaled k×'}`);
  for(const k of kk){
    const env={...process.env,CHILD:1,K:k,LROOM:7.279632092053167*k};if(sim==='SELFSIM')env.SELFSIM=1;
    const o=JSON.parse(execFileSync('node',[__filename],{env}).toString());
    if(!o.alone){console.log(`k=${k}: no solution alone`);continue;}
    const n=o.nest;
    console.log(`k=${String(k).padEnd(7)} big alone ${o.alone.clock.toFixed(6)} s/s, ${o.alone.Msun.toPrecision(4)} Suns, ${o.alone.Rkm.toPrecision(4)} km`
      +(n?` | nested: big room lapse ${n.C.toFixed(6)}, passenger ${n.passenger.toExponential(4)} s/s = 1 h inside : ${(1/n.passenger).toFixed(0)} h out (${(1/n.passenger/8766).toFixed(2)} yr), total ${(n.Msun+0.241).toPrecision(4)} Suns`:' | nested: no solution'));
  }}

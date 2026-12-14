const L=require('./budget-lib.cjs');const E=5.97e24;
const r=p=>Math.hypot(p[0]-L.CEN[0],p[1],p[2]);
const counts={};for(const p of L.ref){const b=Math.floor(r(p));counts[b]=(counts[b]||0)+1;}
console.log('units per metre of radius (first 20 m):',JSON.stringify(Object.fromEntries(Object.entries(counts).filter(([b])=>b<20))));
for(const cut of (process.argv[2]||'0,2,3,4,5,6,8,11').split(',').map(Number)){
  const sites=L.ref.filter(p=>r(p)>=cut);const e=L.evaluate(sites);
  if(e.invalid){console.log(cut,e.invalid);continue;}
  console.log(`hollow to ${String(cut).padStart(2)} m: ${String(sites.length).padStart(4)} units, power ${e.power.toExponential(2)} W, mass ${(e.mass/E).toPrecision(3)} Earths (inner ${(e.innerMass/E).toPrecision(3)}), weight alone ${e.weightRate.toFixed(3)} s/s`);
}

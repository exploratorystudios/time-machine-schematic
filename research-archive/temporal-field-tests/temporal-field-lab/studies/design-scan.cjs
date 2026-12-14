// Compare chamber layouts and springs: resonance, coupling g, s-wave purity, optical-theorem check.
const {analyse,sigma,Gc,c,C}=require('./charge-chamber.cjs');
const f0=50e6,w0=2*Math.PI*f0,k0=w0/c;
const PHI=(1+Math.sqrt(5))/2;
const layouts={
  'octahedron 6 (research layout)':[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],
  'icosahedron 12':[-1,1].flatMap(a=>[-1,1].flatMap(b=>[[0,a,b*PHI],[b*PHI,0,a],[a,b*PHI,0]])).map(p=>p.map(v=>v/Math.hypot(...p))),
  'cube 8':[-1,1].flatMap(a=>[-1,1].flatMap(b=>[-1,1].map(cc=>[a,b,cc].map(v=>v/Math.sqrt(3))))),
};
function build(dirs,R,m,q,mode,lossQ){
  const n=dirs.length,P=dirs.map(d=>d.map(v=>v*R)),K=Array.from({length:n},()=>Array(n).fill(0));
  const Kb=m*w0**2;          // target: the chosen mode sits at 50 MHz
  if(mode==='independent'){for(let i=0;i<n;i++)K[i][i]=Kb;}                       // each sphere on its own radial spring
  if(mode==='core-coupled'){ // soft own springs + a core that resists total volume change: breathing at 50 MHz, others at 0.6×
    const ka=Kb*.36,kc=(Kb-ka)/n;for(let i=0;i<n;i++)for(let j=0;j<n;j++)K[i][j]=(i===j?ka:0)+kc;}
  return {P,n:dirs,K,m:Array(n).fill(m),q:Array(n).fill(q),lossQ};
}
const R=+process.argv[2]||1.75, frac=+process.argv[3]||1e-4;
console.log(`breathing radius ${R} m, kR=${(k0*R).toFixed(2)}`);
for(const [name,dirs] of Object.entries(layouts))for(const mode of ['independent','core-coupled']){
  const n=dirs.length, m=5e6/6;   // research sphere mass
  // charge chosen so the ideal breathing g = frac (g = 4·σ'... computed numerically below)
  let q=1e14;const ch0=build(dirs,R,m,q,mode,1e30);
  // find resonance width numerically: scan near 50 MHz for |s| peak and width
  const scan=[];for(let t=-60;t<=60;t++){const w=w0*(1+t*frac/20);const a=analyse(ch0,w);scan.push([w,a]);}
  const pk=scan.reduce((b,v)=>C.abs(v[1].alpha)>C.abs(b[1].alpha)?v:b);
  const a=pk[1], k=pk[0]/c;
  console.log(`${name.padEnd(32)} ${mode.padEnd(13)} peak at ${(pk[0]/w0).toFixed(6)}×50MHz  |α|k/4π=${(C.abs(a.alpha)*k/(4*Math.PI)).toFixed(3)} (unitarity 1)  Im(1/α)/(k/4π)=${(a.inv[1]/(k/(4*Math.PI))).toFixed(3)}  s-wave share=${(100*a.pure).toFixed(1)}%`);
}

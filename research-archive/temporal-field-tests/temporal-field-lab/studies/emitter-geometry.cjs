// Temporal Emitter with real geometry: 12 base chambers (4.6 m across, 50 MHz) on an icosahedron, all in step.
// Radiated power relative to 12 independent chambers = Σ_ij j0(k|r_i−r_j|)/12 (exact for monopole sources).
const k=2*Math.PI*50e6/299792458, phi=(1+Math.sqrt(5))/2, V=[];for(const a of[-1,1])for(const b of[-phi,phi])V.push([0,a,b],[a,b,0],[b,0,a]);
const j0=x=>x<1e-9?1:Math.sin(x)/x, edge=2/Math.hypot(0,1,phi);
console.log('cube radius   edge (≥ 4.6 m to fit)   power vs 12 separate chambers   wave amplitude vs one chamber (all directions)');
for(const R of [4.37,4.5,4.83,5.5,6,7,8,10,12]){const P=V.map(v=>v.map(x=>x*R/Math.hypot(...v)));let s=0;
  for(const a of P)for(const b of P)s+=j0(k*Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]));
  console.log(`  ${R.toFixed(2)} m       ${(R*edge).toFixed(2)} m                ${(s/12).toFixed(3)}                          ${Math.sqrt(s).toFixed(2)}×${R===4.83?'   ← current design':''}`);}

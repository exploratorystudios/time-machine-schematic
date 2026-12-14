// "Gravitational Stabilization Coupling": the inverse of the new base chamber — a central mass, six smaller masses breathing in
// and out at 50 MHz on six electromagnets — used to make gravitational fields that cancel the pull at the bubble's edge.
const G=6.6743e-11,c=299792458,f=50e6,w=2*Math.PI*f,g0=9.81;
// 1) the device itself: six masses m on ±x,±y,±z at R(t) = 1.75 ± 0.25 m, central mass Mc. Tidal field (∂²Φ) at a point.
const m=833e3,Mc=5050e3-6*m;  // same 5,050 t as the base chamber
function tidal(p,R){const T=[[0,0,0],[0,0,0],[0,0,0]];const src=[[0,0,0,Mc]];for(const a of [0,1,2])for(const s of [1,-1]){const q=[0,0,0];q[a]=s*R;src.push([...q,m]);}
  for(const [x,y,z,M] of src){const d=[p[0]-x,p[1]-y,p[2]-z],r=Math.hypot(...d);if(r<1e-6)continue;for(let i=0;i<3;i++)for(let j=0;j<3;j++)T[i][j]+=G*M*((i===j?1:0)/r**3-3*d[i]*d[j]/r**5);}return T;}
const sw=p=>{const a=tidal(p,2.0),b=tidal(p,1.5);return Math.max(...a.flat().map((v,i)=>Math.abs(v-b.flat()[i])))/2;};
console.log(`device (5,050 t, ±0.25 m at 50 MHz): tidal swing at its centre ±${sw([0,0,0]).toExponential(2)} s⁻² (cancels by symmetry); 1 m off-centre ±${sw([1,0.3,0.2]).toExponential(2)} s⁻²; at 10 m ±${sw([10,3,2]).toExponential(2)} s⁻²`);
// its gravitational waves (quadrupole formula): the breathing is octahedral, so the quadrupole is zero; ℓ=4 radiates ~ (ωR/c)⁴ less still
console.log(`  radiated gravitational-wave power: 0 at quadrupole order (all six breathe together); even out of step (one pair alone): P = ${(G/(5*c**5)*(2*m*0.25*2*1.75*w**3)**2/1).toExponential(2)} W`);
// 2) what it must cancel: the bubble edge (bubble.cjs, β −1000, λ 0.14 m): head-to-foot 8.5e17 m/s² over 2 m
const need=8.48e17/2;
console.log(`needed: a static tidal field of ${need.toExponential(2)} s⁻² (edge pull per metre), i.e. ${(need/sw([1,0.3,0.2])).toExponential(1)}× this device`);
// 3) the part no gravitational field in empty space can cancel: the edge's pull is along r only (a one-axis tidal tensor
//    diag(a,0,0)). Vacuum gravity — static fields AND gravitational waves — is trace-free (§3.2: "breathing needs energy"),
//    so it can remove at most the trace-free part diag(2a/3,−a/3,−a/3). The isotropic part a/3 always stays.
console.log(`left over even with a perfect vacuum canceller: isotropic part ${(need/3).toExponential(2)} s⁻² → ${(need/3*2/g0).toExponential(1)} g head-to-foot`);
console.log(`  cancelling that part needs energy density AT the passenger: ε ≈ c²·a/(4πG·…) ~ ${(need/3/(4*Math.PI*G)*c*c).toExponential(1)} J/m³ (≈ ${(need/3/(4*Math.PI*G)).toExponential(1)} kg/m³ inside the body)`);

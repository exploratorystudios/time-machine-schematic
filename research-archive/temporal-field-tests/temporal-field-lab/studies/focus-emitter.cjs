// An extra Temporal Emitter at the dish's focus, fired as the converging wave arrives (owner's experiment, 2026-12-12).
// Scalar wave model as in the lab: point sources q_j, ψ = Σ q_j e^{ik|r−r_j|}/(4π|r−r_j|), 50 MHz, λ = 6 m.
// Total radiated power  P ∝ Σ_ij Re(q_i q_j*) sinc(k r_ij)   (mutual coupling included exactly).
// Far field in direction n: F(n) = Σ q_j e^{−ik n·r_j}; forward = the dish's open side (+x).
const D=require("./dish-packing.json")["48"],R=+(process.env.DISHR||48.1),k=2*Math.PI*50e6/299792458,F=[24,0,0];
const dish=D.P.map(([u,v,w])=>[F[0]-R*w,R*u,R*v]);
// Dish emitters all R from the focus, so they fire together: q = e^{-ikR} makes their waves reach the focus with phase 0.
const qd={re:Math.cos(-k*R),im:Math.sin(-k*R)};
const sinc=x=>x<1e-9?1:Math.sin(x)/x, dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
function analyse(b,phi){ // focus emitter strength b (in units of one dish emitter), phase phi relative to the arriving wave
  const src=dish.map(p=>({p,q:qd})); if(b)src.push({p:F,q:{re:b*Math.cos(phi),im:b*Math.sin(phi)}});
  let P=0;for(const s of src)for(const t of src){const c=s.q.re*t.q.re+s.q.im*t.q.im;P+=c*sinc(k*dist(s.p,t.p));}
  // forward/backward split from the far field (Fibonacci sphere)
  let Pf=0,Pt=0;const N=6000;
  for(let i=0;i<N;i++){const z=1-2*(i+.5)/N,r=Math.sqrt(1-z*z),a=i*Math.PI*(3-Math.sqrt(5)),n=[z,r*Math.cos(a),r*Math.sin(a)];
    let re=0,im=0;for(const s of src){const ph=-k*(n[0]*s.p[0]+n[1]*s.p[1]+n[2]*s.p[2]);re+=s.q.re*Math.cos(ph)-s.q.im*Math.sin(ph);im+=s.q.re*Math.sin(ph)+s.q.im*Math.cos(ph);}
    const I=re*re+im*im;Pt+=I;if(n[0]>0)Pf+=I;}
  // peak forward intensity (on axis, beyond the focus)
  let re=0,im=0;for(const s of src){const ph=-k*s.p[0];re+=s.q.re*Math.cos(ph)-s.q.im*Math.sin(ph);im+=s.q.re*Math.sin(ph)+s.q.im*Math.cos(ph);}
  return {P,fwd:Pf/Pt,axis:re*re+im*im};
}
const base=analyse(0,0), one=1; // one isolated emitter radiates P = 1 in these units
console.log(`dish alone: power ${base.P.toFixed(1)} (48 isolated emitters = 48), forward share ${(100*base.fwd).toFixed(1)}%, on-axis forward intensity ${base.axis.toFixed(0)}`);
for(const b of [1,4,16,48]){
  let best=null,worst=null;
  for(let i=0;i<360;i++){const phi=i*Math.PI/180,r=analyse(b,phi),fwdP=r.P*r.fwd;
    if(!best||fwdP>best.fwdP)best={phi,fwdP,...r};if(!worst||r.P<worst.P)worst={phi,...r};}
  const added=best.P-base.P, alone=b*b, extra=added-alone;
  console.log(`\nfocus emitter ${b}× one dish emitter:`);
  console.log(`  best timing ${(best.phi*180/Math.PI).toFixed(0)}° after the crest arrives: forward power ×${(best.fwdP/(base.P*base.fwd)).toFixed(2)}, on-axis ×${(best.axis/base.axis).toFixed(2)}, forward share ${(100*best.fwd).toFixed(1)}%`);
  console.log(`  it adds ${added.toFixed(1)} units: ${alone} of its own + ${extra.toFixed(1)} from interference with the passing wave (${(100*extra/alone).toFixed(0)}% bonus)`);
  console.log(`  opposite timing (${(worst.phi*180/Math.PI).toFixed(0)}°): total power ${worst.P.toFixed(1)} vs ${(base.P+alone).toFixed(1)} uncoupled → drains ${(base.P+alone-worst.P).toFixed(1)} units from the wave`);
}
// The "kick": expand only when the crest arrives (within a fraction d of the cycle), sit contracted otherwise.
console.log(`\nkick timing (expand and contract within a fraction d of each 20 ns cycle, same ±0.25 m stroke):`);
for(const d of [1,0.5,0.3,0.26]){const M=4000;let c1r=0,c1i=0,tot=0;
  for(let i=0;i<M;i++){const t=i/M,s=t<d?(1-Math.cos(2*Math.PI*t/d))/2:0;c1r+=s*Math.cos(2*Math.PI*t)/M;c1i+=s*Math.sin(2*Math.PI*t)/M;}
  const c1=2*Math.hypot(c1r,c1i); // fundamental amplitude, in units of the full stroke; smooth breath gives 0.5
  console.log(`  d = ${d}: 50 MHz content ${(c1/0.5).toFixed(2)}× the smooth breath, peak sphere speed ${(0.26/d).toFixed(2)}c`);}

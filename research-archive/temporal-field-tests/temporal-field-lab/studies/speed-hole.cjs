// "Speed-up Time Hole": can a static room's clock run FASTER than infinity's (N_room > 1)?
// Static, spherical, G = c = 1:  (ln N)' = (m + 4πr³p_r)/(r(r − 2m)),  m' = 4πr²ε,  N(∞) = 1.
// Claim: if ε + p_r ≥ 0 everywhere (the null energy condition, radial), then N(r) ≤ √(1 − 2m(r)/r) ≤ 1 everywhere.
// Proof: p_r ≥ −ε ⇒ m + 4πr³p_r ≥ m − r m'.  With u = 2m/r, u' = −2(m − r m')/r², so
//   ln N(r) = −∫_r^∞ (m+4πr³p_r)/(r(r−2m)) ≤ ∫_r^∞ u'/(2(1−u)) = ½ ln(1 − u(r)).   (Thin shells are limits of this.)
// Below: random profiles test it, then the null-energy-violating case shows what a speed-up would cost.
function lnN0(eps,pr,R=1,n=200000){let m=0,acc=0;const dr=R/n;
  // midpoint rule on each step, with m at the midpoint (second-order accurate)
  for(let i=0;i<n;i++){const r0=i*dr,rm=r0+dr/2,r1=r0+dr,mm=m+4*Math.PI*rm*rm*eps(rm)*dr/2;
    if(rm>0&&rm-2*mm<=1e-9)return null;   // a horizon inside the body: not a static star, reject it
    if(rm>0)acc+=(mm+4*Math.PI*rm**3*pr(rm))/(rm*(rm-2*mm))*dr;m+=4*Math.PI*((r0*r0*eps(r0)+4*rm*rm*eps(rm)+r1*r1*eps(r1))/6)*dr;}
  const M=m;if(2*M>=R)return null;
  return {lnN0:-(acc-.5*Math.log(1-2*M/R)),M};}     // outside: ln N(R) = ½ln(1−2M/R)
// seeded, so every run tests the same 600 bodies
let seed=12345;Math.random=()=>((seed=(seed*1103515245+12345)%2147483648)/2147483648);
let worst=-Infinity,count=0;
for(let t=0;t<600;t++){
  const a=Math.random()*.06,b=Math.random()*4,c=Math.random(),k=Math.floor(Math.random()*5)+1,s=Math.random();
  const cut=Math.random()<.5?1:.2, eps=r=>a*(1+b*Math.cos(k*r*3)**2)*(r<c+.2?1:cut);   // deterministic per body
  const pr=r=>-eps(r)*(s+(1-s)*Math.abs(Math.sin(7*r*k)));            // tension, as strong as the NEC allows
  const o=lnN0(eps,pr);if(!o)continue;count++;worst=Math.max(worst,o.lnN0);}
console.log(`${count} random static bodies obeying ε + p_r ≥ 0: fastest centre clock = ${Math.exp(worst).toFixed(9)} s/s (never above 1)`);
// pure vacuum energy (p = −ε, the dark-energy equation of state) sits exactly on the edge:
for(const a of [.01,.05,.1]){const o=lnN0(()=>a,()=>-a);console.log(`vacuum-energy ball, ε = ${a}: centre clock ${Math.exp(o.lnN0).toFixed(6)} s/s`);}
// The edge needs p_r to jump from −ε to 0 at the surface; any real wall with σ ≥ 0 pushes the clock below 1:
// matching de Sitter inside (f_in = √(1−R²/ℓ²)) to Schwarzschild outside, σ = (f_in − f_out)/(4πR) ≥ 0 ⇒ N_room = f_out/f_in ≤ 1.
// Speed-up needs ε + p_r < 0 (negative energy to a passing light ray). Cost: radial tension beyond the NEC by δ·ε:
for(const d of [.01,.1,.5]){const o=lnN0(()=>.05,()=>-.05*(1+d));console.log(`tension ${(1+d).toFixed(2)}×ε (NEC broken by ${d}): centre clock ${Math.exp(o.lnN0).toFixed(5)} s/s`);}

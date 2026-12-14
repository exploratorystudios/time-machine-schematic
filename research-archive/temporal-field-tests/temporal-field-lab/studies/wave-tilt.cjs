// Do the stored temporal waves make time loops? A loop needs light cones tipped by order 1 (δg ~ 1).
// Wave amplitude from its energy (Isaacson, any metric wave, G = c = 1): ε_w = ω²h²/(32π)  →  h = √(32π ε_w)/ω.
// Option A: waves carry f = 0.8 of the crystal's energy E(r); local frequency f(r) = f_L·e^{−ν/2} (blueshifted inward).
// Hoop check: energy ε_w inside half a wavelength (R = λ/2) gives 2M/R = (8π/3)R²ε_w = π²h²/12.
const {model,L}=require('./st-chamber.cjs');
const M0=model(0,-0.9,0.9,0.088),Ro=1042.58/L;let clock=0.0086,r;
for(let i=0;i<4;i++){r=M0.integrate(0,Ro,clock,true);clock=r.clock;}
const fL=3279669476.7716694,c=299792458;let mx={h:0},mn={h:1};
for(const [rr,m,E,nu] of r.prof){const f=fL*Math.exp(-nu/2),w=2*Math.PI*f*L/c,h=Math.sqrt(32*Math.PI*0.8*E)/w;
  if(h>mx.h)mx={h,rr,f};if(h<mn.h)mn={h,rr,f};}
const show=(k,o)=>console.log(`${k}: h = ${o.h.toExponential(2)} at r = ${(o.rr*L).toFixed(1)} m (local ${(o.f/1e6).toFixed(0)} MHz); light cones tilt ±${(o.h*100).toPrecision(2)}%`);
show('Largest wobble',mx);show('Smallest wobble',mn);
console.log(`Tipping a cone needs h ~ 1: the waves are ${(1/mx.h).toFixed(0)}× too weak.`);
console.log(`Hoop check: one half-wavelength of waves is a horizon at 2M/R = π²h²/12 = 1 → h = ${Math.sqrt(12)/Math.PI.toFixed?.call(Math.PI)?Math.sqrt(12/Math.PI**2).toFixed(2):''}; Option A's waves sit at 2M/R = ${(Math.PI**2*mx.h**2/12).toExponential(1)} per half-wavelength.`);
const need=Math.sqrt(12/Math.PI**2);console.log(`To reach h = ${need.toFixed(2)} at the same frequency, the wave energy would have to be ${((need/mx.h)**2).toExponential(2)}× Option A's.`);

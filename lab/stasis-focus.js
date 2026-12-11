'use strict';

// Hyper-focused temporal waves. A lattice of crystals steers temporal waves inward from every
// direction, so the energy they carry piles up toward the central chamber. Waves crossing in all
// directions carry an isotropic stress p = ρ/3, and the lattice reflects them at its own radius R.
// Their energy slows clocks at the usual fixed exchange rate (energy → slowing set by G), solved
// here exactly in one dimension (static, spherical self-gravity, no weak-field cap).
//   dm/dr = 4πr²ρ,   dp/dr = −(ρ+p)(m+4πr³p)/(r(r−2m)),   p = ρ/3          (G = c = 1, R = 1)
// Holding the waves in balance makes ρ·(clock rate)⁴ constant, so the clock rate at radius r is
// √(1−2M/R)·(ρ(R)/ρ(r))^¼. Focusing harder deepens the core as focus^−¼ while the compactness
// 2GM/(c²R) settles at 3/7: no horizon forms. Past the most massive configuration the balance is
// unstable, and the lattice must keep steering the waves on the light-crossing time R/c.
const stasisFocus=(()=>{
  function profile(rc,h=1e-3){
    const F=(lr,m,rho)=>{const r=Math.exp(lr),p=rho/3;
      return [4*Math.PI*r**3*rho,-3*r*(rho+p)*(m+4*Math.PI*r**3*p)/(r*(r-2*m))];};
    let lr=Math.log(1e-4/Math.sqrt(Math.max(rc,1))),m=4/3*Math.PI*Math.exp(3*lr)*rc,rho=rc;
    const rs=[Math.exp(lr)],rhos=[rho];
    while(lr<0){
      const s=Math.min(h,-lr);
      const [a1,b1]=F(lr,m,rho),[a2,b2]=F(lr+s/2,m+s/2*a1,rho+s/2*b1),
        [a3,b3]=F(lr+s/2,m+s/2*a2,rho+s/2*b2),[a4,b4]=F(lr+s,m+s*a3,rho+s*b3);
      m+=s/6*(a1+2*a2+2*a3+a4);rho+=s/6*(b1+2*b2+2*b3+b4);lr+=s;
      rs.push(Math.exp(lr));rhos.push(rho);
    }
    return {rc,mass:m,edge:rho,rs,rhos};
  }
  // Core density (units of c²/(G R²)) giving the requested core-to-edge energy-density ratio.
  const cache=new Map();
  function solve(focus){
    const key=focus.toPrecision(6);
    if(cache.has(key))return cache.get(key);
    let lo=-4,hi=Math.log10(focus)+1;
    for(let i=0;i<48;i++){const mid=(lo+hi)/2,p=profile(10**mid,4e-3);if(p.rc/p.edge<focus)lo=mid;else hi=mid;}
    const result=profile(10**((lo+hi)/2));
    if(cache.size>64)cache.clear();
    cache.set(key,result);return result;
  }
  // The most massive configuration ends the self-stable range: focus 22.23, compactness 0.4926
  // (stableLimit() recomputes it; precomputed so the page pays nothing for it).
  let stableFocus={focus:22.23,compactness:.4926};
  function stableLimit(recompute=false){
    if(stableFocus&&!recompute)return stableFocus;
    let best=null;
    for(let lg=-2;lg<=2.5;lg+=.01){const p=profile(10**lg,2e-3);if(!best||p.mass>best.mass)best=p;}
    stableFocus={focus:best.rc/best.edge,compactness:2*best.mass};
    return stableFocus;
  }
  // focus: core-to-edge energy density ratio · zone: radius (m) over which the being's clock is
  // uniform to 1% · storage: how long the lattice holds its waves (s), setting the power.
  function create({focus,zone=1,storage=5.15e-3},c,G){
    const p=solve(Math.max(1,focus)), compactness=2*p.mass, edgeRate=Math.sqrt(1-compactness);
    const rateOf=rho=>edgeRate*(p.edge/rho)**.25, core=rateOf(p.rc);
    const index=p.rhos.findIndex(rho=>rateOf(rho)>1.01*core);
    const zoneFraction=index<0?1:p.rs[Math.max(1,index)];
    const radius=zone/zoneFraction, energy=compactness*radius*c**4/(2*G);
    // Wavelength a tenth of the zone or less, measured at the being. Swing amplitude there in the
    // lab's temporal-wave units: A² = 32πG·u/(c²ω²), u = ρc·c⁴/(G R²).
    const carrier=10*c/zone, swing=Math.sqrt(32*Math.PI*p.rc)*c/(radius*2*Math.PI*carrier);
    const limit=stableFocus;
    const rateAt=r=>{
      if(r>=radius)return Math.sqrt(1-compactness*radius/r);
      const x=r/radius;let i=p.rs.findIndex(v=>v>=x);if(i<=0)return core;
      return rateOf(p.rhos[i]);
    };
    const samples=Array.from({length:161},(_,i)=>{const x=zoneFraction*.1*(10/zoneFraction)**(i/160);
      return {r:Math.min(1,x)*radius,rate:rateAt(Math.min(1,x)*radius)};});
    const frame=fraction=>{const time=3600*fraction;return {time,elapsed:time*core,rate:core,radius,rateAt};};
    return {focus:true,name:'Hyper-focused temporal waves',focusRatio:p.rc/p.edge,compactness,edgeRate,
      mean:core,range:[core,core],period:3600,radius,zone,zoneFraction,energy,mass:energy/c**2,
      steering:radius/c,carrier,swing,storage,power:energy/storage,
      stable:p.rc/p.edge<=limit.focus,stableFocus:limit.focus,samples,frame,rateAt};
  }
  return {create,stableLimit,profile};
})();
if(typeof module!=='undefined')module.exports=stasisFocus;

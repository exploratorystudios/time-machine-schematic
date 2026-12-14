// The Hyper-Focusing Lattice built from real temporal-charge Time Chambers.
// The focused waves fill a 20.7 km ball (stasis-focus.js, exact spherical self-gravity, p = ρ/3); the lattice
// holds them at its radius R and steers them. The chambers that face the waves sit at that edge, where the waves are
// weakest and, seen locally, lowest in frequency (blueshift grows inward).
// A wall that reflects totally: a sheet of chambers, spacing d ≤ λ/2 (no stray beams at any angle). Each must
// re-throw f = kψ_i d²/(2π) (sheet of monopoles cancels the incident plane wave), so σQb = 4πf, and its mass is
// m ≥ 2GQ²/(Rmin c²) with b, Rmin from the exact pure-tone stroke table (room = 0.45 d).
const F=require('../stasis-focus.js'),fs=require('fs');
const G=6.674e-11,c=299792458,SUN=1.989e30,EARTH=5.97e24,sig=16*Math.PI*G/c**2;
const tab=JSON.parse(fs.readFileSync('stroke-table.json','utf8')).filter(r=>r.F);{let mx=0;for(const r of tab){mx=Math.max(mx,r.F);r.F=mx;}}
const Fof=kL=>{for(let i=1;i<tab.length;i++)if(kL<=tab[i].kL){const a=tab[i-1],b=tab[i],t=(Math.log(kL)-Math.log(a.kL))/(Math.log(b.kL)-Math.log(a.kL));return Math.exp(Math.log(a.F)*(1-t)+Math.log(b.F)*t);}return tab[tab.length-1].F;};
for(const lg of [7.78,6,4,2]){
  const f=F.create({focus:10**lg},c,G),p=F.profile?null:null;
  const prof=require('../stasis-focus.js');
  // edge density (geometric units c²/(G R²)) from the solved profile
  const sol=(()=>{let lo=-4,hi=lg+1;for(let i=0;i<48;i++){const mid=(lo+hi)/2,q=prof.profile(10**mid,4e-3);if(q.rc/q.edge<10**lg)lo=mid;else hi=mid;}return prof.profile(10**((lo+hi)/2));})();
  const R=f.radius,uE=sol.edge*c**4/(G*R*R),core=f.mean,fInf=f.carrier*core,fE=fInf/f.edgeRate,wE=2*Math.PI*fE,kE=wE/c;
  const psiE=Math.sqrt(32*Math.PI*G*uE)/(c*wE),psiI=psiE/Math.SQRT2;
  console.log(`\nfocus 10^${lg}: being ${core.toPrecision(4)} s/s, ball radius ${(R/1e3).toFixed(2)} km, wave energy ${(f.mass/SUN).toFixed(2)} Suns, compactness ${f.compactness.toFixed(3)}`);
  console.log(`  at the lattice: energy density ${uE.toExponential(2)} J/m³ (core is ${10**lg|0}×), local frequency ${(fE/1e6).toFixed(1)} MHz (λ ${(c/fE).toFixed(2)} m; ${(f.carrier/1e9).toFixed(1)} GHz at the being), swing ψ ${psiE.toExponential(2)}`);
  let best=null;
  for(const kd of [1,1.5,2,2.5,Math.PI]){const d=kd/kE,kL=.45*kd,Fv=Fof(kL),bR=Fv/kE; // b²Rmin
    const Q=2*kE*psiI*d*d/(sig*Math.sqrt(bR/ (Fv/kE) ))/1; // placeholder, replaced below
    const fz=kE*psiI*d*d/(2*Math.PI),b=tab.find(r=>r.kL>=kL)||tab[tab.length-1];
    // m = 2G(4πf/σ)²/(b² Rmin c²) = 2G(4πf/σ)²·k/(F c²)
    const m=2*G*(4*Math.PI*fz/sig)**2*kE/(Fv*c*c),perArea=m/(d*d),N=4*Math.PI*R*R/(d*d),Mw=perArea*4*Math.PI*R*R;
    const row={kd,d,m,perArea,N,Mw};if(!best||Mw<best.Mw)best=row;
    console.log(`  spacing ${d.toFixed(2)} m (kd ${kd.toFixed(2)}): ${N.toExponential(2)} chambers, ${(m/EARTH).toExponential(2)} Earths each, wall ${(Mw/EARTH).toExponential(2)} Earths = ${(Mw/SUN).toExponential(2)} Suns`);}
  // Relativity's own floor for any wall: it holds pressure u/3 over radius R, so its tension pR/2 per length needs
  // at least that much energy per area (dominant energy condition): mass ≥ 4πR²·pR/(2c²).
  const Mdec=4*Math.PI*R*R*(uE/3)*R/(2*c*c);
  // Storage: each round trip (2R/c) a wave meets the wall once; a loss η per reflection drains the ball at rate η·c/(2R).
  const E=f.mass*c*c;
  console.log(`  best: ${(best.Mw/SUN).toExponential(2)} Suns of chambers (${(best.Mw/f.mass*100).toExponential(2)}% of the wave energy); relativity's floor for any wall: ${(Mdec/SUN).toExponential(2)} Suns`);
  console.log(`  weight of the wall at the being: U = ${(G*best.Mw/(c*c*R)).toExponential(2)}; steering time R/c = ${(R/c*1e6).toFixed(0)} µs`);
  for(const eta of [2.7e-2,1e-4,1e-7])console.log(`  loss per reflection ${eta.toExponential(1)} → storage ${(2*R/(c*eta)).toExponential(2)} s, power ${(E*eta*c/(2*R)).toExponential(2)} W`);
}

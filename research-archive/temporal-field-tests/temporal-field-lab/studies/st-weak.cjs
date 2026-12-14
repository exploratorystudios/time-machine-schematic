// Last scalar route: β just above the neutron-star threshold (−4.35), where pulsars and GW170817 allow a massless-like scalar
// (a range far beyond the chamber keeps the room's φ uniform, like gravity's shell theorem; a range below the Hubble length
// keeps cosmology stable). Does Option A's own structure scalarize there, and what does it give?
const {model,L,SUN,EARTH,edgeQm}=require('./st-chamber.cjs');globalThis.ND=1500;globalThis.NX=1600;const {roots}=require('./st-stable.cjs');
for(const b of [-1,-2,-3,-4,-4.3]){const M=model(b,-0.9,0.9,0.088),gr=M.integrate(0,1042.58/L,.0086);
  const rs=roots(M,1042.58/L).filter(q=>q.nodes===0);
  console.log(`β ${b}: Option A unscalarized has ${gr.nodes} unstable mode(s)`+(rs.length?' → scalarized: '+rs.map(q=>`φ_R ${q.phiR.toFixed(3)}, clock ${q.clock.toFixed(4)} (A ${Math.exp(b*q.phiR**2/2).toFixed(3)}), room-wall Q/m ${(Math.abs(b*q.phiR)/2).toFixed(2)} (need 32), outer-wall Q/m ${(Math.abs(b*q.phiOuter)/2).toFixed(2)} (need 133)`).join(' | '):' → no stable scalarized state'));}

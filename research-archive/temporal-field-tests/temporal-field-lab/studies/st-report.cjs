// Side-by-side bill for each design: outside (ADM) mass, AND the material you must actually build.
// Matter deep in the scalar well gravitates with A(φ) × its rest mass, so the rest mass is ∫ E/A(φ) dV (proper volume).
// Waves are injected from outside and are counted at their delivered (outside) energy.
const {model,L,SUN,EARTH,edgeQm}=require('./st-chamber.cjs');globalThis.ND=1500;globalThis.NX=1600;
const {sizeFor}=require('./st-scan.cjs');const T=0.0086,fL=3279669476.77,f=0.8;
const designs=[['Option A (plain GR)',0,-0.9,0.9,0.088,3],['Option A stresses, β=−20, wide',-20,-0.9,0.9,0.088,3],['Hoop 0.6, β=−10, wide',-10,-0.9,0.6,0.088,3],
  ['Option A stresses, β=−10, wide',-10,-0.9,0.9,0.088,3],['Option A stresses, β=−40, compact',-40,-0.9,0.9,0.088,1.1]];
console.log('design                              | radius   | outside mass | material to build | room clock = A(φ_R) × lapse | wall Q/m need → supplied (room; outer)');
for(const [name,b,k,l,s,start] of designs){const M=model(b,k,l,s);const z=sizeFor(M,b?'st':'gr',start);if(!z){console.log(name,': none');continue;}
  const r=M.integrate(z.phiR||0,z.Ro,T,true),P=r.prof,A=p=>Math.exp(b*p*p/2);
  let mat=r.mw/A(z.phiR||0)+r.Mouter/A(P.at(-1)[4]), prev=[1,r.mw,s];
  for(const q of P){const [rr,m,E,nu,phi]=q,dr=rr-prev[0];mat+=4*Math.PI*rr*rr*(1-f)*E/A(phi)/Math.sqrt(1-2*m/rr)*dr+4*Math.PI*rr*rr*f*E/Math.sqrt(1-2*m/rr)*dr*0;prev=q;}
  // waves: delivered energy = outside mass − (matter at its outside value); approximate by the ADM share f of the envelope
  const waves=f*(P.at(-1)[1]-r.mw); mat+=waves;
  const last=P.at(-1),aOut=Math.abs(b*last[4]),aRm=Math.abs(b*(z.phiR||0)),clkO=A(last[4])*Math.sqrt(1-2*(last[1]+r.Mouter)/last[0]),fo=fL*T/clkO;
  const MSWo=1727*last[2]*last[0]**2*(50e6/fo)/L;
  console.log(`${name.padEnd(36)}| ${(z.Ro*L).toFixed(0).padStart(5)} m  | ${(z.M/SUN).toFixed(4)} Suns  | ${(mat/SUN).toExponential(2)} Suns     | ${r.clock.toFixed(4)} = ${A(z.phiR||0).toFixed(3)} × ${(r.clock/A(z.phiR||0)).toFixed(4)}      | ${M.qmRoom.toFixed(0)} → ${(aRm/2).toFixed(2)}; ${edgeQm(MSWo,last[0],fo).toFixed(0)} → ${(aOut/2).toFixed(2)}`);}

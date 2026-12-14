// Verify a scalarized capped design: root quality, resolution, profile, energy conditions.
const {model,L,SUN,EARTH,KG}=require('./st-chamber.cjs');
const [b,k,l,s]=(process.argv[2]||'-20,-0.9,0.6,0.0002').split(',').map(Number);
const T=0.0086;
for(const [nd,nx] of [[400,500],[1500,1600],[4000,4000]]){globalThis.ND=nd;globalThis.NX=nx;
  const {scalarRoot,sizeFor}=require('./st-scan.cjs');const M=model(b,k,l,s,0.8,true);
  const z=sizeFor(M,'st');if(!z){console.log(`ND ${nd}: no design`);continue;}
  const r=M.integrate(z.phiR,z.Ro,T,true);
  console.log(`ND ${nd}/${nx}: Ro ${(z.Ro*L).toFixed(2)} m, mass ${(z.M/SUN).toFixed(5)} Suns, φ_R ${z.phiR.toFixed(5)}, φ∞ at root ${r.phiInf.toExponential(2)}, clock ${r.clock.toFixed(5)} = A ${Math.exp(b*z.phiR**2/2).toFixed(4)} × Einstein lapse ${(r.clock/Math.exp(b*z.phiR**2/2)).toFixed(4)}`);
  if(nd===1500){
    // φ∞ around the root: is it a clean crossing?
    const xs=[0.9,0.97,0.99,1,1.01,1.03,1.1].map(f=>f*z.phiR);
    console.log('   φ∞ near the root:',xs.map(x=>{const q=M.integrate(x,z.Ro,T);return q?q.phiInf.toExponential(1):'×';}).join('  '));
    console.log(`   room wall ${(r.mw/EARTH).toExponential(3)} Earths (compactness ${(2*r.mw).toFixed(3)}), outer wall ${(r.Mouter/EARTH).toExponential(3)} Earths, max 2m/r ${r.cmax.toFixed(3)}`);
    const P=r.prof, pick=[0,Math.floor(P.length*0.25),Math.floor(P.length*0.5),Math.floor(P.length*0.75),P.length-1];
    console.log('   r (m)    2m/r     E (geom/L²)   φ       α=βφ     A(φ)     Jordan density / Einstein (1/A⁴)');
    for(const i of pick){const [r_,m,E,nu,phi]=P[i];console.log(`   ${(r_*L).toFixed(2).padStart(7)}  ${(2*m/r_).toFixed(3)}   ${E.toExponential(2)}    ${phi.toFixed(3)}   ${(b*phi).toFixed(2).padStart(6)}   ${Math.exp(b*phi*phi/2).toExponential(2)}   ${Math.exp(-2*b*phi*phi).toExponential(2)}`);}
  }
  delete require.cache[require.resolve('./st-scan.cjs')];
}

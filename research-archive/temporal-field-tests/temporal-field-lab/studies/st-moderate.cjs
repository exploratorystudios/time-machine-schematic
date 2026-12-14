const {model,L,SUN}=require('./st-chamber.cjs');globalThis.ND=1500;globalThis.NX=1600;const {scalarRoot}=require('./st-scan.cjs');
for(const [b,k,l] of [[-20,-0.9,0.9],[-10,-0.9,0.9],[-10,-0.9,0.6]]){const M=model(b,k,l,0.088);const row=[];
  for(const Rom of [100,300,600,900,1200]){const z=scalarRoot(M,Rom/L);row.push(`${Rom} m: ${z?`φ_R ${z.phiR.toFixed(3)} clock ${z.clock.toExponential(2)}`:'—'}`);}
  console.log(`β ${b} λ ${l}:  `+row.join(' | '));}

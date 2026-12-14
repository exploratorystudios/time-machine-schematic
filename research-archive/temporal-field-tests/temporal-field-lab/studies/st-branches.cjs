// Branch choice. Several stable solutions share the same design numbers (β, stresses, s, size), but a built chamber
// conserves its MATERIAL (rest mass ∫E/A(φ) dV of crystal and walls), so it can only sit on solutions with the material it has.
// For every stable solution at the final design: its material, and its clock. ND 1500 and 5000 to check the deep branches converge.
const {model,L,SUN}=require('./st-chamber.cjs');const {roots}=require('./st-stable.cjs');
const C={c1:[-40,-0.9,0.9,0.088,0,21.83],c2:[-10,-0.9,0.6,0.088,0,25.26],c3:[-40,-0.9,0.6,0.003,1,43.32]};
function mat(b,r,phiR){const P=r.prof,A=p=>Math.exp(b*p*p/2);let m=r.mw/A(phiR)+r.Mouter/A(P.at(-1)[4]),pr=1;
  for(const q of P){const [rr,mm,E,nu,phi]=q;m+=4*Math.PI*rr*rr*.2*E/A(phi)/Math.sqrt(1-2*mm/rr)*(rr-pr);pr=rr;}return m;}
for(const [k,[b,ka,l,s,cap,R]] of Object.entries(C)){console.log(`\n${k}  (radius ${R} m)`);
  for(const nd of [1500,5000]){globalThis.ND=nd;globalThis.NX=nd;const M=model(b,ka,l,s,.8,!!cap);
    const rs=roots(M,R/L).filter(q=>q.nodes===0);
    console.log(`  ND ${nd}: `+rs.map(q=>{const r=M.integrate(q.phiR,R/L,.0086,true);return `φ_R ${q.phiR.toFixed(3)}: clock ${q.clock.toExponential(2)}, crystal+walls material ${(mat(b,r,q.phiR)/SUN).toExponential(2)} Suns`;}).join('  |  '));}}

// Inside the crystal: how much of it carries the Q/m ≈ 3 the inner scatterers need (paper §6), and where the material goes.
const {model,L,SUN,EARTH}=require('./st-chamber.cjs');globalThis.ND=1500;globalThis.NX=1600;
const C={c1:[-40,-0.9,0.9,0.088,0,21.83,0.4037],c2:[-10,-0.9,0.6,0.088,0,25.26,0.8453],c3:[-40,-0.9,0.6,0.003,1,43.32,0.3350]};
for(const [k,[b,ka,l,s,cap,R,ph]] of Object.entries(C)){const M=model(b,ka,l,s,.8,!!cap),r=M.integrate(ph,R/L,.0086,true),P=r.prof,A=p=>Math.exp(b*p*p/2);
  let V=0,Vok=0,crys=0,prev=1;for(const q of P){const [rr,m,E,nu,phi]=q,dV=4*Math.PI*rr*rr*(rr-prev)/Math.sqrt(1-2*m/rr);V+=dV;if(Math.abs(b*phi)/2>=3)Vok+=dV;crys+=dV*.2*E/A(phi);prev=rr;}
  const zero=P.find((q,i)=>i&&Math.sign(q[4])!==Math.sign(P[i-1][4]));
  console.log(`${k}: crystal volume with Q/m ≥ 3: ${(100*Vok/V).toFixed(0)}% | φ crosses zero at ${zero?(zero[0]*L).toFixed(1)+' m':'nowhere'} | material: room wall ${(r.mw/A(ph)/SUN).toFixed(4)}, crystal ${(crys/SUN).toFixed(4)}, outer wall ${(r.Mouter/A(P.at(-1)[4])/SUN).toFixed(4)} Suns (A there ${A(P.at(-1)[4]).toExponential(1)})`);}

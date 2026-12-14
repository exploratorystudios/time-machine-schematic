// Final verification of the two candidates: three resolutions + material bill + wall charge + Rule 4 swing.
const {model,L,SUN,EARTH,edgeQm}=require('./st-chamber.cjs');const T=0.0086,fL=3279669476.77,f=0.8,G=6.6743e-11,c=299792458;
const cands=[['compact, Option A stresses, β=−40',-40,-0.9,0.9,0.088,1.1],['hoop stress 0.6, β=−10',-10,-0.9,0.6,0.088,250/7.279632]];
for(const [name,b,k,l,s,start] of cands){console.log(`\n${name}`);let keep=null;
  for(const [nd,nx] of [[400,500],[1500,1600],[5000,5000]]){globalThis.ND=nd;globalThis.NX=nx;delete require.cache[require.resolve('./st-scan.cjs')];
    const {sizeFor}=require('./st-scan.cjs');const M=model(b,k,l,s),z=sizeFor(M,'st',start);
    if(!z){console.log(`  ND ${nd}: none`);continue;}const A=p=>Math.exp(b*p*p/2),r=M.integrate(z.phiR,z.Ro,T,true),P=r.prof;
    let mat=r.mw/A(z.phiR)+r.Mouter/A(P.at(-1)[4])+f*(P.at(-1)[1]-r.mw),prev=[1,r.mw,s];
    for(const q of P){const [rr,m,E,nu,phi]=q;mat+=4*Math.PI*rr*rr*(1-f)*E/A(phi)/Math.sqrt(1-2*m/rr)*(rr-prev[0]);prev=q;}
    console.log(`  ND ${String(nd).padStart(4)}: radius ${(z.Ro*L).toFixed(2)} m, outside ${(z.M/SUN).toFixed(5)} Suns, material ${(mat/SUN).toFixed(4)} Suns, φ_R ${z.phiR.toFixed(4)}, clock ${r.clock.toFixed(5)} = A ${A(z.phiR).toFixed(4)} × lapse ${(r.clock/A(z.phiR)).toFixed(4)}, max 2m/r ${Math.max(...P.map(q=>2*q[1]/q[0])).toFixed(3)}`);
    keep={M,z,r,P,A,mat};}
  if(!keep)continue;const {M,z,r,P,A}=keep,last=P.at(-1),aOut=Math.abs(b*last[4]),aRm=Math.abs(b*z.phiR);
  const clkO=A(last[4])*Math.sqrt(1-2*(last[1]+r.Mouter)/last[0]),fo=fL*T/clkO,MSWo=1727*last[2]*last[0]**2*(50e6/fo)/L;
  console.log(`  walls: room ${(r.mw/EARTH).toFixed(0)} Earths needs Q/m ${M.qmRoom.toFixed(0)}, scalarization supplies ${(aRm/2).toFixed(2)}; outer ${(r.Mouter/EARTH).toFixed(0)} Earths needs ${edgeQm(MSWo,last[0],fo).toFixed(0)}, supplies ${(aOut/2).toFixed(2)}`);
  const Qneed=7.14e16*Math.sqrt(4e45/3.16e30);console.log(`  lasers (4e45 W): ≥ ${(Qneed/(aOut/2)/5.97e24).toFixed(2)} Earths of chambers`);
  const eps=s*c**4/(G*L*L),w=2*Math.PI*fL,Phi=Math.sqrt(8*Math.PI*G*0.8*eps/(c*c*w*w)),sw=aRm*Phi;
  console.log(`  Rule 4: wave swing at the room wall ±${sw.toExponential(2)} (Cassini-stiff design: ±${(Phi/Math.sqrt(80003)).toExponential(2)}); blocking to 1e-16 takes ${Math.log(sw/1e-16).toFixed(1)} e-folds instead of 25.3 → room wall ${((Math.log(sw/1e-16)-25.3)/12.53).toFixed(2)} m thicker`);
  console.log(`  range of φ inside: ${Math.min(...P.map(q=>q[4])).toFixed(3)} … ${Math.max(...P.map(q=>q[4])).toFixed(3)}  (A from ${Math.exp(b*Math.max(...P.map(q=>q[4]))**2/2).toExponential(1)} to ${Math.exp(b*Math.min(...P.map(q=>q[4]))**2/2).toFixed(3)})`);
  console.log(`  adaptive-integrator check at this radius:`);require('child_process').execSync(`node st-adaptive.cjs ${b},${k},${l},${s},${z.Ro} | grep -B1 -A1 "sign change" | head -6`,{stdio:'inherit'});}

// Finalize scalar–tensor designs: follow ONE stable branch (0 unstable scalar modes) in size until the room clock is 0.0086,
globalThis.UNIT=+(process.env.UNIT||1);
// then verify at three resolutions and with the independent adaptive integrator, and print the full bill.
const {model,L,SUN,EARTH,edgeQm}=require('./st-chamber.cjs');const {roots}=require('./st-stable.cjs');
const T=0.0086,fL=3279669476.77,f=0.8,G=6.6743e-11,c=299792458,K=1727;
const fams={
  c1:['Candidate 1: compact, Option A crystal stresses',-40,-0.9,0.9,0.088,0],
  c2:['Candidate 2: hoop stress 0.6',-10,-0.9,0.6,0.088,0],
  c3:['Candidate 3: fully self-charged walls, β −40',-40,-0.9,0.6,0.003,1],
  c4:['Candidate 4: fully self-charged walls, β −20',-20,-0.9,0.6,0.003,1]};
const pick=(rs,phi)=>rs.filter(q=>q.nodes===0).reduce((a,q)=>!a||Math.abs(q.phiR-phi)<Math.abs(a.phiR-phi)?q:a,null);
function design(M){globalThis.ND=400;globalThis.NX=500;let prev=null;
  // every stable root at each size; a design is the first place where one stable branch (continuous in φ_R) crosses 0.0086
  for(let i=0;i<46;i++){const Ro=1.1*1.12**i,st=roots(M,Ro).filter(q=>q.nodes===0);
    if(prev)for(const p of prev.st)for(const q of st)if(Math.abs(q.phiR-p.phiR)<0.08&&(p.clock-T)*(q.clock-T)<=0){
      let a={Ro:prev.Ro,q:p},b={Ro,q};
      for(let j=0;j<22;j++){const mid=(a.Ro+b.Ro)/2,qm=pick(roots(M,mid),(a.q.phiR+b.q.phiR)/2);if(!qm||Math.abs(qm.phiR-a.q.phiR)>0.08)break;if((a.q.clock-T)*(qm.clock-T)<=0)b={Ro:mid,q:qm};else a={Ro:mid,q:qm};}
      b.lowAbove=a.q.clock>T;return b;}
    prev={Ro,st};}
  return null;}
for(const key of (process.argv[2]||'c1,c2,c3').split(',')){const [name,b,k,l,s,cap]=fams[key]||['Search: '+key,...key.split(':').map(Number)];const M=model(b,k,l,s,f,!!cap);
  console.log(`\n${name}   (β ${b}, crystal stresses ${k}/${l}, s ${s}, wall charge ${cap?'raised until scalarization supplies all of it':'free'})`);
  const d=design(M);if(!d){console.log('  no stable design reaches 0.0086');continue;}
  let keep;
  for(const [nd,nx] of [[400,500],[1500,1600],[5000,5000]]){globalThis.ND=nd;globalThis.NX=nx;
    // re-solve the size at this resolution along the same branch
    let a=d.Ro*0.97,bb=d.Ro*1.03,best=null;
    for(let j=0;j<26;j++){const mid=(a+bb)/2,q=pick(roots(M,mid),d.q.phiR);if(!q){if(d.lowAbove)a=mid;else bb=mid;continue;}if((q.clock>T)===d.lowAbove)a=mid;else{bb=mid;best={Ro:mid,...q};}}
    if(!best){console.log(`  ND ${nd}: lost the branch`);continue;}
    const A=p=>Math.exp(b*p*p/2),r=M.integrate(best.phiR,best.Ro,T,true),P=r.prof;
    let mat=r.mw/A(best.phiR)+r.Mouter/A(P.at(-1)[4])+f*(P.at(-1)[1]-r.mw),pr=[1];
    for(const q of P){const [rr,m,E,nu,phi]=q;mat+=4*Math.PI*rr*rr*(1-f)*E/A(phi)/Math.sqrt(1-2*m/rr)*(rr-pr[0]);pr=q;}
    console.log(`  ND ${String(nd).padStart(4)}: radius ${(best.Ro*L).toFixed(2)} m | outside ${(best.M/SUN).toFixed(5)} Suns | material ${(mat/SUN).toFixed(5)} Suns | φ_R ${best.phiR.toFixed(4)} | clock ${r.clock.toFixed(5)} = A ${A(best.phiR).toFixed(4)} × lapse ${(r.clock/A(best.phiR)).toFixed(4)} | unstable modes ${r.nodes} | max 2m/r ${Math.max(...P.map(q=>2*q[1]/q[0])).toFixed(3)}`);
    keep={best,r,P,A,mat};}
  if(!keep)continue;const {best,r,P,A,mat}=keep,last=P.at(-1),aOut=Math.abs(b*last[4]),aRm=Math.abs(b*best.phiR);
  const MSWr=K*s*(50e6/fL)/L,clkO=A(last[4])*Math.sqrt(1-2*(last[1]+r.Mouter)/last[0]),fo=fL*T/clkO,MSWo=K*last[2]*last[0]**2*(50e6/fo)/L;
  const supR=(aRm/2)*r.mw/(MSWr*M.qmRoom),supO=(aOut/2)*r.Mouter/(MSWo*edgeQm(MSWo,last[0],fo));
  console.log(`  room wall ${(r.mw/EARTH).toFixed(0)} Earths: scalarization supplies ${(100*Math.min(supR,9.99)).toFixed(0)}% of the charge it needs (Q/m ${(aRm/2).toFixed(2)} per kg of wall; Strong-Wave edge ${M.qmRoom.toFixed(0)})`);
  console.log(`  outer wall ${(r.Mouter/EARTH).toFixed(0)} Earths at ${(fo/1e6).toFixed(1)} MHz: supplies ${(100*Math.min(supO,9.99)).toFixed(0)}% (Q/m ${(aOut/2).toFixed(2)}; edge ${edgeQm(MSWo,last[0],fo).toFixed(0)})`);
  const env=last[1]-r.mw,Ew=f*env*L*c*c/G*c*c;console.log(`  stored waves ${Ew.toExponential(2)} J; envelope ${(env/EARTH).toFixed(0)} Earths; walls ${((r.mw+r.Mouter)/EARTH).toFixed(0)} Earths`);
  const eps=s*c**4/(G*L*L),w=2*Math.PI*fL,Phi=Math.sqrt(8*Math.PI*G*0.8*eps/(c*c*w*w)),sw=aRm*Phi;
  console.log(`  Rule 4: wave swing at the room wall ±${sw.toExponential(2)} → ${Math.log(sw/1e-16).toFixed(1)} e-folds to reach 1e-16 (Option A 25.3) → room wall ${((Math.log(sw/1e-16)-25.3)/12.53).toFixed(2)} m thicker`);
  const Qneed=7.14e16*Math.sqrt(4e45/3.16e30);console.log(`  lasers at 4e45 W (charge Q/m ${(aOut/2).toFixed(2)} at the outer wall): ≥ ${(Qneed/(aOut/2)/5.97e24).toFixed(3)} Earths of chambers; fill time ${(Ew/4e45).toFixed(3)} s`);
  console.log(`  φ inside: ${Math.min(...P.map(q=>q[4])).toFixed(3)} … ${Math.max(...P.map(q=>q[4])).toFixed(3)};  adaptive integrator at this radius:`);
  require('child_process').execSync(`node st-adaptive.cjs ${b},${k},${l},${s},${best.Ro},${cap} | grep -B1 -A1 "sign change" | head -8`,{stdio:'inherit'});}

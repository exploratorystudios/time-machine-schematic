// Full read-out of a converged scalarized design: profile, wall charge needs vs what scalarization supplies,
// laser charge-mass for 4e45 W, and the trapped waves' clock swings with the local coupling (Rule 4).
const {model,L,SUN,EARTH,edgeQm,KG}=require('./st-chamber.cjs');globalThis.ND=1500;globalThis.NX=1600;
const {sizeFor}=require('./st-scan.cjs');
const [b,k,l,s]=(process.argv[2]||'-10,-0.9,0.6,0.088').split(',').map(Number);
const G=6.6743e-11,c=299792458,T=0.0086,fL=3279669476.77,alpha0=1/Math.sqrt(2*4e4+3);
const M=model(b,k,l,s), z=sizeFor(M,'st'), r=M.integrate(z.phiR,z.Ro,T,true), P=r.prof, A=p=>Math.exp(b*p*p/2);
const last=P.at(-1), finf=fL*T;
console.log(`Design β=${b}, crystal radial ${k}, hoop ${l}, s=${s}: outer radius ${(z.Ro*L).toFixed(1)} m, ${(z.M/SUN).toFixed(4)} Suns (${(z.M/EARTH).toFixed(0)} Earths)`);
console.log(`  room clock ${r.clock.toFixed(5)} s/s = scalar factor A(φ_R) ${A(z.phiR).toFixed(3)} × gravity lapse ${(r.clock/A(z.phiR)).toFixed(4)}; max 2m/r ${Math.max(...P.map(q=>2*q[1]/q[0])).toFixed(3)}`);
console.log(`  room wall ${(r.mw/EARTH).toFixed(0)} Earths, outer wall ${(r.Mouter/EARTH).toFixed(0)} Earths, crystal+waves ${((last[1]-r.mw)/EARTH).toFixed(0)} Earths`);
// charge needed vs supplied
const aRoom=Math.abs(b*z.phiR), aOut=Math.abs(b*last[4]);
const aOutClock=A(last[4])*Math.sqrt(1-2*(last[1]+r.Mouter)/last[0]), fo=finf/aOutClock;
const MSWo=1727*last[2]*last[0]**2*(50e6/fo)/L;
console.log(`  temporal charge: room wall needs Q/m ${M.qmRoom.toFixed(1)}, scalarization supplies ${(aRoom/2).toFixed(2)}; outer wall needs ${edgeQm(MSWo,last[0],fo).toFixed(1)}, supplies ${(aOut/2).toFixed(2)} (outer wall frequency ${(fo/1e6).toFixed(1)} MHz)`);
// lasers: 4e45 W from 50 MHz base-design chambers; P ∝ Q², one base chamber at Q = 7.14e16 kg-eq radiates 3.16e30 W
const Qneed=7.14e16*Math.sqrt(4e45/3.16e30);
console.log(`  lasers: 4e45 W needs ${Qneed.toExponential(2)} kg-eq of charge → ≥ ${(Qneed/(aOut/2)/5.97e24).toFixed(2)} Earths of chambers at the outer wall's Q/m ${(aOut/2).toFixed(2)}`);
// Rule 4: clock swing of the trapped waves = α·Φ, Φ from the wave energy (Einstein frame), vs the stiff Cassini value α0·Φ
console.log('  r (m)     2m/r    φ       α=βφ    A(φ)    Jordan/Einstein density   wave swing now (Cassini-stiff before)');
for(const i of [0,Math.floor(P.length*.1),Math.floor(P.length*.3),Math.floor(P.length*.6),P.length-1]){const [rr,m,E,nu,phi]=P[i];
  const eps=E*c**4/(G*L*L), aE=Math.exp(nu/2)*r.clock/A(z.phiR)/Math.exp(0), clk=A(phi)*Math.exp((nu)/2)*(r.clock/A(z.phiR));
  const flocal=finf/clk, w=2*Math.PI*flocal, Phi=Math.sqrt(8*Math.PI*G*0.8*eps/(c*c*w*w));
  console.log(`  ${(rr*L).toFixed(1).padStart(6)}   ${(2*m/rr).toFixed(3)}   ${phi.toFixed(3)}   ${(b*phi).toFixed(2).padStart(6)}   ${A(phi).toFixed(3)}   ${Math.exp(-2*b*phi*phi).toExponential(2).padStart(9)}                ±${(Math.abs(b*phi)*Phi).toExponential(2)} (±${(alpha0*Phi).toExponential(2)})`);}

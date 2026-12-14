// Owner's idea (2026-12-12): a gravitational crystal of "gravity chambers" (Gravitational Stabilization Couplings: a central
// mass, six masses breathing at 50 MHz) built AROUND the Temporal Crystal. Plain general relativity throughout; no temporal charge.
const {model,L}=require('./st-chamber.cjs');globalThis.ND=1500;globalThis.NX=1600;
const G=6.6743e-11,c=299792458,MSUN_M=1476.625,EARTH_M=4.435e-3,KG_M=G/c**2;
const M=model(0,-0.9,0.9,0.088),r0=M.integrate(0,1042.58/L,.0086,true),P=r0.prof;
const M1=(P.at(-1)[1]+r0.Mouter)*L, RA=P.at(-1)[0]*L, room=r0.clock;   // metres (geometric), Option A
console.log(`Option A: ${(M1/MSUN_M).toFixed(4)} Suns inside ${RA.toFixed(1)} m, room clock ${room.toFixed(5)} s/s\n`);

// 1) Its mass. A held shell of gravity chambers at radius Rs, heaviest allowed by relativity's stress limit (Israel thin shell,
//    surface stress S ≤ surface density σ). Inside a shell every clock slows by the same factor f_out/f_in, with no force (Birkhoff).
function shell(Rs,M2){const fi=Math.sqrt(1-2*M1/Rs),fo=Math.sqrt(1-2*M2/Rs),sg=(fi-fo)/(4*Math.PI*Rs),
  S=((M2/(Rs*Rs*fo)-M1/(Rs*Rs*fi))+(fo-fi)/Rs)/(8*Math.PI);return {sg,S,fi,fo};}
console.log('1) THE CRYSTAL\'S WEIGHT (held shell, heaviest relativity allows):');
for(const Rs of [1100,1300,1600,2000,3000]){let a=M1,b=Rs/2*(1-1e-12);
  for(let i=0;i<200;i++){const m=(a+b)/2,{sg,S}=shell(Rs,m);if(S<=(+process.env.STRESS||1)*sg)a=m;else b=m;}
  const {fi,fo}=shell(Rs,a),added=a-M1;
  console.log(`  shell at ${Rs} m: adds ${(added/MSUN_M).toFixed(3)} Suns (${(added/EARTH_M).toExponential(2)} Earths), 2M/R = ${(2*a/Rs).toFixed(3)}; room clock ${room.toFixed(5)} → ${(room*fo/fi).toFixed(5)} s/s (×${(fo/fi).toFixed(3)}); 1 h outside = ${(3600*room*fo/fi).toFixed(1)} s inside`);}

// 2) Breathing. All six breathe together → the whole crystal breathes spherically: by Birkhoff nothing changes inside or outside
//    (its energy just swaps between motion and springs). Out of step (quadrupole) it emits real gravitational waves:
const f=50e6,w=2*Math.PI*f,d0=1.75,A=0.25;
const Ppair=m=>G/(5*c**5)*(2*m*A*2*d0*w**3)**2;
console.log(`\n2) BREATHING: in sync → no effect anywhere (Birkhoff). Out of step, one pair of 833 t spheres radiates ${Ppair(833e3).toExponential(2)} W of gravitational waves.`);
const mL=Math.sqrt(4e45/Ppair(1));
console.log(`   To match the Temporal Lasers' 4e45 W with real gravitational waves: one pair of ${mL.toExponential(2)} kg spheres (${(mL*KG_M/EARTH_M).toFixed(3)} Earths each), still 1.75 m apart (2GM/rc² = ${(2*mL*KG_M/1.75).toExponential(1)})`);

// 3) Could it TRAP gravitational waves (the squeeze-kind temporal waves relativity already has) instead of temporal waves?
//    Stored gravitational waves dig the well exactly like the temporal waves (radiation-like stress, ε+Σp = 2ε), so Option A's
//    structure would carry over. A mirror sheet of resonant pairs at λ/2 spacing must re-radiate the incident strain h:
//    sheet amplitude 2πn·a/k = h with a = 8G m d0 A ω²/c⁴ per pair  →  m = h λ c⁴ /(32 G d0 A ω²) per pair.
//    Strain of the stored waves from their energy density: ε = c²ω²h²/(32πG).
const dens=i=>{const [r1,m1]=P[i-1],[r2,m2]=P[i];return (m2-m1)/(r2-r1)/(4*Math.PI*((r1+r2)/2)**2)*c**4/(G*L*L);};
let iw=1;while(P[iw][0]<1.02)iw++;const io=P.length-3;
console.log(`\n3) A MIRROR FOR REAL GRAVITATIONAL WAVES (no temporal charge), at Option A's wave intensities:`);
let total=0;
for(const [name,i,fl,R,mA] of [['room wall',iw,3.28e9,7.28,522],['outer wall',io,50e6,1042.6,9500]]){
  const eps=0.8*dens(i), wl=2*Math.PI*fl, lam=c/fl, s=0.651*50e6/fl, h=Math.sqrt(32*Math.PI*G*eps/(c*c*wl*wl));
  const m=h*lam*c**4/(32*G*(d0*s)*(A*s)*wl*wl), n=4*Math.PI*R*R/(lam/2)**2, Mw=m*n;total+=Mw;
  console.log(`  ${name}: stored-wave strain h = ${h.toExponential(2)} at ${(fl/1e6).toFixed(0)} MHz; each pair ${(m*KG_M/EARTH_M).toExponential(2)} Earths × ${n.toExponential(2)} pairs = ${(Mw*KG_M/EARTH_M).toExponential(2)} Earths (Option A's temporal-charge wall: ${mA} Earths, ×${(Mw*KG_M/EARTH_M/mA).toExponential(1)})`);}
console.log(`  the two walls alone: ${(total*KG_M/MSUN_M).toExponential(2)} Suns inside 1.04 km → 2M/R = ${(2*total*KG_M/1042.6).toExponential(2)} (a horizon forms at 1)`);

// "Time Hole": what does TIME collapse into? Time collapsing = the clock rate N → 0.
// Static GR: ∇²N = 4πN(ε + Σp) (G = c = 1). N = 0 on a regular surface is a Killing horizon with surface gravity κ = |∇N|.
//  • Schwarzschild (mass collapse): N = √(1−2M/r); hovering acceleration a = M/(r²N) → ∞ at the horizon; κ = 1/4M.
//  • Extremal Reissner–Nordström (Q = M): N = 1 − M/r; a = M/r² → 1/M, finite; κ = 0; throat infinitely deep.
// Quasi-black hole: a thin shell of extremally charged dust (charge/mass = √(4πε0 G)). Israel junction, inside flat:
//   σ = M/(4πR²), hoop stress S = (1/8π)[M/R² + (1−M/R)/R − 1/R] = 0 → static with NO stress, any radius R > M.
//   Room clock N = 1 − M/R exactly → as close to 0 as you like (a neutral thin shell under the DEC stops at N = 0.2).
const G=6.6743e-11,c=299792458,eps0=8.8541878128e-12,hbar=1.054571817e-34,e=1.602176634e-19,me=9.1093837015e-31,SUN=1.98847e30,EARTH=5.9722e24;
const qm=Math.sqrt(4*Math.PI*eps0*G), Ec=me*me*c**3/(e*hbar);
// Schwinger pair production (leading term), rate per volume; integrate over r > R of the 1/r² field; each pair removes e.
const rate=E=>(e*E)**2/(4*Math.PI**3*hbar*hbar*c)*Math.exp(-Math.PI*Ec/E);
function shell(R,N){const Mgeo=(1-N)*R, M=Mgeo*c*c/G, Q=M*qm, E=Q/(4*Math.PI*eps0*R*R);
  let pairs=0;for(let i=0;i<4000;i++){const r=R*Math.exp(i*0.002),dr=r*0.002;pairs+=rate(E*(R/r)**2)*4*Math.PI*r*r*dr;}
  return {R,N,Msun:M/SUN,Mearth:M/EARTH,Q,E,EoverEc:E/Ec,dischargeYears:Q/(e*pairs)/3.156e7};}
const show=s=>console.log(`R ${s.R.toExponential(3)} m  clock ${s.N.toExponential(2)} s/s (1 h in = ${(1/s.N).toExponential(3)} h out)  mass ${s.Msun.toExponential(3)} Suns (${s.Mearth.toExponential(3)} Earths)  charge ${s.Q.toExponential(2)} C  field ${s.EoverEc.toExponential(2)}×Schwinger  discharge ${s.dischargeYears>1e300?'never':s.dischargeYears.toExponential(2)+' yr'}`);
console.log(`extremal charge/mass ${qm.toExponential(3)} C/kg = 1 excess proton per ${(e/1.67262192e-27/qm).toExponential(2)} hydrogen atoms; Schwinger field ${Ec.toExponential(3)} V/m\n`);
console.log('Option A room size (wall at 7.28 m):');for(const N of [0.0086,1e-3,1e-6])show(shell(7.28,N));
// smallest shell whose charge survives 13.8 Gyr of vacuum sparking, at Option A's clock and deeper
console.log('\nSmallest shell that holds its charge for the age of the universe:');
for(const N of [0.0086,1e-3,1e-6,1e-12]){let lo=1,hi=1e14;for(let i=0;i<200;i++){const m=Math.sqrt(lo*hi);if(shell(m,N).dischargeYears>1.38e10)hi=m;else lo=m;}show(shell(hi,N));}
// the throat: proper radial distance from 2R down to the shell, extremal RN outside: ∫ dr/(1−M/r)
console.log('\nThroat depth outside the shell (proper distance from 2R down to R), in units of R:');
// analytic: ∫_R^{2R} dr/(1 − M/r) = R + M ln((2R − M)/(R − M)), with M = (1 − N)R
for(const N of [0.1,0.0086,1e-6,1e-12]){const M=1-N;console.log(`clock ${N.toExponential(1)}: ${(1+M*Math.log((2-M)/(1-M))).toFixed(2)} R (flat space: 1 R)`);}
// hovering where the clock reads N: Schwarzschild r = 2M/(1−N²), a = M/(r²N); extremal r = M/(1−N), a = M/r²  (units 1/M)
for(const N of [0.1,0.01,1e-6]){const rs=2/(1-N*N),re=1/(1-N);console.log(`hover where clock = ${N}: black hole needs ${(1/(rs*rs*N)).toExponential(2)}/M, Time Hole ${(1/(re*re)).toFixed(3)}/M`);}

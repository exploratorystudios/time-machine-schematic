// Spin a shell around the whole Time Stasis Chamber (Option A). Does anything loop in time?
// Slow rotation (Hartle 1967), exact in the chamber's strong gravity, first order in the spin. Frame-dragging rate ω(r):
//   (r⁴ j ω̄')' = 16π r⁴ j e^λ (ε + p_t) ω̄,   j = e^{−(ν+λ)/2},   ω̄ = Ω_matter − ω.
// Option A's own matter does not rotate (ω̄ = −ω). Thin shells: Δ(r⁴ j ω̄') = −4R³ ω̄ Δj (σ+S)/σ (Israel σ, hoop stress S).
// Vacuum: ω = A + B/r³; outside everything ω = 2J/r³. Regular room: ω = const (a flat, uniformly rotating frame).
// A closed time loop around the axis needs g_φφ < 0; the slow-rotation metric keeps g_φφ = r² sin²θ e^{…} > 0 at this order.
const {model,L,SUN}=require('./st-chamber.cjs');
const M0=model(0,-0.9,0.9,0.088),Ro=1042.58/L;let clock=0.0086,r;
for(let i=0;i<4;i++){r=M0.integrate(0,Ro,clock,true);clock=r.clock;}
const {cr,ct}=M0, prof=r.prof, M=r.M, mw=r.mw, Rroom=5/L;
// Israel static shell: interior mass mi with radial pressure pi on its inner face, exterior mo with po
function shellSS(R,mi,pi,mo,po){const fi=Math.sqrt(1-2*mi/R),fo=Math.sqrt(1-2*mo/R);
  return {sig:(fi-fo)/(4*Math.PI*R),S:((mo+4*Math.PI*R**3*po)/(R*R*fo)+fo/R-(mi+4*Math.PI*R**3*pi)/(R*R*fi)-fi/R)/(8*Math.PI),fi,fo};}
// lapse normalised to infinity: room = clock; crystal: clock·e^{ν/2} (ν = 0 at the room wall)
const N=(nu)=>clock*Math.exp(nu/2);
// march ω (with ω_room = 1) outward; returns ω and P = r⁴ j ω' just inside the outer wall, plus j there
function inner(spinOuter){
  // room wall at r = 1: inside j = 1/N_room (flat, λ = 0); outside j = 1/(N·√(1/(1−2mw)))
  const N0=clock, w1=shellSS(1,0,0,mw,cr*prof[0][2]);
  let om=1, jin=1/N0, jout=Math.sqrt(1-2*mw)/N0, P=-4*1*om*(jout-jin)*(w1.sig+w1.S)/w1.sig;   // P = r⁴jω' just outside
  let rp=1;
  for(const [rr,m,E,nu] of prof){const dr=rr-rp, j=Math.sqrt(1-2*m/rr)/N(nu), el=1/(1-2*m/rr);
    om+=P/(rr**4*j)*dr; P+=16*Math.PI*rr**4*j*el*E*(1+ct)*om*dr; rp=rr;}
  const last=prof[prof.length-1],[rr,m,E,nu]=last, jI=Math.sqrt(1-2*m/rr)/N(nu), jO=Math.sqrt(1-2*M/rr)/N(nu);
  const ow=shellSS(rr,m,cr*E,M,0);
  return {om,P,R:rr,jI,jO,ow,nuO:nu};}
// Case A: a separate shell of mass ms at radius Rs (≥ outer wall) spins at Ω. Case B: the outer wall itself spins.
function solve(caseB,ms,Rs){
  const I=inner();let om=I.om,P=I.P,R=I.R;
  if(caseB){ // outer wall spinning: Δ(r⁴jω') = 4R³(Ω−ω)Δj k; outside ω = 2J/r³ → r⁴jω' = −6J j∞ (j∞ = jO·N there… use j just outside)
    const k=(I.ow.sig+I.ow.S)/I.ow.sig, dj=I.jO-I.jI, jout=I.jO;
    // unknowns c (= ω_room/Ω) and J/Ω:  c·om = 2J/R³ ;  −6J jout − c·P = 4R³(1 − c·om)·dj·k
    const c=4*R**3*dj*k/(-3*R**3*om*jout-P+4*R**3*om*dj*k);
    return {c,R,Nshell:Math.sqrt(1-2*M/R),k,S:I.ow.S,sig:I.ow.sig,Mtot:M};}
  // non-rotating outer wall jump
  {const k=(I.ow.sig+I.ow.S)/I.ow.sig, dj=I.jO-I.jI;P=P-4*R**3*om*dj*k;}
  // vacuum to Rs: j constant = jO; ω = A + B/r³ with r⁴ j ω' = −3B j → B = −P/(3 jO), A = om − B/R³
  const B=-P/(3*I.jO),A=om-B/R**3, omS=A+B/Rs**3, PS=P;
  const sh=shellSS(Rs,M,0,M+ms,0), Nfac=1/I.jO*Math.sqrt(1-2*M/Rs);       // j ∝ √(1−2m/r)/N_∞; keep the same scale
  const jin=I.jO, jout=jin*Math.sqrt(1-2*(M+ms)/Rs)/Math.sqrt(1-2*M/Rs), k=(sh.sig+sh.S)/sh.sig, dj=jout-jin;
  const c=4*Rs**3*dj*k/(-3*Rs**3*omS*jout-PS+4*Rs**3*omS*dj*k);
  return {c,R:Rs,Nshell:Math.sqrt(1-2*(M+ms)/Rs),k,S:sh.S,sig:sh.sig,Mtot:M+ms};}
const report=(name,o)=>{
  // fastest allowed spin: shell matter at most at light speed relative to the local frame, v = (Ω − ω_shell)R/N; take v = c as the cap
  // (first-order estimate). Room edge speed of a star-fixed observer: ω_room·r_room/N_room.
  const omShellFrac=null;
  const Omax=o.Nshell/o.R;            // Ω·R/N ≤ 1 (ignoring the shell's own dragging: an upper bound on Ω to this order)
  const wroom=o.c*Omax, edge=wroom*Rroom/clock;
  console.log(`${name}: shell ${(o.R*L/1e3).toFixed(3)} km, total ${(o.Mtot/SUN).toFixed(3)} Suns, 2M/R ${(2*o.Mtot/o.R).toFixed(3)}, stress S/σ ${(o.S/o.sig).toFixed(2)}`
    +`\n   room dragged at ${(o.c*100).toFixed(2)}% of the shell's spin; at the light-speed cap the shell turns once per ${(2*Math.PI/Omax*L/299792458*1e6).toFixed(1)} µs (outside time),`
    +`\n   the room's frame once per ${(2*Math.PI/wroom*L/299792458*1e3).toFixed(2)} ms outside = ${(2*Math.PI/wroom*L/299792458*clock*1e6).toFixed(2)} µs of passenger time; a star-fixed observer at the room's edge would move at ${edge.toFixed(3)}c`);};
console.log(`Option A: room clock ${clock.toFixed(5)} s/s, ${(M/SUN).toFixed(3)} Suns, outer wall ${(Ro*L/1e3).toFixed(2)} km\n`);
report('Spin the outer wall itself',solve(true));
// heaviest extra shell relativity allows at each radius (hoop stress S ≤ σ), then its spin's reach into the room
for(const f of [1.05,1.5,3]){const Rs=f*Ro;let lo=0,hi=3*M;
  for(let i=0;i<80;i++){const ms=(lo+hi)/2,sh=2*(M+ms)/Rs<1?shellSS(Rs,M,0,M+ms,0):null;if(sh&&sh.S<=sh.sig)lo=ms;else hi=ms;}
  const o=solve(false,lo,Rs),fi=Math.sqrt(1-2*M/Rs),fo=Math.sqrt(1-2*(M+lo)/Rs);
  report(`Heaviest extra shell at ${f}× the outer wall (+${(lo/SUN).toFixed(3)} Suns; room clock now ${(clock*fo/fi).toFixed(5)} s/s)`,o);}
// the bare Time Hole shell (S = 0, neutral formula; the charged shell's magnetic field adds a little angular momentum not counted here)
console.log('\nTime Hole shell (zero stress), fraction of its spin the room picks up: ω/Ω = 4q/(3+4q), q = 1/N − 1');
for(const n of [0.5,0.0086,1e-6])console.log(`  room clock ${n}: ${(4*(1/n-1)/(3+4*(1/n-1))*100).toFixed(4)}%, and the shell can turn at most N·c/R: frozen as N → 0`);

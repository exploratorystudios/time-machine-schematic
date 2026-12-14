// The whole Temporal Crystal pulses in sync with its trapped temporal waves; the Hyper Time Cubes themselves stay rigid, so
// only the spacing between them changes: d(t) = d·(1 + ε cos(2ω t + θ)), in global time, every layer in step.
// A trapped mode's frequency scales as 1/spacing, so ω(t) = ω(1 − ε cos 2ωt): the Mathieu equation. Pulsing at TWICE the wave
// frequency is parametric resonance: amplitude grows at εω/2, energy at εω (θ = 0: pump; θ = π: brake, energy drained at εω).
// Pulsing at the wave frequency itself (1×) is off-resonance and only shuffles energy between frequencies.
const {model,L}=require('./st-chamber.cjs');globalThis.ND=1500;globalThis.NX=1600;
const c=299792458,G=6.6743e-11,hbar=1.0546e-34,M=model(0,-0.9,0.9,0.088),r0=M.integrate(0,1042.58/L,.0086,true),P=r0.prof;
const env=P.at(-1)[1]-r0.mw,Ew=0.8*env*L*c*c/G*c*c,fInf=3.2797e9*0.0086,w=2*Math.PI*fInf,Plaser=4e45;
console.log(`Option A: stored waves ${Ew.toExponential(2)} J at ${(fInf/1e6).toFixed(1)} MHz (global); lasers fill it at 4e45 W in ${(Ew/Plaser).toFixed(1)} s`);
const epsL=Plaser/(w*Ew);
console.log(`\n1) PUMP (pulsing at 2× the wave frequency, in phase): power into the waves = ε·ω·E`);
console.log(`   to match the lasers at full charge: ε = ${epsL.toExponential(2)} → each cell moves ±${(epsL*0.0457).toExponential(1)} m at the room wall (cells 4.6 cm), ±${(epsL*3).toExponential(1)} m at the outer wall (3 m); the outer wall moves ±${(epsL*1042.6).toExponential(1)} m`);
// self-start from quantum zero-point noise: modes inside the pump's band Δω = εω in the crystal's volume ~ V ω²Δω/(π²c³) (a few),
// each starting with ½ħω, then 2 e-folds of energy per amplitude e-fold until full
for(const T of [7.5,1,0.1]){let e=1e-7;for(let k=0;k<30;k++){const V=4/3*Math.PI*1042.6**3,Nm=Math.max(1,V*w*w*(e*w)/(Math.PI**2*c**3)),ef=Math.log(Ew/(0.5*hbar*w*Nm));e=ef/(T*w);}
  const V=4/3*Math.PI*1042.6**3,Nm=Math.max(1,V*w*w*(e*w)/(Math.PI**2*c**3)),ef=Math.log(Ew/(0.5*hbar*w*Nm));
  console.log(`   self-starting from nothing (zero-point noise in ~${Nm.toFixed(0)} modes, ${ef.toFixed(0)} e-folds of energy) in ${T} s: ε = ${e.toExponential(2)}; machinery power at the moment it is full ${(e*w*Ew).toExponential(1)} W`);}
console.log(`\n2) BRAKE (same pulsing, opposite phase): drains the waves at ε·ω·E — the room clock can be released from 0.0086 back to normal in a time 1/(εω): ε = 1e-9 → ${(1/(1e-9*w)).toFixed(1)} s; ε = 1e-7 → ${(1/(1e-7*w)*1e3).toFixed(0)} ms`);
// 3) the passenger: the crystal breathes spherically, so by Birkhoff/the shell theorem the room stays exactly flat; only its
//    overall clock rate swings (uniformly, no force anywhere in the room). Size: dilate the crystal about the room wall and re-sum ν.
function nuRoom(s){let nu=0;for(let i=1;i<P.length;i++){const [r,m,E]=P[i],ra=1+(r-1)*s,rb=1+(P[i-1][0]-1)*s,dr=ra-rb,pr=M.cr*E/s**3;
  nu+=2*(m+4*Math.PI*ra**3*pr)/(ra*(ra-2*m))*dr;}const R=1+(P.at(-1)[0]-1)*s,Mo=P.at(-1)[1]+r0.Mouter;return -(nu-Math.log(1-2*Mo/R)+0);}
const d=1e-6,sens=(nuRoom(1+d)-nuRoom(1-d))/(2*d)/2;
console.log(`\n3) passenger: the room stays flat (shell theorem) — no tidal force at all; the room's clock rate swings uniformly by ${Math.abs(sens).toFixed(2)}·ε`);
console.log(`   pump at laser power (ε ${epsL.toExponential(1)}): room clock swings ±${(Math.abs(sens)*epsL).toExponential(1)} (×0.0086 s/s) at ${(2*fInf/1e6).toFixed(1)} MHz; outside the chamber nothing changes (no gravitational waves from spherical breathing)`);

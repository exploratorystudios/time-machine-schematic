// Owner's idea: a static gravitational crystal (a held shell of mass) around Temporal Crystal A + Temporal Mantle (reach ~19 m).
// Inside a static shell spacetime is flat (Birkhoff): every clock inside slows by the same factor f_out/f_in, with no force.
// Heaviest shell relativity allows: Israel thin shell with surface stress S ≤ k·σ (k = 1 is the stress limit).
const G=6.6743e-11,c=299792458,MSUN=1.989e30,MEARTH=5.972e24,KG=G/c**2;
const Min=712*12*5050e3*0.151**3*KG;   // the Mantle's 712 cubes, chambers at 0.151 scale (≈ mass ∝ size³): negligible
function maxShell(R,k){let a=Min,b=R/2*(1-1e-13);const fi=Math.sqrt(1-2*Min/R);
  for(let i=0;i<300;i++){const m=(a+b)/2,fo=Math.sqrt(1-2*m/R),sg=(fi-fo)/(4*Math.PI*R),S=((m/(R*R*fo)-Min/(R*R*fi))+(fo-fi)/R)/(8*Math.PI);if(S<=k*sg)a=m;else b=m;}
  return {M:a,factor:Math.sqrt(1-2*a/R)/fi};}
console.log(`Mantle's own mass ${(Min/KG).toExponential(2)} kg (2GM/rc² at 19 m: ${(2*Min/19).toExponential(1)}): its own gravity slows nothing`);
for(const k of [0.9,1])for(const R of [20,25,30,40]){const {M,factor}=maxShell(R,k);
  console.log(`shell at ${R} m, ${k*100}% of stress limit: ${(M/KG/MSUN).toFixed(4)} Suns (${(M/KG/MEARTH).toFixed(0)} Earths), 2M/R ${(2*M/R).toFixed(3)} → core clock ${factor.toFixed(3)} s/s (1 h outside = ${(3600*factor/60).toFixed(1)} min inside); `
   +`a 50 MHz laser outside arrives at ${(50/factor).toFixed(0)} MHz inside`);}

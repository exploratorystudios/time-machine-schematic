// A Temporal Laser and a light laser of equal power cross at one focus (the dish's 2.6 m half-power spot).
// Temporal wave: clock swing amplitude h from its intensity (Isaacson): I = c³ω²h²/(32πG)  →  h = √(32πG I/c³)/ω.
// Light: its own gravity makes a static clock dip ~ (4πG/c⁴)(ε+p)a²/6 inside the beam (ε = I/c, p ≈ ε along the beam).
// The temporal swing rocks the light's clock: δω/ω ~ h, i.e. phase modulation of index β ~ h·ν_light/(2ν_t): sidebands at ±50 MHz.
// Limits: QED breaks the vacuum near the Schwinger field (light intensity I_S = cε0E_S²/2); a kugelblitz needs 2GM/(Rc²) = 1.
const G=6.6743e-11,c=299792458,eps0=8.8541878128e-12,ES=1.323e18,a=1.3,area=Math.PI*a*a,nt=50e6,nl=c/1.064e-6;
const IS=c*eps0*ES*ES/2, PS=IS*area;
const h=I=>Math.sqrt(32*Math.PI*G*I/c**3)/(2*Math.PI*nt);
const lightDip=I=>4*Math.PI*G/c**4*(2*I/c)*a*a/6;
console.log(`Most light the vacuum lets through a 2.6 m spot (Schwinger): ${PS.toExponential(2)} W (${IS.toExponential(2)} W/m²)`);
for(const [name,P] of [['Both at the light laser\'s limit',PS],['Option A\'s fill laser power (light capped at its limit)',5e44]]){
  const It=P/area, Il=Math.min(P,PS)/area, ht=h(It), beta=ht*nl/(2*nt);
  console.log(`\n${name}: Temporal ${P.toExponential(2)} W, light ${Math.min(P,PS).toExponential(2)} W`);
  console.log(`  temporal clock swing at the focus  ±${ht.toExponential(2)}`);
  console.log(`  light's own clock dip at the focus  ${lightDip(Il).toExponential(2)}  (${(ht/lightDip(Il)).toExponential(1)}× smaller than the temporal swing)`);
  console.log(`  light phase-modulated: index β ≈ ${beta.toExponential(2)} rad → ${beta<1?`sidebands at ±50 MHz carrying ${(beta*beta/2*100).toExponential(1)}% of the light (${(beta*beta/2*Math.min(P,PS)).toExponential(1)} W)`:`spectrum smeared over ±${(beta*nt/1e9).toFixed(0)} GHz`}`);
  const E=(P+Math.min(P,PS))*(2*a/c), M=E/c**2;
  console.log(`  energy in the focus at once ${E.toExponential(2)} J; 2GM/Rc² = ${(2*G*M/(a*c*c)).toExponential(1)} (black hole at 1)`);}
const Pbh=a*c*c/(2*G)*c*c/(2*a/c);console.log(`\nKugelblitz threshold for this spot: ${Pbh.toExponential(1)} W combined`);

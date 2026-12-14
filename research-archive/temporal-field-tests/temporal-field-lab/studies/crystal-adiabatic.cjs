// Wave optics inside the chamber's own gravity (paper open problem). Each crystal unit is sized to the LOCAL wave, so what
// matters is how much the local frequency changes across one wavelength: ε = |d ln f/dr| · λ_local/2π. WKB holds, and a
// locally-tuned crystal behaves as in flat space, when ε ≪ 1; the leftover mistuning across one unit cell (λ/2) is ε·π.
const {model,L}=require('./st-chamber.cjs');globalThis.ND=1500;globalThis.NX=1600;
const M=model(0,-0.9,0.9,0.088),r=M.integrate(0,1042.58/L,.0086,true),P=r.prof,c=299792458,fInf=3.2797e9*0.0086;
const nuInf=Math.log(1-2*(P.at(-1)[1]+r.Mouter)/P.at(-1)[0])+0;   // ν just outside the outer wall, Schwarzschild
let worst={e:0};const rows=[];
for(let i=1;i<P.length;i++){const [rr,m,E,nu]=P[i],dnu=(nu-P[i-1][3])/(rr-P[i-1][0]);
  const lapse=Math.exp((nu-P.at(-1)[3])/2)*Math.sqrt(1-2*(P.at(-1)[1]+r.Mouter)/P.at(-1)[0]),f=fInf/lapse,lam=c/f;
  const e=Math.abs(dnu)/2/L*lam/(2*Math.PI);if(e>worst.e)worst={e,r:rr*L,f};if(i%Math.floor(P.length/6)===0)rows.push(`  r ${(rr*L).toFixed(1).padStart(7)} m: local ${(f/1e6).toFixed(0).padStart(5)} MHz, ε ${e.toExponential(2)}, mistuning per cell ${(Math.PI*e*100).toExponential(1)}%`);}
console.log('Option A crystal, ε = |d ln f/dr|·λ/2π:');console.log(rows.join('\n'));
console.log(`largest ε ${worst.e.toExponential(2)} at r ${worst.r.toFixed(1)} m (${(worst.f/1e6).toFixed(0)} MHz): mistuning per cell ${(Math.PI*worst.e*100).toExponential(1)}%; WKB reflection from the gradient ~ ε² = ${(worst.e**2).toExponential(1)}`);

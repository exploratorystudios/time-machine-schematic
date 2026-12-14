// The screened room. A scalar of range λ is ~flat inside the room only if the room is many ranges across: φ(centre)/φ(wall)
// = x/sinh x, x = R_room/λ. Then the passenger (also charged, α = βφ) feels almost nothing, and A ≈ 1 at the passenger,
// so ALL the clock slowing is gravity's: the structure is Option A scaled to the bigger room (solved here exactly, β = 0).
// The scalar then lives only on the walls. Each wall scalarizes on its own (they are ≫ λ apart) iff the wall's surface
// source beats the mass: linear threshold on the wall tension factor t = 1 − 2S/σ (t ≤ 3 by the dominant energy condition).
// Run with LROOM=<room radius in m>.  Usage: LROOM=36 node st-screened.cjs
const {model,L,SUN,EARTH}=require('./st-chamber.cjs');globalThis.ND=1500;globalThis.NX=1600;const {sizeFor}=require('./st-scan.cjs');
const c=299792458,hb=1.97327e-7;                       // ħc in eV·m
const M0=model(0,-0.9,0.9,0.088),z=sizeFor(M0,'gr',100);const r0=M0.integrate(0,z.Ro,.0086,true),P=r0.prof;
const x=21,lam=L/x,m=x;                                // range λ = room radius / 21 (in L units the mass is 21)
console.log(`room radius ${L.toFixed(1)} m → scalar range λ = ${lam.toFixed(3)} m (m = ${(hb/lam).toExponential(2)} eV)`);
console.log(`structure (gravity does all the slowing): outer radius ${(z.Ro*L).toFixed(0)} m, ${(z.M/SUN).toFixed(3)} Suns, room wall ${(r0.mw/EARTH).toFixed(0)} Earths, outer wall ${(r0.Mouter/EARTH).toFixed(0)} Earths, clock ${r0.clock.toFixed(5)}`);
// local wave frequency at the outer wall and far away: the scalar wave must have ħω > m c² there or it cannot travel
const lapseOut=Math.sqrt(1-2*(P.at(-1)[1]+r0.Mouter)/P.at(-1)[0]),fInf=3.2797e9*0.0086,fOut=fInf/lapseOut;
console.log(`waves: far field ${(fInf/1e6).toFixed(1)} MHz = ${(4.1357e-15*fInf).toExponential(2)} eV, outer wall ${(fOut/1e6).toFixed(1)} MHz; scalar mass ${(hb/lam).toExponential(2)} eV → ${4.1357e-15*fInf>hb/lam?'waves travel':'WAVES CANNOT TRAVEL (evanescent)'}`);
// linear threshold, room wall: inside y = m coth m − 1; outside: decaying into the crystal (Riccati inward)
const at=r=>{let i=P.findIndex(p=>p[0]>=r);if(i<1)i=1;const a=P[i-1],b=P[i],t=(r-a[0])/(b[0]-a[0]);return a.map((v,j)=>v+t*(b[j]-v));};
const cr=0.8/3-0.9*0.2,tr=0.2*(1+0.9-1.8);
function yOutRoom(beta){let r=1+30/m,y=-m-1/r;const n=6000,h=(r-1)/n;
  const f=(r,y)=>{const [,mu,E]=at(r),q=r-2*mu;return -y*y+4*Math.PI*r*(beta*tr*E+r*y*(E-cr*E))/q-2*(r-mu)*y/(r*q)+r*m*m/q;};
  for(let i=0;i<n;i++){const k1=f(r,y),k2=f(r-h/2,y-h/2*k1),k3=f(r-h/2,y-h/2*k2),k4=f(r-h,y-h*k3);y-=h/6*(k1+2*k2+2*k3+k4);r-=h;}return y;}
function yInOuter(beta){const R=P.at(-1)[0];let r=R-30/m,y=m;const n=6000,h=(R-r)/n;
  const f=(r,y)=>{const [,mu,E]=at(r),q=r-2*mu;return -y*y+4*Math.PI*r*(beta*tr*E+r*y*(E-cr*E))/q-2*(r-mu)*y/(r*q)+r*m*m/q;};
  for(let i=0;i<n;i++){const k1=f(r,y),k2=f(r+h/2,y+h/2*k1),k3=f(r+h/2,y+h/2*k2),k4=f(r+h,y+h*k3);y+=h/6*(k1+2*k2+2*k3+k4);r+=h;}return y;}
const R=P.at(-1)[0],Mi=P.at(-1)[1],Mo=Mi+r0.Mouter,yOutOuter=-m-1/R;   // outside: decaying Yukawa (curvature ≪ m² here)
for(const beta of [-20,-40,-80]){const mw=r0.mw,tRoom=(yOutRoom(beta)-(m/Math.tanh(m)-1))*(1-mw)/(beta*mw);
  const tOut=(yOutOuter-yInOuter(beta))*R*(R-(Mo+Mi))/(beta*(Mo-Mi));
  console.log(`β ${beta}: room wall scalarizes if its tension factor t ≥ ${tRoom.toFixed(2)}; outer wall if t ≥ ${tOut.toFixed(2)}   (allowed: t ≤ 3)`);}
// passenger: residual field at the centre and tidal pull, for a wall field φ_w
for(const pw of [0.3,1]){const pc=pw*x/Math.sinh(x),tid=b=>2*c*c*Math.abs(b)*pc*pc*(1/lam)**2*1/3;
  console.log(`wall φ ${pw}: φ at centre ${pc.toExponential(2)}; head-to-foot tidal ${tid(-40).toExponential(2)} m/s² at β −40`);}

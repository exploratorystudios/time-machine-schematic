// FINAL HYPOTHESIS — the second-vacuum room. The scalar's potential has a second minimum at φ_R:
//   V(φ) = φ²(φ−φ_R)²/(2λ²φ_R²)   (both vacua V = 0: no negative energy; range λ about either vacuum)
//   A(φ) = exp(βφ²/2)            (any coupling with the same A(φ_R) gives the same room)
// Inside the bubble φ = φ_R is uniform, so the passenger feels no scalar force and every clock there runs A(φ_R)× slower.
// Outside φ = 0: our vacuum, no charge, nothing for Cassini, pulsars or GW170817 to see (range λ ≪ 20 m).
// The bubble's edge is a domain wall with tension; a matter shell (the room wall, Jordan density ρ, pressureless trace)
// holds it, because matter has lower energy where A is smaller. Full gravity (Einstein frame, G = c = 1, metres):
//   μ' = 4πr²E + ½r(r−2μ)φ'² + r²V,   ν'/2 = μ/(r(r−2μ)) + rφ'²/2 − r²V/(r−2μ)
//   (1/r²)e^{−(ν+λ)/2}[r²e^{(ν−λ)/2}φ']' = V'(φ) + 4πα(φ)E,   E = A⁴·Gρ/c²,  α = βφ
// Relaxation: Newton on φ with the metric frozen, then the metric re-integrated, repeated. Regular centre, Yukawa outside.
// Unstable modes = negative eigenvalues of the (symmetric) second variation at the solution (metric held fixed).
const G=6.6743e-11,c=299792458,hb=1.97327e-7,T=0.0086,Rw=7.28;
const [beta,lam,dShell]=(process.argv[2]||'-1000,0.18,0.5').split(',').map(Number);
const b0=Rw+dShell+20*lam,N=+(process.env.NG||8000),h=b0/N,r=[...Array(N+1)].map((_,i)=>i*h),kout=1/lam+1/b0;
function run(phR,rhoJ,guess){
  const A=p=>Math.exp(beta*p*p/2),al=p=>beta*p,V=p=>p*p*(p-phR)**2/(2*lam*lam*phR*phR),Vp=p=>p*(p-phR)*(2*p-phR)/(lam*lam*phR*phR),
    Vpp=p=>((p-phR)*(2*p-phR)+p*(2*p-phR)+2*p*(p-phR))/(lam*lam*phR*phR),inS=x=>x>=Rw&&x<=Rw+dShell,k=G/(c*c);
  let p=guess.slice(),mu=new Float64Array(N+1),nu=new Float64Array(N+1),neg=0;
  const metric=()=>{let m=0,n=0;mu[0]=0;nu[0]=0;for(let i=1;i<=N;i++){const x=r[i]-h/2,q=(p[i]+p[i-1])/2,d=(p[i]-p[i-1])/h,E=inS(x)?A(q)**4*k*rhoJ:0,f=1-2*m/x;
      if(!(f>0.02))return false;m+=h*(4*Math.PI*x*x*E+.5*x*x*f*d*d+x*x*V(q));n+=h*2*(m/(x*x*f)+x*d*d/2-x*V(q)/f);mu[i]=m;nu[i]=n;}return true;};
  for(let outer=0;outer<12;outer++){if(!metric())return null;
    const W=i=>{const x=Math.max(r[i],1e-9),f=1-2*mu[i]/x;return [x*x*Math.exp(nu[i]/2)/Math.sqrt(f),x*x*Math.exp(nu[i]/2)*Math.sqrt(1/f)];};
    let conv=false;
    for(let it=0;it<40;it++){const F=new Float64Array(N+1),dg=new Float64Array(N+1),off=new Float64Array(N+1);
      for(let i=0;i<=N;i++){const q=p[i],E=inS(r[i])?A(q)**4*k*rhoJ:0,[,wt]=W(i),src=wt*(Vp(q)+4*Math.PI*al(q)*E),dsrc=wt*(Vpp(q)+4*Math.PI*(beta+4*al(q)**2)*E);
        const wp=i<N?(W(i)[0]+W(i+1)[0])/2:0,wm=i>0?(W(i)[0]+W(i-1)[0])/2:0,scale=(i===0||i===N)?0.5:1;
        let flux=(i<N?wp*(p[i+1]-p[i]):-W(N)[0]*kout*p[N]*h)-(i>0?wm*(p[i]-p[i-1]):0);
        F[i]=-flux/(h*h)+scale*src;dg[i]=((i<N?wp:W(N)[0]*kout*h)+(i>0?wm:0))/(h*h)+scale*dsrc;if(i<N)off[i]=-wp/(h*h);}
      const cp=new Float64Array(N+1),dp=new Float64Array(N+1);neg=0;let piv=dg[0];if(piv<0)neg++;cp[0]=off[0]/piv;dp[0]=-F[0]/piv;
      for(let i=1;i<=N;i++){piv=dg[i]-off[i-1]*cp[i-1];if(piv<0)neg++;cp[i]=off[i]/piv;dp[i]=(-F[i]-off[i-1]*dp[i-1])/piv;}
      const dl=new Float64Array(N+1);dl[N]=dp[N];for(let i=N-1;i>=0;i--)dl[i]=dp[i]-cp[i]*dl[i+1];
      let mx=0;for(let i=0;i<=N;i++){p[i]+=Math.max(-0.1*phR,Math.min(0.1*phR,dl[i]));mx=Math.max(mx,Math.abs(dl[i]));}
      if(!p.every(isFinite))return null;if(mx<1e-14*phR){conv=true;break;}}
    if(!conv)return null;}
  if(!metric())return null;
  const M=mu[N],nuInf=nu[N]-Math.log(1-2*M/r[N]),clock=A(p[0])*Math.exp((0-nuInf)/2);
  return {p,mu,nu,neg,M,clock,A,al,V,inS,k};}
// 1) find the smallest shell density that holds the bubble, at the φ_R that gives clock 0.0086 (gravity included)
let phR=Math.sqrt(2*Math.log(T)/beta),guess=r.map(x=>phR/(1+Math.exp((x-Rw-dShell/2)/lam))),rho=+(process.env.RHO0||1e25),held=null;
for(let i=0;i<120;i++){const s=run(phR,rho,guess);if(!s||s.p[0]<0.9*phR)break;held={rho,s};guess=s.p;rho/=1.25;}
if(!held){console.log(`β ${beta}, λ ${lam}: no held bubble (shell collapses or the structure is a black hole)`);process.exit();}
let rhoU=held.rho*1.5,s=run(phR,rhoU,held.s.p);
for(let it=0;it<6;it++){phR=Math.sqrt(Math.max(1e-6,2*Math.log(T/(s.clock/s.A(s.p[0])))/beta));const t=run(phR,rhoU,s.p);if(!t)break;s=t;}
const {p,M,clock,A,al,V,inS,neg,mu}=s;let Ef=0,Mj=0,dec=0,acc=0;
for(let i=1;i<=N;i++){const x=r[i]-h/2,q=(p[i]+p[i-1])/2,d=(p[i]-p[i-1])/h,f=1-2*mu[i]/x;
  Ef+=(.5*f*d*d+V(q))*x*x*h;if(inS(x)){Mj+=rhoU*4*Math.PI*x*x*h/Math.sqrt(f);const e=rhoU*A(q)**4;acc+=e*al(q)*d*h;dec=Math.max(dec,Math.abs(acc)/e);}}
const comp=Math.max(...r.map((x,i)=>i?2*mu[i]/x:0)),Earth=5.972e24,KG=c*c/G,sigma=Ef*KG*c*c/((Rw+dShell)**2);
// passenger at rest in the room: φ_R − φ grows as sinh(r/λ)/r toward the wall; pull g = c²α φ'; head at +1 m, feet at −1 m
const i5=r.findIndex(x=>x>=Rw-6*lam),u5=phR-p[i5],uC=u5*(r[i5]/lam)/Math.sinh(r[i5]/lam),x1=1/lam;
const tidRest=2*c*c*Math.abs(al(phR))*uC*(Math.cosh(x1)-lam*Math.sinh(x1));
// passenger crossing the bubble's edge (getting in or out, or the edge sweeping through them as the bubble forms):
// g(r) = c² d ln A/dr = c² α φ'; worst head-to-foot difference for a 2 m body anywhere across the edge
const g=r.map((x,i)=>i&&i<N?c*c*al(p[i])*(p[i+1]-p[i-1])/(2*h):0),span=Math.round(1/h);let tidCross=0;
for(let i=span;i<=N-span;i++)tidCross=Math.max(tidCross,Math.abs(g[i+span]-g[i-span]));
console.log(`β ${beta}, range λ ${lam} m (scalar mass ${(hb/lam).toExponential(2)} eV), room radius ${Rw} m, shell ${dShell} m:`);
console.log(`  second vacuum φ_R ${phR.toFixed(4)}: room clock ${clock.toFixed(5)} s/s = A ${A(p[0]).toFixed(4)} × gravity ${(clock/A(p[0])).toFixed(4)} | unstable modes ${neg} | largest 2Gm/rc² ${comp.toFixed(3)}`);
console.log(`  shell holds the bubble from ${held.rho.toExponential(2)} kg/m³ (used ${rhoU.toExponential(2)}): material ${(Mj/Earth).toFixed(0)} Earths; mass seen from outside ${(M*KG/Earth).toFixed(0)} Earths = ${(M*KG/1.989e30).toExponential(2)} Suns (Option A: 0.241 Suns)`);
console.log(`  stress from the scalar pull ≤ ${dec.toFixed(3)} × the shell's local energy density (dominant-energy limit 1)`);
console.log(`  passenger AT REST in the room: head-to-foot pull ${tidRest.toExponential(2)} m/s²`);
console.log(`  passenger CROSSING the edge: head-to-foot pull up to ${tidCross.toExponential(2)} m/s² (${(tidCross/9.81).toExponential(1)} g)`);
console.log(`  nature: φ = 0 destabilizes only above ${(c*c/(4*Math.PI*G*Math.abs(beta)*lam*lam)).toExponential(1)} kg/m³; a bubble inside a neutron star needs radius ≥ ${(3*sigma/(4e17*c*c)/1e3).toExponential(1)} km (stars: 12 km)`);

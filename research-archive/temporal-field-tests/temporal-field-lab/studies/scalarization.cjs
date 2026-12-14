// Temporal charge from spontaneous scalarization (Damour & Esposito-Farèse 1993, PRL 70, 2220).
// Scalar–tensor gravity, Einstein frame, G = c = 1. Matter feels A(φ)² g*, A = exp(βφ²/2), so its
// coupling to the scalar (temporal charge per mass) is α(φ) = βφ: ~0 where φ ≈ 0 (Cassini), order one
// inside a scalarized body. Static spherical constant-density (Jordan ε) star:
//   μ' = 4πr²A⁴ε + ½r(r−2μ)ψ²,  ν' = 8πr²A⁴p/(r−2μ) + 2μ/(r(r−2μ)) + rψ²,  φ' = ψ
//   ψ' = 4πrA⁴/(r−2μ)[α(ε−3p) + rψ(ε−p)] − 2(r−μ)ψ/(r(r−2μ)),   p' = −(ε+p)(ν'/2 + αψ)
// Shoot on φ_c so φ(∞) = 0: matter far away carries no temporal charge. Project convention:
// temporal force / gravity = 4(Q/m)² = α_A α_B, so Q/m = α_A/2.   Usage: node scalarization.cjs β [trace]
// trace = 1 for ordinary matter (source ε−3p); pass e.g. 4 to model matter held in tension (source up to 4ε).
const beta=+(process.argv[2]??-6), traceBoost=+(process.argv[3]??0);
function rhs(r,y,eps,inside,o){const[mu,nu,phi,psi,p]=y,A4=Math.exp(2*beta*phi*phi),a=beta*phi;
  const e=inside?eps:0,pp=inside?Math.max(p,0):0,d=r-2*mu, src=traceBoost?traceBoost*e:(e-3*pp);
  o[0]=4*Math.PI*r*r*A4*e+0.5*r*d*psi*psi; o[1]=8*Math.PI*r*r*A4*pp/d+2*mu/(r*d)+r*psi*psi; o[2]=psi;
  o[3]=4*Math.PI*r*A4/d*(a*src+r*psi*(e-pp))-2*(r-mu)*psi/(r*d); o[4]=inside?-(e+pp)*(o[1]/2+a*psi):0;}
const k1=new Float64Array(5),k2=new Float64Array(5),k3=new Float64Array(5),k4=new Float64Array(5),t=new Float64Array(5);
function rk4(r,y,h,eps,inside){rhs(r,y,eps,inside,k1);for(let i=0;i<5;i++)t[i]=y[i]+h/2*k1[i];rhs(r+h/2,t,eps,inside,k2);
  for(let i=0;i<5;i++)t[i]=y[i]+h/2*k2[i];rhs(r+h/2,t,eps,inside,k3);for(let i=0;i<5;i++)t[i]=y[i]+h*k3[i];rhs(r+h,t,eps,inside,k4);
  return y.map((v,i)=>v+h/6*(k1[i]+2*k2[i]+2*k3[i]+k4[i]));}
function star(pc,phic,eps=1){let r=1e-5,A4=Math.exp(2*beta*phic*phic);
  let y=[4*Math.PI/3*A4*eps*r**3,0,phic,4*Math.PI/3*A4*beta*phic*(traceBoost?traceBoost*eps:eps-3*pc)*r,pc],h=5e-5;
  for(;;){const yn=rk4(r,y,h,eps,true);if(yn[4]<=0){y=rk4(r,y,h*y[4]/(y[4]-yn[4]),eps,true);r+=h*y[4]/(y[4]-yn[4])||0;break;}
    if(2*yn[0]/(r+h)>=1)return null;y=yn;r+=h;if(r>10)return null;}
  const R=r,n=4000,f=Math.exp(Math.log(1e4)/n);
  for(let i=0;i<n;i++){const hh=r*(f-1);y=rk4(r,y,hh,eps,false);r+=hh;if(2*y[0]/r>=1)return null;}
  // centre clock vs infinity: ν(∞) from e^{ν} → 1 − 2M/r, Jordan clock = A(φ_c)·e^{ν_c/2}/A(φ∞)
  const nuInf=y[1]-Math.log(1-2*y[0]/r), clock=Math.exp(beta*phic*phic/2)*Math.exp((0-nuInf)/2)/Math.exp(beta*(y[2]+r*y[3])**2/2);
  return {R,M:y[0],C:2*y[0]/R,phiInf:y[2]+r*y[3],alphaA:-r*r*y[3]/y[0],alphaC:beta*phic,clock};}
function scalarized(pc){let prev=null;
  for(let i=0;i<40;i++){const x=0.001*1.2**i,s=star(pc,x);if(!s)return null;
    if(prev&&prev.s.phiInf*s.phiInf<0){let lo=prev.x,hi=x,flo=prev.s.phiInf;
      for(let j=0;j<45;j++){const m=(lo+hi)/2,sm=star(pc,m);if(sm.phiInf*flo<=0)hi=m;else{lo=m;flo=sm.phiInf;}}
      return star(pc,(lo+hi)/2);}
    prev={x,s};}
  return null;}
console.log(`β = ${beta}${traceBoost?`, scalar source held at ${traceBoost}ε (matter under tension)`:''}`);
console.log('  compactness 2M/R | coupling inside α=βφ_c | whole-body α_A | temporal charge Q/m = α_A/2 | centre clock: scalarized vs plain GR');
for(const pc of [0.005,0.01,0.02,0.04,0.07,0.1,0.15,0.22,0.3,0.45,0.7,1.0,1.6]){
  const g=star(pc,0);if(!g)break;const s=scalarized(pc);
  if(!s){console.log(`  ${g.C.toFixed(3)}            | —  only the plain-GR star exists: no temporal charge`);continue;}
  console.log(`  ${s.C.toFixed(3)}            | ${s.alphaC.toFixed(3).padStart(7)}               | ${s.alphaA.toFixed(3).padStart(7)}        | ${(Math.abs(s.alphaA)/2).toFixed(3)}                      | ${s.clock.toFixed(3)} vs ${g.clock.toFixed(3)}`);}

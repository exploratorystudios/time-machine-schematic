// Independent check of the scalar–tensor chamber with an adaptive Dormand–Prince 5(4) integrator
// (error-controlled steps, so sharp features are resolved). Same physics as st-chamber.cjs, written separately.
const L=7.279632092053167, fL=3279669476.7716694, K=1727, SUN=1476.6/L;
const [beta,kappa,lam,s,Ro,cap]=process.argv[2].split(',').map(Number);
function edgeQm(MSW,R,fr){const G=6.6743e-11,c=299792458,lamw=c/fr,N=4*Math.PI*(R*L)**2/(lamw/2)**2,mu=MSW*L*c*c/G/N,Rmin=1.5*50e6/fr*(+process.env.UNIT||1);return Math.sqrt(Rmin*c*c/(2*G*mu));}const T=0.0086,f=0.8;
const cr=f/3+kappa*(1-f), ct=f/3+lam*(1-f), tr=(1-f)*(1-kappa-2*lam);
function wallIn(R,pr){let lo=0,hi=.4999*R;for(let i=0;i<80;i++){const mw=(lo+hi)/2,fo=Math.sqrt(1-2*mw/R),sig=(1-fo)/(4*Math.PI*R),S=((mw+4*Math.PI*R**3*pr)/(R*R*fo)+(fo-1)/R)/(8*Math.PI);if(Math.abs(S)<=sig)hi=mw;else lo=mw;}return hi;}
function wallOut(R,m,pr){const fi=Math.sqrt(1-2*m/R);let lo=m,hi=.4999*R,S=0,sig=0;for(let i=0;i<80;i++){const M=(lo+hi)/2,fo=Math.sqrt(1-2*M/R);sig=(fi-fo)/(4*Math.PI*R);S=((M/(R*R*fo)-(m+4*Math.PI*R**3*pr)/(R*R*fi))+(fo-fi)/R)/(8*Math.PI);if(Math.abs(S)<=sig)hi=M;else lo=M;}return {M:hi,t:1-2*S/sig};}
const DP={c:[0,1/5,3/10,4/5,8/9,1,1],a:[[],[1/5],[3/40,9/40],[44/45,-56/15,32/9],[19372/6561,-25360/2187,64448/6561,-212/729],[9017/3168,-355/33,46732/5247,49/176,-5103/18656],[35/384,0,500/1113,125/192,-2187/6784,11/84]],
  b:[35/384,0,500/1113,125/192,-2187/6784,11/84,0],e:[71/57600,0,-71/16695,71/1920,-17253/339200,22/525,-1/40]};
function ode(F,x0,y0,x1,tol=1e-10,stop){let x=x0,y=y0.slice(),h=(x1-x0)*1e-4;
  while(x<x1){if(x+h>x1)h=x1-x;const k=[];for(let i=0;i<7;i++){const yi=y.map((v,j)=>v+h*DP.a[i].reduce((t,a,l)=>t+a*k[l][j],0));k.push(F(x+DP.c[i]*h,yi));}
    const yn=y.map((v,j)=>v+h*DP.b.reduce((t,b,l)=>t+b*k[l][j],0)),err=Math.max(...y.map((v,j)=>Math.abs(h*DP.e.reduce((t,e,l)=>t+e*k[l][j],0))/(1e-12+tol*Math.max(Math.abs(v),Math.abs(yn[j])))));
    if(!isFinite(err))return null;if(err<=1){x+=h;y=yn;if(stop&&stop(x,y))return null;}h*=Math.min(4,Math.max(.2,.9*Math.pow(1/Math.max(err,1e-10),.2)));if(h<1e-14)return null;}
  return y;}
function run(phiR){const MSW=K*s*(50e6/fL)/L,aR0=Math.abs(beta*phiR),mw=Math.max(wallIn(1,cr*s),MSW,cap?(aR0>0?2*MSW*edgeQm(MSW,1,fL)/aR0:Infinity):0);if(!(2*mw<.9))return null;
  const fo_=Math.sqrt(1-2*mw),sig_=(1-fo_)/(4*Math.PI),S_=((mw+4*Math.PI*cr*s)/fo_+(fo_-1))/(8*Math.PI);
  const F=(r,[m,E,nu,phi,psi])=>{const al=beta*phi,pr=cr*E,pt=ct*E,S=tr*E,q=r-2*m,g=(m+4*Math.PI*r**3*pr)/(r*q)+r*psi*psi/2;
    return [4*Math.PI*r*r*E+.5*r*q*psi*psi,(-(E+pr)*g+2*(pt-pr)/r-al*psi*S)/cr,2*g,psi,4*Math.PI*r*(al*S+r*psi*(E-pr))/q-2*(r-m)*psi/(r*q)];};
  const y=ode(F,1,[mw,s,0,phiR,beta*phiR*(1-2*S_/sig_)*mw/(1-mw)],Ro,1e-10,(r,y)=>y[1]<=0||2*y[0]/r>=.9);if(!y)return null;
  const wo=wallOut(Ro,y[0],cr*y[1]);let M=wo.M;
  for(let it=0;it<6;it++){const aR=Math.sqrt(1-2*M/Ro)*Math.exp(beta*y[3]**2/2),fo=fL*T/aR;const MSWo=K*y[1]*Ro*Ro*(50e6/fo)/L,ao=Math.abs(beta*y[3]);M=Math.max(wo.M,y[0]+Math.max(MSWo,cap?(ao>0?2*MSWo*edgeQm(MSWo,Ro,fo)/ao:Infinity):0));if(!(2*M/Ro<.9))return null;}
  {const fi=Math.sqrt(1-2*y[0]/Ro),fo=Math.sqrt(1-2*M/Ro),sg=(fi-fo)/(4*Math.PI*Ro),SS=((M/(Ro*Ro*fo)-(y[0]+4*Math.PI*Ro**3*cr*y[1])/(Ro*Ro*fi))+(fo-fi)/Ro)/(8*Math.PI);wo.t=1-2*SS/sg;}
  const z=ode((r,[m,nu,phi,psi])=>{const q=r-2*m;return [.5*r*q*psi*psi,2*(m/(r*q)+r*psi*psi/2),psi,-2*(r-m)*psi/(r*q)];},Ro,[M,y[2],y[3],y[4]+beta*y[3]*wo.t*(M-y[0])/(Ro*(Ro-(M+y[0])))],Ro*1e4,1e-10,(r,z)=>2*z[0]/r>=1);
  if(!z)return null;const rr=Ro*1e4,phiInf=z[2]+rr*z[3],nuInf=z[1]-Math.log(1-2*z[0]/rr);
  return {phiInf,clock:Math.exp(beta*phiR**2/2)*Math.exp(-nuInf/2)/Math.exp(beta*phiInf**2/2),M:z[0]};}
console.log(`β ${beta}, κ ${kappa}, λ ${lam}, s ${s}, outer radius ${(Ro*L).toFixed(2)} m — φ(∞) against the room's φ (adaptive integrator):`);
let prev=null;for(let i=0;i<60;i++){const x=0.002*1.13**i,q=run(x);const tag=q?`φ∞ ${q.phiInf.toExponential(2).padStart(10)}  clock ${q.clock.toExponential(3)}  mass ${(q.M/SUN).toFixed(4)} Suns`:'no solution (collapse or negative density)';
  if(prev&&q&&Math.sign(prev.phiInf)!==Math.sign(q.phiInf))console.log('      ↑ sign change: a scalarized root lies between');
  if(i%3===0||(prev&&q&&Math.sign(prev.phiInf)!==Math.sign(q.phiInf)))console.log(`  φ_R ${x.toFixed(4)}  ${tag}`);prev=q;}

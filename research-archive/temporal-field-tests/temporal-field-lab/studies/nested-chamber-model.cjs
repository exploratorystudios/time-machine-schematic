// Time Stasis Chamber re-solved in scalar–tensor gravity (Damour–Esposito-Farèse, A = exp(βφ²/2), α = βφ).
// Einstein frame, G = c = 1, lengths in units of L = 7.28 m (the room wall). Same structure as final_chamber2.py:
//   room (vacuum, r < 1) | room wall (Israel shell) | crystal + trapped waves (r = 1 … Ro) | outer wall | vacuum.
// Total energy E: waves f·E (p = E/3 each way), crystal (1−f)·E with radial stress κ(1−f)E and hoop λ(1−f)E.
// The scalar is sourced only by matter, through its trace S = E_m − p_r − 2p_t (waves are trace-free):
//   crystal S = (1−f)E(1−κ−2λ);  thin walls S = σ(1 − 2·S_wall/σ) (S_wall = the Israel hoop stress).
// Equations (Damour & Esposito-Farèse 1993, generalised to anisotropic matter):
//   μ' = 4πr²E + ½r(r−2μ)ψ²,   ν'/2 = (μ + 4πr³p_r)/(r(r−2μ)) + rψ²/2,   φ' = ψ
//   ψ' = 4πr[αS + rψ(E−p_r)]/(r−2μ) − 2(r−μ)ψ/(r(r−2μ))
//   p_r' = −(E+p_r)ν'/2 + 2(p_t−p_r)/r − αψS            (the last term is the scalar force on matter)
// Inside the room φ is constant (φ_R) and space is flat, so the passenger's clock is A(φ_R)·e^{(ν_room−ν∞)/2}.
// Shoot on φ_R so that φ(∞) = 0 (Cassini: ordinary matter far away has no temporal charge).
// β = 0 must reproduce Option A: room 0.00859 s/s at Ro = 1042.6 m, 0.241 Suns.
const L=+(process.env.LROOM||7.279632092053167), fL=3279669476.7716694*(process.env.SELFSIM?7.279632092053167/L:1), K=1727, SUN=1476.6/L, EARTH=4.435e-3/L;
function wallIn(R,pr){let lo=0,hi=.4999*R,S=0,sig=0;for(let i=0;i<80;i++){const mw=(lo+hi)/2,fo=Math.sqrt(1-2*mw/R);sig=(1-fo)/(4*Math.PI*R);
  S=((mw+4*Math.PI*R**3*pr)/(R*R*fo)+(fo-1)/R)/(8*Math.PI);if(Math.abs(S)<=sig)hi=mw;else lo=mw;}return hi<.4998*R?{m:hi,t:1-2*S/sig}:null;}
function wallOut(R,m,pr){const fi=Math.sqrt(1-2*m/R);let lo=m,hi=.4999*R,S=0,sig=0;for(let i=0;i<80;i++){const M=(lo+hi)/2,fo=Math.sqrt(1-2*M/R);sig=(fi-fo)/(4*Math.PI*R);
  S=((M/(R*R*fo)-(m+4*Math.PI*R**3*pr)/(R*R*fi))+(fo-fi)/R)/(8*Math.PI);if(Math.abs(S)<=sig)hi=M;else lo=M;}return hi<.4998*R?{M:hi,t:1-2*S/sig}:null;}
const Gs=6.6743e-11,cs=299792458,KG=L*cs*cs/Gs;            // geometric mass (units of L) → kg
// Charge each wall chamber needs, as a ratio to its Strong-Wave mass (Q/m at the no-negative-energy edge):
// face sheet of N = 4πR²/(λ/2)² chambers, each m_u = M_SW/N, smallest breathing radius 1.5 m × (50 MHz/f).
function edgeQm(MSWgeom,Rgeom,f){const lam=cs/f,N=4*Math.PI*(Rgeom*L)**2/(lam/2)**2,mu=MSWgeom*KG/N,Rmin=1.5*50e6/f*(globalThis.UNIT||1);return Math.sqrt(Rmin*cs*cs/(2*Gs*mu));}
function model(beta,kappa,lam,s,f=0.8,capped=false){
  const cr=f/3+kappa*(1-f), ct=f/3+lam*(1-f), tr=(1-f)*(1-kappa-2*lam);
  const wi=wallIn(1,cr*s); if(!wi)return null;
  const MSWr=K*s*(50e6/fL)/L, qmR=edgeQm(MSWr,1,fL);
  function integrate(phiR,Ro,clockGuess,record){
    const m2=(globalThis.MS||0)**2;
    // With a scalar mass the room's φ is NOT constant: ∇²φ = m²φ inside it. Then phiR is the value at the CENTRE, and the room
    // (vacuum + scalar) is integrated out to the wall. roomInfo: scalar mass-energy in the room, and the tidal pull on the passenger.
    let phiC=phiR,room=null;
    if(m2>0){let rr=1e-4,z=[0,0,phiR,m2*phiR*1e-4/3,1,m2*1e-4/3];const n=400,hh=(1-rr)/n;
      const fr=(r,[mu,nu,ph,ps,u,w])=>{const q=r-2*mu;return [.5*r*q*ps*ps+.5*r*r*m2*ph*ph,2*((mu-.5*r**3*m2*ph*ph)/(r*q)+r*ps*ps/2),ps,
        -2*(r-mu)*ps/(r*q)+r*m2*ph/q+r*r*m2*ph*ph*ps/q, w,-2*(r-mu)*w/(r*q)+r*m2*u/q];};
      const pts=[];for(let i=0;i<n;i++){const k1=fr(rr,z),k2=fr(rr+hh/2,z.map((v,j)=>v+hh/2*k1[j])),k3=fr(rr+hh/2,z.map((v,j)=>v+hh/2*k2[j])),k4=fr(rr+hh,z.map((v,j)=>v+hh*k3[j]));
        z=z.map((v,j)=>v+hh/6*(k1[j]+2*k2[j]+2*k3[j]+k4[j]));rr+=hh;pts.push([rr,z[2],z[3]]);if(!isFinite(z[2]))return null;}
      room={mu:z[0],nuWall:z[1],phiWall:z[2],psiWall:z[3],u:z[4],w:z[5],pts};phiR=z[2];}

    // scalarization caps every chamber's temporal charge at Q/m = |α|/2 = |βφ|/2, so a wall that needs Q/m above
    // that must carry proportionally more mass:  M ≥ M_SW × 2(Q/m)_edge/|α|
    // NESTED: a smaller chamber of mass MIN (units of L) sits in the room, so the room wall now holds a Schwarzschild
    // interior: its energy-condition floor comes from wallOut(1, MIN), and the Strong-Wave price is added on top of MIN.
    const Min=globalThis.MIN||0, wiN=Min>0?wallOut(1,Min,cr*s):null; if(Min>0&&!wiN)return null;
    const aR=Math.abs(beta*phiR), mw0=Min>0?Math.max(wiN.M,Min+MSWr):Math.max(wi.m,MSWr,capped?(aR>0?2*MSWr*qmR/aR:Infinity):0);
    const mw=mw0+(room?room.mu:0);           // the room's scalar energy rides on the wall's inner side (≈1% effect)
    if(!(2*mw<.9))return null;
    let r=1,m=mw,E=s,nu=room?room.nuWall:0,phi=phiR,a=beta*phiR;
    // jump across the room wall: Δψ = α(1 − 2S/σ)Δμ/(R(R − 2μ̄)), with the Israel hoop stress S of this wall's mass
    const fo_=Math.sqrt(1-2*mw),sig_=(1-fo_)/(4*Math.PI),S_=((mw+4*Math.PI*cr*s)/fo_+(fo_-1))/(8*Math.PI);
    let psi=(room?room.psiWall:0)+a*(1-2*S_/sig_)*mw/(1-mw);
    const h=Math.log(10)/(globalThis.ND||1500), prof=record?[]:null;
    // y[5], y[6] = u, u': static scalar perturbation with the matter held (Jordan matter fixed, so δ(αS) = (β+4α²)S·u),
    // on the fixed background metric. The number of times u changes sign = the number of unstable scalar modes.
    const dd=(r,y)=>{const[m,E,nu,phi,psi,u,w]=y,al=beta*phi,pr=cr*E,pt=ct*E,S=tr*E,q=r-2*m,g=(m+4*Math.PI*r**3*pr)/(r*q)+r*psi*psi/2;
      const gV=g-.5*r*r*m2*phi*phi/q;
      return [4*Math.PI*r*r*E+.5*r*q*psi*psi+.5*r*r*m2*phi*phi,(-(E+pr)*gV+2*(pt-pr)/r-al*psi*S)/cr,2*gV,psi,
        4*Math.PI*r*(al*S+r*psi*(E-pr))/q-2*(r-m)*psi/(r*q)+r*m2*phi/q+r*r*m2*phi*phi*psi/q,
        w,4*Math.PI*r*((beta+4*al*al)*S*u+r*w*(E-pr))/q-2*(r-m)*w/(r*q)+r*m2*u/q];};
    let nodes=0;
    let y=[m,E,nu,phi,psi,room?room.u:1,(room?room.w:0)+(beta+4*a*a)*(1-2*S_/sig_)*mw/(1-mw)*(room?room.u:1)];
    while(r<Ro){const dr=Math.min(r*(Math.exp(h)-1),Ro-r);const k1=dd(r,y),k2=dd(r+dr/2,y.map((v,i)=>v+dr/2*k1[i])),k3=dd(r+dr/2,y.map((v,i)=>v+dr/2*k2[i])),k4=dd(r+dr,y.map((v,i)=>v+dr*k3[i]));
      const u0=y[5];y=y.map((v,i)=>v+dr/6*(k1[i]+2*k2[i]+2*k3[i]+k4[i]));r+=dr;if(Math.sign(u0)!==Math.sign(y[5]))nodes++;if(y[1]<=0||2*y[0]/r>=.9||!isFinite(y[3]))return null;if(record)prof.push([r,...y]);}
    // outer wall: energy-condition floor, Strong-Wave price at the local (Jordan) frequency, as in final_chamber2.py
    const wo=wallOut(r,y[0],cr*y[1]);if(!wo)return null;
    // Option A's pricing loop: local frequency at the outer wall = f∞/(its clock rate), f∞ = fL × room clock.
    // In scalar–tensor gravity the wall's own clock includes A(φ) there; the room clock comes from the previous pass.
    let M=wo.M;for(let it=0;it<6;it++){const aR=Math.sqrt(1-2*M/r)*Math.exp(beta*y[3]**2/2),fo=fL*clockGuess/aR;
      const MSWo=K*y[1]*r*r*(50e6/fo)/L, ao=Math.abs(beta*y[3]), capO=capped?(ao>0?2*MSWo*edgeQm(MSWo,r,fo)/ao:Infinity):0;
      M=Math.max(wo.M,y[0]+Math.max(MSWo,capO));if(!(2*M/r<.9))return null;}
    if(2*M/r>=.9)return null;
    // scalar jump across the outer wall (its trace factor from the Israel stress)
    const Mshell=M-y[0], qmid=r-(M+y[0]);
    // trace factor of the ACTUAL outer wall (its Israel hoop stress at mass M, not the floor wall's)
    {const fi=Math.sqrt(1-2*y[0]/r),fo=Math.sqrt(1-2*M/r),sg=(fi-fo)/(4*Math.PI*r),SS=((M/(r*r*fo)-(y[0]+4*Math.PI*r**3*cr*y[1])/(r*r*fi))+(fo-fi)/r)/(8*Math.PI);wo.t=1-2*SS/sg;}
    let mm=M,ps=y[4]+beta*y[3]*wo.t*Mshell/(r*qmid), ph=y[3], nuo=y[2], ao_=beta*y[3], uu=y[5], ww=y[6]+(beta+4*ao_*ao_)*wo.t*Mshell/(r*qmid)*y[5];
    if(m2>0){
      // massive scalar: outside the chamber the field must be the decaying Yukawa solution. Its log-derivative y = φ'/φ at the
      // outer wall comes from the Riccati equation integrated inward from 30 ranges out (stable for the decaying branch).
      const mm_=Math.sqrt(m2),q=rr=>rr-2*mm;let rr=r+30/mm_,yy=-mm_-1/rr;const n=4000;
      const fy=(x,v)=>-v*v-2*(x-mm)*v/(x*(x-2*mm))+x*m2/(x-2*mm);
      const gr_=Math.pow(rr/r,1/n);for(let i=0;i<n;i++){const hh=rr-rr/gr_,k1=fy(rr,yy),k2=fy(rr-hh/2,yy-hh/2*k1),k3=fy(rr-hh/2,yy-hh/2*k2),k4=fy(rr-hh,yy-hh*k3);yy-=hh/6*(k1+2*k2+2*k3+k4);rr-=hh;}
      const phiInf=ps-yy*ph;                                  // zero ⇔ the field outside decays
      if(uu!==0&&ww/uu<yy)nodes++;                            // one more node of the perturbation outside iff it turns down
      const nuInf=nuo-Math.log(1-2*mm/r);
      const clock=Math.exp(beta*phiC**2/2)*Math.exp(-nuInf/2);
      return {phiInf,clock,nodes,room,phiWall:phiR,M:mm,Ro:r,mw,Mouter:M-y[0],phiOuter:y[3],cmax:2*M/r,prof,aGR:Math.exp(-nuInf/2)};}
    // exterior vacuum out to 1e4 Ro
    const de=(r,z)=>{const[m,nu,phi,psi,u,w]=z,q=r-2*m;return [.5*r*q*psi*psi+.5*r*r*m2*phi*phi,2*((m-.5*r**3*m2*phi*phi)/(r*q)+r*psi*psi/2),psi,-2*(r-m)*psi/(r*q)+r*m2*phi/q+r*r*m2*phi*phi*psi/q,w,-2*(r-m)*w/(r*q)+r*m2*u/q];};
    let z=[mm,nuo,ph,ps,uu,ww],rr=r;const n=globalThis.NX||1600,rEnd=m2>0?r+30/Math.sqrt(m2):r*1e4,fx=Math.exp(Math.log(rEnd/r)/n);
    for(let i=0;i<n;i++){const dr=rr*(fx-1),k1=de(rr,z),k2=de(rr+dr/2,z.map((v,j)=>v+dr/2*k1[j])),k3=de(rr+dr/2,z.map((v,j)=>v+dr/2*k2[j])),k4=de(rr+dr,z.map((v,j)=>v+dr*k3[j]));
      const zu=z[4];z=z.map((v,j)=>v+dr/6*(k1[j]+2*k2[j]+2*k3[j]+k4[j]));rr+=dr;if(Math.sign(zu)!==Math.sign(z[4]))nodes++;if(2*z[0]/rr>=1||!isFinite(z[2]))return null;}
    const phiInf=m2>0?z[2]*rr/r*Math.exp(-Math.sqrt(m2)*(rr-r)):z[2]+rr*z[3], nuInf=z[1]-Math.log(1-2*z[0]/rr);
    const clock=Math.exp(beta*phiC**2/2)*Math.exp((0-nuInf)/2)/(m2>0?1:Math.exp(beta*phiInf**2/2));
    return {phiInf,clock,nodes,room,phiWall:phiR,M:z[0],Ro:r,mw,Mouter:M-y[0],phiOuter:y[3],cmax:Math.max(2*M/r),prof,aGR:Math.exp(-nuInf/2)};
  }
  return {integrate,mw:Math.max(wi.m,MSWr),cr,ct,tr,wallTrace:wi.t,qmRoom:qmR};
}
module.exports={model,L,SUN,EARTH,edgeQm,KG};
if(false){
  // validation: β = 0 reproduces Option A
  const M0=model(0,-0.9,0.9,0.088);let clock=0.0086;
  for(let it=0;it<3;it++){const r=M0.integrate(0,1042.58/L,clock);clock=r.clock;}
  const r=M0.integrate(0,1042.58/L,clock);
  console.log(`β = 0 check: room clock ${r.clock.toFixed(6)} s/s (Option A 0.008590), mass ${(r.M/SUN).toFixed(4)} Suns (0.2410), room wall ${(r.mw/EARTH).toFixed(1)} Earths (522.4)`);
}

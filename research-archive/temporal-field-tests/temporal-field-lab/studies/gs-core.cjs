// Shared solver core: the symmetry-reduced Foldy–Lax solve, its exact tuning gradient, and a dense complex solver.
function makeCore(env){
const {k,n,T,NS,oL,oF,oC,nd,RR,hh,LS}=env;
function solve(s,th){
  const m=s.length,Kr=new Float64Array(m*m),Ki=new Float64Array(m*m),br=new Float64Array(m),bi=new Float64Array(m),Ar=new Float64Array(m),Ai=new Float64Array(m);
  for(let j=0;j<m;j++){const t=th[s[j]],a=4*Math.PI/k*Math.sin(t);Ar[j]=a*Math.cos(t);Ai[j]=-a*Math.sin(t);}
  for(let i=0;i<m;i++){const a=s[i];br[i]=T.Ir[a];bi[i]=T.Ii[a];for(let j=0;j<m;j++){const b=s[j],sr=T.Sre[a*n+b],si=T.Sim[a*n+b];Kr[i*m+j]=(i===j?1:0)-(Ar[j]*sr-Ai[j]*si);Ki[i*m+j]=-(Ar[j]*si+Ai[j]*sr);}}
  for(let cc=0;cc<m;cc++){let piv=cc,best=-1;for(let r=cc;r<m;r++){const v=Kr[r*m+cc]**2+Ki[r*m+cc]**2;if(v>best){best=v;piv=r;}}
    if(piv!==cc){for(let q=0;q<m;q++){let t=Kr[cc*m+q];Kr[cc*m+q]=Kr[piv*m+q];Kr[piv*m+q]=t;t=Ki[cc*m+q];Ki[cc*m+q]=Ki[piv*m+q];Ki[piv*m+q]=t;}let t=br[cc];br[cc]=br[piv];br[piv]=t;t=bi[cc];bi[cc]=bi[piv];bi[piv]=t;}
    const pr=Kr[cc*m+cc],pi=Ki[cc*m+cc],pm=pr*pr+pi*pi;
    for(let r=cc+1;r<m;r++){const xr=Kr[r*m+cc],xi=Ki[r*m+cc];if(!xr&&!xi)continue;const fr=(xr*pr+xi*pi)/pm,fi=(xi*pr-xr*pi)/pm;for(let q=cc;q<m;q++){const ur=Kr[cc*m+q],ui=Ki[cc*m+q];Kr[r*m+q]-=fr*ur-fi*ui;Ki[r*m+q]-=fr*ui+fi*ur;}br[r]-=fr*br[cc]-fi*bi[cc];bi[r]-=fr*bi[cc]+fi*br[cc];}}
  const Xr=new Float64Array(m),Xi=new Float64Array(m);
  for(let r=m-1;r>=0;r--){let sr=br[r],si=bi[r];for(let q=r+1;q<m;q++){sr-=Kr[r*m+q]*Xr[q]-Ki[r*m+q]*Xi[q];si-=Kr[r*m+q]*Xi[q]+Ki[r*m+q]*Xr[q];}const pr=Kr[r*m+r],pi=Ki[r*m+r],pm=pr*pr+pi*pi;Xr[r]=(sr*pr+si*pi)/pm;Xi[r]=(si*pr-sr*pi)/pm;}
  const Ur=new Float64Array(m),Ui=new Float64Array(m);for(let i=0;i<m;i++){Ur[i]=Ar[i]*Xr[i]-Ai[i]*Xi[i];Ui[i]=Ar[i]*Xi[i]+Ai[i]*Xr[i];}
  const at=t=>{let re=T.Ir[t],im=T.Ii[t];for(let i=0;i<m;i++){const b=s[i],gr=T.Sre[t*n+b],gi=T.Sim[t*n+b];re+=Ur[i]*gr-Ui[i]*gi;im+=Ur[i]*gi+Ui[i]*gr;}return [re,im];};
  let P=0;for(let d=0;d<nd;d++){const A=at(oF+2*d),Bv=at(oF+2*d+1);P+=(A[1]*(Bv[0]-A[0])/hh-A[0]*(Bv[1]-A[1])/hh)*RR*RR*4*Math.PI/nd;}
  const inS=new Set(s);let J=0;for(let t=0;t<NS;t++){let skip=false;for(const b of T.NEAR[oL+t])if(inS.has(b)){skip=true;break;}if(skip)continue;const v=at(oL+t);J+=LS[t].w*(v[0]**2+v[1]**2)/LS[t].r;}
  const core=at(oC);
  return {J,P,ratio:J/P,U2:Array.from(Ur,(v,i)=>v*v+Ui[i]*Ui[i]),core:core[0]**2+core[1]**2};
}

function csolve(Ar,Ai,br,bi,m){Ar=Ar.slice();Ai=Ai.slice();br=br.slice();bi=bi.slice();
  for(let cc=0;cc<m;cc++){let piv=cc,best=-1;for(let r=cc;r<m;r++){const v=Ar[r*m+cc]**2+Ai[r*m+cc]**2;if(v>best){best=v;piv=r;}}
    if(piv!==cc){for(let q=0;q<m;q++){let t=Ar[cc*m+q];Ar[cc*m+q]=Ar[piv*m+q];Ar[piv*m+q]=t;t=Ai[cc*m+q];Ai[cc*m+q]=Ai[piv*m+q];Ai[piv*m+q]=t;}let t=br[cc];br[cc]=br[piv];br[piv]=t;t=bi[cc];bi[cc]=bi[piv];bi[piv]=t;}
    const pr=Ar[cc*m+cc],pi=Ai[cc*m+cc],pm=pr*pr+pi*pi;
    for(let r=cc+1;r<m;r++){const xr=Ar[r*m+cc],xi=Ai[r*m+cc];if(!xr&&!xi)continue;const fr=(xr*pr+xi*pi)/pm,fi=(xi*pr-xr*pi)/pm;for(let q=cc;q<m;q++){const ur=Ar[cc*m+q],ui=Ai[cc*m+q];Ar[r*m+q]-=fr*ur-fi*ui;Ai[r*m+q]-=fr*ui+fi*ur;}br[r]-=fr*br[cc]-fi*bi[cc];bi[r]-=fr*bi[cc]+fi*br[cc];}}
  const xr=new Float64Array(m),xi=new Float64Array(m);
  for(let r=m-1;r>=0;r--){let sr=br[r],si=bi[r];for(let q=r+1;q<m;q++){sr-=Ar[r*m+q]*xr[q]-Ai[r*m+q]*xi[q];si-=Ar[r*m+q]*xi[q]+Ai[r*m+q]*xr[q];}const pr=Ar[r*m+r],pi=Ai[r*m+r],pm=pr*pr+pi*pi;xr[r]=(sr*pr+si*pi)/pm;xi[r]=(si*pr-sr*pi)/pm;}
  return [xr,xi];}

function solveGrad(s,th){
  const m=s.length,Sr=new Float64Array(m*m),Si=new Float64Array(m*m),Kr=new Float64Array(m*m),Ki=new Float64Array(m*m),br=new Float64Array(m),bi=new Float64Array(m),Ar=new Float64Array(m),Ai=new Float64Array(m),Dr=new Float64Array(m),Di=new Float64Array(m);
  for(let j=0;j<m;j++){const t=th[s[j]],a=4*Math.PI/k;Ar[j]=a*Math.sin(t)*Math.cos(t);Ai[j]=-a*Math.sin(t)*Math.sin(t);Dr[j]=a*Math.cos(2*t);Di[j]=-a*Math.sin(2*t);}
  for(let i=0;i<m;i++){const a=s[i];br[i]=T.Ir[a];bi[i]=T.Ii[a];for(let j=0;j<m;j++){const b=s[j],sr=T.Sre[a*n+b],si=T.Sim[a*n+b];Sr[i*m+j]=sr;Si[i*m+j]=si;Kr[i*m+j]=(i===j?1:0)-(sr*Ar[j]-si*Ai[j]);Ki[i*m+j]=-(sr*Ai[j]+si*Ar[j]);}}
  const [Xr,Xi]=csolve(Kr,Ki,br,bi,m);
  const Ur=new Float64Array(m),Ui=new Float64Array(m);for(let i=0;i<m;i++){Ur[i]=Ar[i]*Xr[i]-Ai[i]*Xi[i];Ui[i]=Ar[i]*Xi[i]+Ai[i]*Xr[i];}
  const at=t=>{let re=T.Ir[t],im=T.Ii[t];for(let i=0;i<m;i++){const b=s[i],gr=T.Sre[t*n+b],gi=T.Sim[t*n+b];re+=Ur[i]*gr-Ui[i]*gi;im+=Ur[i]*gi+Ui[i]*gr;}return [re,im];};
  // J and its coefficient vector cJ_i = Σ_t w conj(ψ_t) G_ti / r
  const inS=new Set(s),cJr=new Float64Array(m),cJi=new Float64Array(m);let J=0;
  for(let t=0;t<NS;t++){let skip=false;for(const b of T.NEAR[oL+t])if(inS.has(b)){skip=true;break;}if(skip)continue;const row=oL+t,v=at(row),w=LS[t].w/LS[t].r;J+=w*(v[0]**2+v[1]**2);
    for(let i=0;i<m;i++){const gr=T.Sre[row*n+s[i]],gi=T.Sim[row*n+s[i]];cJr[i]+=w*(v[0]*gr+v[1]*gi);cJi[i]+=w*(v[0]*gi-v[1]*gr);}}
  // P = κ Σ (A_im B_re − A_re B_im) = −κ Σ Im(conj(A) B); dP = −κ Im Σ_i cP_i dU_i, cP_i = Σ conj(A) G_Bi − conj(B) G_Ai
  const kap=RR*RR*4*Math.PI/(nd*hh),cPr=new Float64Array(m),cPi=new Float64Array(m);let P=0;
  for(let d=0;d<nd;d++){const ra=oF+2*d,rb=ra+1,A=at(ra),Bv=at(rb);P+=kap*(A[1]*Bv[0]-A[0]*Bv[1]);
    for(let i=0;i<m;i++){const gar=T.Sre[ra*n+s[i]],gai=T.Sim[ra*n+s[i]],gbr=T.Sre[rb*n+s[i]],gbi=T.Sim[rb*n+s[i]];
      cPr[i]+=(A[0]*gbr+A[1]*gbi)-(Bv[0]*gar+Bv[1]*gai);cPi[i]+=(A[0]*gbi-A[1]*gbr)-(Bv[0]*gai-Bv[1]*gar);}}
  // adjoint: dF/dθ_j = α'_j X_j [c_j + (zᵀS)_j],  Kᵀ z = c∘α
  const KTr=new Float64Array(m*m),KTi=new Float64Array(m*m);for(let i=0;i<m;i++)for(let j=0;j<m;j++){KTr[j*m+i]=Kr[i*m+j];KTi[j*m+i]=Ki[i*m+j];}
  const dF=(cr,ci)=>{const rr=new Float64Array(m),ri=new Float64Array(m);for(let i=0;i<m;i++){rr[i]=cr[i]*Ar[i]-ci[i]*Ai[i];ri[i]=cr[i]*Ai[i]+ci[i]*Ar[i];}
    const [zr,zi]=csolve(KTr,KTi,rr,ri,m),outR=new Float64Array(m),outI=new Float64Array(m);
    for(let j=0;j<m;j++){let er=cr[j],ei=ci[j];for(let i=0;i<m;i++){er+=zr[i]*Sr[i*m+j]-zi[i]*Si[i*m+j];ei+=zr[i]*Si[i*m+j]+zi[i]*Sr[i*m+j];}
      const pr=Dr[j]*Xr[j]-Di[j]*Xi[j],pi=Dr[j]*Xi[j]+Di[j]*Xr[j];outR[j]=pr*er-pi*ei;outI[j]=pr*ei+pi*er;}return [outR,outI];};
  const [fJr]=dF(cJr,cJi),[,fPi]=dF(cPr,cPi),g=new Float64Array(m);
  for(let j=0;j<m;j++)g[j]=2*fJr[j]/J-(-kap*fPi[j])/P;
  return {ratio:J/P,J,P,g};
}

return {solve,csolve,solveGrad};
}
module.exports={makeCore};

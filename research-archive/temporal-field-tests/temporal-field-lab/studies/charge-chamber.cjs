// Temporal-charge Time Chamber: charged spheres on springs, driven by a temporal wave, exact linear response.
// Field convention as in the lab: Re[ψ e^{iωt}], G(r)=e^{-ikr}/(4πr). A temporal charge q (kg-equivalent) adds
// L = -q c² ψ, so a static charge makes ψ = -4Gq/(c² r) = -σ q G with σ = 16πG/c², and feels F = -q c² ∇ψ.
// A moving charge's oscillating field is σ q x·∇G. Self term keeps only the radiative part (i k³/12π).
const Gc=6.674e-11,c=299792458,sigma=16*Math.PI*Gc/c**2;
function sub(a,b){return a.map((v,i)=>v-b[i]);}
function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
// complex helpers [re,im]
const C={add:(a,b)=>[a[0]+b[0],a[1]+b[1]],mul:(a,b)=>[a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]],sc:(a,s)=>[a[0]*s,a[1]*s],
  exp:t=>[Math.cos(t),Math.sin(t)],div:(a,b)=>{const d=b[0]**2+b[1]**2;return [(a[0]*b[0]+a[1]*b[1])/d,(a[1]*b[0]-a[0]*b[1])/d];},abs:a=>Math.hypot(a[0],a[1])};
// ∂i∂j G at separation d (complex)
function hessG(d,k){const r=Math.hypot(...d),u=d.map(v=>v/r),e=C.exp(-k*r);
  const f1=C.sc(C.mul(e,[1,k*r]),-1/(4*Math.PI*r*r));            // f'
  const f2=C.sc(C.mul(e,[2-k*k*r*r,2*k*r]),1/(4*Math.PI*r**3));     // f''
  return (i,j)=>C.add(C.sc(f2,u[i]*u[j]),C.sc(f1,((i===j?1:0)-u[i]*u[j])/r));}
function gradG(d,k){const r=Math.hypot(...d),u=d.map(v=>v/r),e=C.exp(-k*r);const f1=C.sc(C.mul(e,[1,k*r]),-1/(4*Math.PI*r*r));return u.map(v=>C.sc(f1,v));}
// solve complex linear system (Gaussian elimination)
function csolve(A,b){const n=b.length;A=A.map(r=>r.map(v=>v.slice()));b=b.map(v=>v.slice());
  for(let c0=0;c0<n;c0++){let p=c0;for(let r=c0+1;r<n;r++)if(C.abs(A[r][c0])>C.abs(A[p][c0]))p=r;[A[c0],A[p]]=[A[p],A[c0]];[b[c0],b[p]]=[b[p],b[c0]];
    for(let r=c0+1;r<n;r++){const f=C.div(A[r][c0],A[c0][c0]);for(let q=c0;q<n;q++)A[r][q]=C.add(A[r][q],C.sc(C.mul(f,A[c0][q]),-1));b[r]=C.add(b[r],C.sc(C.mul(f,b[c0]),-1));}}
  const x=Array(n);for(let r=n-1;r>=0;r--){let s=b[r];for(let q=r+1;q<n;q++)s=C.add(s,C.sc(C.mul(A[r][q],x[q]),-1));x[r]=C.div(s,A[r][r]);}return x;}

// A chamber: spheres at positions P (radial motion only, tangential held by the mechanism), charges q, masses m.
// Springs: K = stiffness matrix on radial displacements. lossQ = mechanical quality factor.
function respond(ch,omega,incident,incGrad){
  const k=omega/c,n=ch.P.length,A=[],b=[];
  for(let j=0;j<n;j++){A.push([]);const nj=ch.n[j];
    for(let i=0;i<n;i++){
      let v=[ch.K[j][i],0];
      if(i===j){v=C.add(v,[-ch.m[j]*omega**2,ch.m[j]*omega**2/ch.lossQ]);           // inertia and internal loss
        v=C.add(v,[0,ch.q[j]**2*c**2*sigma*k**3/(12*Math.PI)]);}                     // radiation reaction
      else{const H=hessG(sub(ch.P[j],ch.P[i]),k);let s=[0,0];for(let a=0;a<3;a++)for(let bb=0;bb<3;bb++)s=C.add(s,C.sc(H(a,bb),nj[a]*ch.n[i][bb]));
        v=C.add(v,C.sc(s,ch.q[j]*ch.q[i]*c**2*sigma));}                               // other spheres' waves
      A[j].push(v);}
    const g=incGrad(ch.P[j]);let s=[0,0];for(let a=0;a<3;a++)s=C.add(s,C.sc(g[a],nj[a]));b.push(C.sc(s,-ch.q[j]*c**2));}
  return csolve(A,b);}
// far-field amplitude (coefficient of e^{-ikr}/(4πr)) in direction u
function farAmp(ch,x,k,u){let s=[0,0];for(let i=0;i<ch.P.length;i++){const ph=C.exp(k*dot(u,ch.P[i]));s=C.add(s,C.sc(C.mul(C.mul([0,-k],ph),x[i]),sigma*ch.q[i]*dot(ch.n[i],u)));}return s;}
function sphereDirs(N){const out=[];for(let i=0;i<N;i++){const z=1-2*(i+.5)/N,r=Math.sqrt(1-z*z),a=i*Math.PI*(3-Math.sqrt(5));out.push([r*Math.cos(a),r*Math.sin(a),z]);}return out;}
const DIRS=sphereDirs(2000);
// s-wave polarizability α (lab convention: ψ_sc = α ψ_inc(0) G) from a regular s-wave drive j0(kr); plus multipole purity under a plane wave
function analyse(ch,omega){
  const k=omega/c;
  const j0=p=>{const r=Math.hypot(...p),x=k*r;return [Math.sin(x)/x,0];};
  const dj0=p=>{const r=Math.hypot(...p),x=k*r,d=(Math.cos(x)/x-Math.sin(x)/(x*x))*k;return p.map(v=>[d*v/r,0]);};
  const xs=respond(ch,omega,j0,dj0);
  let mono=[0,0];for(const u of DIRS)mono=C.add(mono,farAmp(ch,xs,k,u));mono=C.sc(mono,1/DIRS.length);
  const alpha=mono; // ψ_inc(0)=1
  // plane wave along a skew direction: total scattered vs its monopole share
  const d0=[.48,.6,.64].map(v=>v/Math.hypot(.48,.6,.64));
  const pw=p=>C.exp(-k*dot(d0,p)), pwg=p=>{const e=C.exp(-k*dot(d0,p));return d0.map(v=>C.mul([0,-k*v],e));};
  const xp=respond(ch,omega,pw,pwg);let tot=0,m0=[0,0];for(const u of DIRS){const f=farAmp(ch,xp,k,u);tot+=f[0]**2+f[1]**2;m0=C.add(m0,f);}
  m0=C.sc(m0,1/DIRS.length);const pure=(m0[0]**2+m0[1]**2)/(tot/DIRS.length);
  // stored mechanical energy per unit incident amplitude and displacement scale
  const xmax=Math.max(...xs.map(C.abs));
  return {alpha,s_eff:C.sc(alpha,k/(4*Math.PI)),inv:C.div([1,0],alpha),pure,xmax};
}
module.exports={respond,analyse,sigma,Gc,c,C};

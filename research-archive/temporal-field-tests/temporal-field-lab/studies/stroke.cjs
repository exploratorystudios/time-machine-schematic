// Long strokes, done exactly. A charged sphere breathing between Rmin and Rmax sends out an s-wave whose
// amplitude at frequency nω is  C_n = <cos nθ · j0(n k R(θ)) · √(1−Ṙ²/c²)>·2   (exact retarded solution;
// the √ is the moving charge's clock factor, L = −q c² ψ dτ/dt). Linear model: C_1 = k x j1(kR).
// Peak breathing speed is k·x in units of c, so the 0.5 m stroke at 50 MHz already moves at 0.52c.
// Harmonics (n ≥ 2) are radiated away: a loss η = Σ n²C_n²/C_1² that the chamber can afford only below ~1e-7.
// The holding mechanism may shape R(θ) (extra cos nθ terms) so that C_2..C_N vanish: a pure tone.
// Energy: the charge's own field holds 2GQ²/R, largest at Rmin, so the unit's mass must be ≥ 2GQ²/(Rmin c²).
const j0=x=>Math.abs(x)<1e-4?1-x*x/6:Math.sin(x)/x;
let M=1024,TH=Array.from({length:M},(_,i)=>2*Math.PI*i/M);
const setM=m=>{M=m;TH=Array.from({length:M},(_,i)=>2*Math.PI*i/M);};
function coefs(k,a,N){ // a[0]=R0, a[n]=cos nθ amplitude; returns C_1..C_N, max speed (c), Rmin, Rmax
  const R=new Float64Array(M),B=new Float64Array(M);
  for(let i=0;i<M;i++){let r=a[0],v=0;for(let n=1;n<a.length;n++){r+=a[n]*Math.cos(n*TH[i]);v-=n*a[n]*Math.sin(n*TH[i]);}R[i]=r;B[i]=k*v;}
  let bmax=0,rmin=1e9,rmax=-1e9;for(let i=0;i<M;i++){bmax=Math.max(bmax,Math.abs(B[i]));rmin=Math.min(rmin,R[i]);rmax=Math.max(rmax,R[i]);}
  const C=[0];for(let n=1;n<=N;n++){let s=0;for(let i=0;i<M;i++)s+=Math.cos(n*TH[i])*j0(n*k*R[i])*Math.sqrt(Math.max(0,1-B[i]*B[i]));C.push(2*s/M);}
  return {C,bmax,rmin,rmax};
}
const eta=(C,from)=>{let s=0;for(let n=from;n<C.length;n++)s+=n*n*C[n]*C[n];return s/(C[1]*C[1]);};
// Pure tone: solve C_2..C_N = 0 for a_2..a_N by Newton.
function pureTone(k,R0,a1,N=12){
  const a=[R0,a1,...new Array(N-1).fill(0)];
  for(let it=0;it<40;it++){
    const f=coefs(k,a,N).C.slice(2);const err=Math.max(...f.map(Math.abs));if(err<1e-12)break;
    const J=[];for(let n=2;n<=N;n++){const b=a.slice();b[n]+=1e-7;const g=coefs(k,b,N).C.slice(2);J.push(g.map((v,i)=>(v-f[i])/1e-7));}
    // solve Jt·d = -f (J[n][i] = dC_i/da_n)
    const m=N-1,A=[];for(let i=0;i<m;i++){A.push([]);for(let n=0;n<m;n++)A[i].push(J[n][i]);A[i].push(-f[i]);}
    for(let c=0;c<m;c++){let p=c;for(let r=c+1;r<m;r++)if(Math.abs(A[r][c])>Math.abs(A[p][c]))p=r;[A[c],A[p]]=[A[p],A[c]];
      for(let r=0;r<m;r++){if(r===c)continue;const q=A[r][c]/A[c][c];for(let s=c;s<=m;s++)A[r][s]-=q*A[c][s];}}
    for(let i=0;i<m;i++)a[i+2]+=A[i][m]/A[i][i];
    if(!a.every(Number.isFinite))return null;
  }
  const r=coefs(k,a,3*N);return {a,b:Math.abs(r.C[1]),eta:eta(r.C,2),bmax:r.bmax,rmin:r.rmin,rmax:r.rmax};
}
// Best unit for a room of outer radius L: maximise b²·Rmin (mass ∝ 1/(b²Rmin)), pure tone, speed < c.
function best(k,L,{N=20,etaMax=1e-8}={}){
  let top=null;
  for(let r0=.1;r0<.95;r0+=.1)for(let x=.1;x<.95;x+=.1){const R0=L*r0,a1=Math.min(R0,L-R0)*x;if(a1<1e-3)continue;
    const t=pureTone(k,R0,a1,N);if(!t||t.bmax>=.98||t.rmin<.02*L||t.rmax>L||t.eta>etaMax)continue;
    const f=t.b*t.b*t.rmin;if(!top||f>top.f)top={...t,f,R0,a1};}
  if(!top)return null;
  // refine
  for(let h=.04*L;h>2e-3*L;h/=2){let moved=true;while(moved){moved=false;for(const [dr,dx] of [[h,0],[-h,0],[0,h],[0,-h]]){const R0=top.R0+dr,a1=top.a1+dx;if(a1<=0)continue;
    const t=pureTone(k,R0,a1,N);if(!t||t.bmax>=.98||t.rmin<.02*L||t.rmax>L||t.eta>etaMax)continue;const f=t.b*t.b*t.rmin;if(f>top.f){top={...t,f,R0,a1};moved=true;}}}}
  return top;
}
module.exports={coefs,pureTone,best,eta,j0,setM};
if(require.main===module&&!process.argv[2]){
  const c=299792458,k=2*Math.PI*50e6/c;
  console.log(`50 MHz: k = ${k.toFixed(4)} /m, wavelength ${(2*Math.PI/k).toFixed(2)} m; peak speed of a stroke x is k·x·c`);
  // 1. The sculpted design's inner units as modelled before: R = 1.59 m, x = 0.5 m, plain sine motion.
  for(const [R,x] of [[1.59,.5],[1.99,.5],[1.59,.25],[1.59,.05],[1.59,.005],[1.59,5e-4]]){
    const r=coefs(k,[R,x],40),lin=k*x*(Math.sin(k*R)/(k*R)**2-Math.cos(k*R)/(k*R));
    console.log(`sine stroke R=${R} x=${x}: speed ${(k*x).toFixed(3)}c, C1 ${r.C[1].toExponential(3)} (linear ${lin.toExponential(3)}), harmonic loss η = ${eta(r.C,2).toExponential(2)}`);
  }
  // 2. Pure-tone shaped strokes.
  for(const [R,x] of [[1.59,.5],[1.3,.8]]){const t=pureTone(k,R,x);console.log(`pure tone R0=${R} a1=${x}: b=${t.b.toFixed(4)} η=${t.eta.toExponential(2)} speed ${t.bmax.toFixed(3)}c, R ${t.rmin.toFixed(3)}–${t.rmax.toFixed(3)}, shape`,t.a.slice(2,6).map(v=>v.toExponential(2)).join(' '));}
  // 3. Mass factor b²·Rmin, old model vs exact best, for several rooms L (outer radius).
  console.log('room L (m) | old model b²R (sine, mean R) | old with true Rmin | exact pure-tone best b²Rmin | gain vs old | best Rmin–Rmax, speed');
  for(const L of [.6,1,1.5,2,2.66,3.2,4]){
    const R=Math.min(2.08/k,.6*L),x=Math.min(.5,L-R),kr=k*R,J1=Math.sin(kr)/(kr*kr)-Math.cos(kr)/kr,old=(k*x*J1)**2*R,oldT=(k*x*J1)**2*(R-x);
    const t=best(k,L);
    console.log(`${L.toFixed(2)} | ${old.toExponential(3)} | ${oldT.toExponential(3)} | ${t?t.f.toExponential(3):'-'} | ${t?(t.f/old).toFixed(2):'-'} | ${t?t.rmin.toFixed(2)+'–'+t.rmax.toFixed(2)+' m, '+t.bmax.toFixed(2)+'c':''}`);
  }
}

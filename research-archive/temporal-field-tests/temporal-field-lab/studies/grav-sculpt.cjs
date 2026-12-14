// Sculpting the charged-chamber Time Stasis Chamber INSIDE its own gravity, scoring the waves only.
// Each chamber's mass is the Strong-Wave minimum (exact pure-tone strokes, fit-to-gap) at the power the design needs
// for the 0.952 wave lag. Those masses make a static potential U; waves travel as in index n = 1+2U (phase 2k∫U dl,
// analytic for heavy units with their own size, radial profile for light ones). Knobs:
//   - which symmetric sets of chambers exist (greedy add/remove, as before), and
//   - each set's tuning θ (the holding mechanism's springs/magnets set the resonance: 1/α = (k/4π)(cot θ + i), lossless).
// Gravity is switched on gradually (γ = 0 → 1 times the self-consistent potential) so the design can follow it.
// At every γ the masses are made self-consistent with the design before moving on. Weight is reported, never scored.
const {Worker}=require('worker_threads');const fs=require('fs');
const L=require('./well-lib.cjs');const {k,C}=L;const B=require('./budget-lib.cjs');
const G=6.674e-11,c=299792458,EARTH=5.97e24,TARGET=1-0.952319,TH0=Math.atan(5);
const arg=Object.fromEntries(process.argv.slice(2).map(s=>s.split('=')));
const RESUME=arg.resume||'',HMIN=+(arg.hmin||.2),HCAP=+(arg.hcap||240),TUNE=+(arg.tune||600),STEP=+(arg.step||1.5),G0=+(arg.g0||1e-4),REFRESH=+(arg.refresh||1e9),TAG=arg.tag||'g',POOLD=+(arg.pool||1.5),GREEDY=+(arg.greedy||8),NW=+(arg.workers||7);
const GAMMAS=(arg.gammas||'0,1e-4,3e-4,1e-3,3e-3,1e-2,3e-2,0.1,0.3,1').split(',').map(Number);
const log=s=>{console.log(s);fs.appendFileSync('gsculpt-'+TAG+'.log',s+'\n');};
const t00=Date.now(),mins=()=>((Date.now()-t00)/60000).toFixed(1)+' min';
// ---- geometry: emitters (mirror lasers), candidate grid, design
const key=p=>p.map(v=>Math.round(v*100)).join(',');
const perms=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]],signs=[];for(const a of [1,-1])for(const b of [1,-1])for(const cc of [1,-1])signs.push([a,b,cc]);
const images=p=>{const d=[p[0]-C[0],p[1]-C[1],p[2]-C[2]],m=new Map();for(const P of perms)for(const s of signs){const q=[C[0]+s[0]*d[P[0]],s[1]*d[P[1]],s[2]*d[P[2]]];m.set(key(q),q);}return [...m.values()];};
const cps=L.sets.cube8.map(L.coupling),toW=(cp,p)=>cp.A.map((a,i)=>a+p[0]*cp.e[0][i]+p[1]*cp.e[1][i]+p[2]*cp.e[2][i]);
const amp=0.45/L.beam.emitters.length;const emMap=new Map();
for(const cp of cps)for(const e of L.beam.emitters){const w=toW(cp,e.p),d=[w[0]-C[0],w[1]-C[1],w[2]-C[2]];
  for(const P of perms)for(const s of signs){const q=[C[0]+s[0]*d[P[0]],s[1]*d[P[1]],s[2]*d[P[2]]],kk=key(q)+'|'+Math.round(e.delay*1e13);const o=emMap.get(kk);if(o)o.w+=1/48;else emMap.set(kk,{p:q,delay:e.delay,w:1/48});}}
const EM=[...emMap.values()];
const design=JSON.parse(fs.readFileSync(arg.start||'charged-chamber-sites.json','utf8')),dkeys=new Set(design.map(key));
const H=1.4,RMAX=40,grid=[];{const N=Math.ceil(RMAX/H);
  for(let i=-N;i<=N;i++)for(let j=-N;j<=N;j++)for(let l=-N;l<=N;l++){const d=[i*H,j*H,l*H],r=Math.hypot(...d);if(r<1.4||r>RMAX)continue;const p=[C[0]+d[0],d[1],d[2]];
    if(EM.some(e=>Math.hypot(e.p[0]-p[0],e.p[1]-p[1],e.p[2]-p[2])<1.5))continue;grid.push(p);}}
const seen=new Set(),allOrb=[];for(const p of grid){const kk=key(p);if(seen.has(kk))continue;const mem=images(p);mem.forEach(q=>seen.add(key(q)));
  let ok=true;for(let a=0;a<mem.length&&ok;a++)for(let b=a+1;b<mem.length;b++)if(Math.hypot(mem[a][0]-mem[b][0],mem[a][1]-mem[b][1],mem[a][2]-mem[b][2])<1.0){ok=false;break;}if(ok)allOrb.push(mem);}
// pool: the design's sets plus sets within POOLD of any design chamber
const dpts=design;const near=(p)=>dpts.some(q=>Math.abs(q[0]-p[0])<=POOLD&&Math.abs(q[1]-p[1])<=POOLD&&Math.abs(q[2]-p[2])<=POOLD&&Math.hypot(q[0]-p[0],q[1]-p[1],q[2]-p[2])<=POOLD+1e-9);
const orbits=allOrb.filter(o=>dkeys.has(key(o[0]))||near(o[0]));const n=orbits.length,reps=orbits.map(o=>o[0]),cnt=orbits.map(o=>o.length);
let sel=orbits.map((o,i)=>dkeys.has(key(o[0]))?i:-1).filter(i=>i>=0);
log(`pool: ${n} symmetric sets (${orbits.reduce((t,o)=>t+o.length,0)} positions); start design ${sel.reduce((t,a)=>t+cnt[a],0)} chambers in ${sel.length} sets`);
const self=orbits.map(o=>{let d=1e9;for(let i=1;i<o.length;i++)d=Math.min(d,Math.hypot(o[0][0]-o[i][0],o[0][1]-o[i][1],o[0][2]-o[i][2]));return d;});
const DM=new Float64Array(n*n);for(let a=0;a<n;a++)for(let b=0;b<n;b++){let d=1e9;const p=reps[a];for(const q of orbits[b]){const r=Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);if(r>1e-9&&r<d)d=r;}DM[a*n+b]=d;}
const nnOf=s=>s.map(a=>{let d=self[a];for(const b of s)if(b!==a)d=Math.min(d,DM[a*n+b]);return d;});
// field points: reps, lag samples (lab radial rule × 1/48 wedge), far sphere, core
const RL=29,NR=28,rad=(()=>{const out=[];for(let i=1;i<=NR;i++){let x=Math.cos(Math.PI*(i-.25)/(NR+.5)),dp=1;for(let it=0;it<60;it++){let p0=1,p1=x;for(let j=2;j<=NR;j++){const p2=((2*j-1)*x*p1-(j-1)*p0)/j;p0=p1;p1=p2;}dp=NR*(x*p1-p0)/(x*x-1);x-=p1/dp;}out.push([(x+1)/2,1/((1-x*x)*dp*dp)]);}return out;})();
const ND=+(arg.nd||2400),wedge=[];for(let j=0;j<ND;j++){const z=1-2*(j+.5)/ND,r=Math.sqrt(1-z*z),an=j*Math.PI*(3-Math.sqrt(5))+.3,d=[r*Math.cos(an),r*Math.sin(an),z];if(d[0]>=d[1]&&d[1]>=d[2]&&d[2]>=0)wedge.push(d);}
const LS=[];for(const [x,wt] of rad){const r=RL*x;for(const d of wedge)LS.push({p:[C[0]+r*d[0],r*d[1],r*d[2]],w:wt*RL*r*r*4*Math.PI/wedge.length,r});}
const nd=300,RR=52,hh=.02,FPt=[];for(let j=0;j<nd;j++){const z=1-2*(j+.5)/nd,r=Math.sqrt(1-z*z),an=j*Math.PI*(3-Math.sqrt(5))+.7,d=[r*Math.cos(an),r*Math.sin(an),z];FPt.push([C[0]+RR*d[0],RR*d[1],RR*d[2]]);FPt.push([C[0]+(RR+hh)*d[0],(RR+hh)*d[1],(RR+hh)*d[2]]);}
const PTS=[...reps,...LS.map(s=>s.p),...FPt,C],NS=LS.length,oL=n,oF=n+NS,oC=n+NS+FPt.length,NP=PTS.length;
log(`${NS} lag samples, ${FPt.length} far points, ${EM.length} emitters`);
// ---- masses → potential model
const tab=JSON.parse(fs.readFileSync('stroke-table.json','utf8')).filter(r=>r.F);{let mx=0;for(const r of tab){mx=Math.max(mx,r.F);r.F=mx;}}
const interp=(x,kk)=>{if(x<=tab[0].kL)return tab[0][kk];for(let i=1;i<tab.length;i++)if(x<=tab[i].kL){const a=tab[i-1],b=tab[i],t=(Math.log(x)-Math.log(a.kL))/(Math.log(b.kL)-Math.log(a.kL));return Math.exp(Math.log(a[kk])*(1-t)+Math.log(b[kk])*t);}return tab[tab.length-1][kk];};
function potentialModel(s,mset,hmin=HMIN,hcap=HCAP){ // s: selected sets, mset: mass per chamber of each selected set (kg)
  const nn=nnOf(s),all=[];s.forEach((a,i)=>{for(const q of orbits[a])all.push([q[0],q[1],q[2],G*mset[i]/c**2,.45*nn[i]]);});
  all.sort((x,y)=>y[3]-x[3]);const thr=hmin*EARTH*G/c**2;let nh=0;while(nh<all.length&&nh<hcap&&all[nh][3]>thr)nh++;
  const hv=all.slice(0,nh),lt=all.slice(nh),NRB=400,RB=80,encl=new Float64Array(NRB+1),outer=new Float64Array(NRB+1);
  for(const q of lt){const r=Math.hypot(q[0]-C[0],q[1],q[2]),b=Math.min(NRB,Math.floor(r/RB*NRB));encl[b]+=q[3];outer[b]+=q[3]/Math.max(r,1e-3);}
  for(let b=1;b<=NRB;b++)encl[b]+=encl[b-1];for(let b=NRB-1;b>=0;b--)outer[b]+=outer[b+1];
  const F=a=>Float64Array.from(hv,q=>q[a]);return {HX:F(0),HY:F(1),HZ:F(2),HG:F(3),HA:F(4),encl,outer,NRB,RB};
}
function Uat(pm,p){let u=0;for(let h=0;h<pm.HG.length;h++)u+=pm.HG[h]/Math.sqrt((p[0]-pm.HX[h])**2+(p[1]-pm.HY[h])**2+(p[2]-pm.HZ[h])**2+pm.HA[h]**2);
  const r=Math.hypot(p[0]-C[0],p[1],p[2]),b=Math.min(pm.NRB,Math.floor(r/pm.RB*pm.NRB)),rr=Math.max(r,.3);return u+(b>0?pm.encl[b-1]:0)/rr+(b<pm.NRB?pm.outer[b+1]:0)+(pm.encl[b]-(b>0?pm.encl[b-1]:0))/rr;}
// ---- tables (parallel)
const MX=[],MY=[],MZ=[],MS=[];orbits.forEach((o,b)=>o.forEach(q=>{MX.push(q[0]);MY.push(q[1]);MZ.push(q[2]);MS.push(b);}));
const geo={k,C,n,MX:Float64Array.from(MX),MY:Float64Array.from(MY),MZ:Float64Array.from(MZ),MS:Int32Array.from(MS),
  EX:Float64Array.from(EM,e=>e.p[0]),EY:Float64Array.from(EM,e=>e.p[1]),EZ:Float64Array.from(EM,e=>e.p[2]),EA:Float64Array.from(EM,e=>amp*e.w),EP:Float64Array.from(EM,e=>L.w*e.delay)};
let T=null,PH=null,PE=null;
const NM=MX.length,NE=EM.length;
const NEAR0=PTS.map(p=>{const s=new Set();for(let m=0;m<NM;m++){const r=Math.hypot(p[0]-MX[m],p[1]-MY[m],p[2]-MZ[m]);if(r>1e-9&&r<.5)s.add(MS[m]);}return s;});
async function buildPhases(pm){ // per-pair 2k∫U dl for this mass shape (scaled later by γ and total mass)
  const t0=Date.now();PH=new Float32Array(NP*NM);PE=new Float32Array(NP*NE);
  const jobs=[];for(let w=0;w<NW;w++){const idx=[];for(let t=w;t<NP;t+=NW)idx.push(t);const rows=new Float64Array(idx.length*3);idx.forEach((t,i)=>{rows[3*i]=PTS[t][0];rows[3*i+1]=PTS[t][1];rows[3*i+2]=PTS[t][2];});
    jobs.push(new Promise((res,rej)=>{const wk=new Worker(__dirname+'/grav-worker.cjs',{workerData:{...geo,...pm,gamma:1,rows,nearR:.5}});wk.on('message',m=>{idx.forEach((t,i)=>{PH.set(m.PH.subarray(i*NM,(i+1)*NM),t*NM);PE.set(m.PE.subarray(i*NE,(i+1)*NE),t*NE);});res();});wk.on('error',rej);}));}
  await Promise.all(jobs);return (Date.now()-t0)/1000;
}
function sums(g){ // complex propagator sums at gravity scale g
  const Sre=new Float64Array(NP*n),Sim=new Float64Array(NP*n),Ir=new Float64Array(NP),Ii=new Float64Array(NP);
  for(let t=0;t<NP;t++){const p=PTS[t];
    for(let m=0;m<NM;m++){const dx=p[0]-geo.MX[m],dy=p[1]-geo.MY[m],dz=p[2]-geo.MZ[m],r=Math.sqrt(dx*dx+dy*dy+dz*dz);if(r<1e-9)continue;const ph=k*r+(g&&PH?g*PH[t*NM+m]:0),f=1/(4*Math.PI*r),b=t*n+geo.MS[m];Sre[b]+=Math.cos(ph)*f;Sim[b]-=Math.sin(ph)*f;}
    let a=0,bb=0,bad=false;for(let e=0;e<NE;e++){const dx=p[0]-geo.EX[e],dy=p[1]-geo.EY[e],dz=p[2]-geo.EZ[e],r=Math.sqrt(dx*dx+dy*dy+dz*dz);if(r<.35){bad=true;break;}const ph=geo.EP[e]+k*r+(g&&PE?g*PE[t*NE+e]:0),A=geo.EA[e]/r;a+=A*Math.cos(ph);bb-=A*Math.sin(ph);}
    if(!bad){Ir[t]=a;Ii[t]=bb;}}
  T={Sre,Sim,Ir,Ii,NEAR:NEAR0};
}
// ---- solve for a selection and tunings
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

// Complex dense solve (copies A): A x = b
function csolve(Ar,Ai,br,bi,m){Ar=Ar.slice();Ai=Ai.slice();br=br.slice();bi=bi.slice();
  for(let cc=0;cc<m;cc++){let piv=cc,best=-1;for(let r=cc;r<m;r++){const v=Ar[r*m+cc]**2+Ai[r*m+cc]**2;if(v>best){best=v;piv=r;}}
    if(piv!==cc){for(let q=0;q<m;q++){let t=Ar[cc*m+q];Ar[cc*m+q]=Ar[piv*m+q];Ar[piv*m+q]=t;t=Ai[cc*m+q];Ai[cc*m+q]=Ai[piv*m+q];Ai[piv*m+q]=t;}let t=br[cc];br[cc]=br[piv];br[piv]=t;t=bi[cc];bi[cc]=bi[piv];bi[piv]=t;}
    const pr=Ar[cc*m+cc],pi=Ai[cc*m+cc],pm=pr*pr+pi*pi;
    for(let r=cc+1;r<m;r++){const xr=Ar[r*m+cc],xi=Ai[r*m+cc];if(!xr&&!xi)continue;const fr=(xr*pr+xi*pi)/pm,fi=(xi*pr-xr*pi)/pm;for(let q=cc;q<m;q++){const ur=Ar[cc*m+q],ui=Ai[cc*m+q];Ar[r*m+q]-=fr*ur-fi*ui;Ai[r*m+q]-=fr*ui+fi*ur;}br[r]-=fr*br[cc]-fi*bi[cc];bi[r]-=fr*bi[cc]+fi*br[cc];}}
  const xr=new Float64Array(m),xi=new Float64Array(m);
  for(let r=m-1;r>=0;r--){let sr=br[r],si=bi[r];for(let q=r+1;q<m;q++){sr-=Ar[r*m+q]*xr[q]-Ai[r*m+q]*xi[q];si-=Ar[r*m+q]*xi[q]+Ai[r*m+q]*xr[q];}const pr=Ar[r*m+r],pi=Ai[r*m+r],pm=pr*pr+pi*pi;xr[r]=(sr*pr+si*pi)/pm;xi[r]=(si*pr-sr*pi)/pm;}
  return [xr,xi];}
// ratio J/P and d log(J/P)/dθ_j for every selected set, from two solves (forward + adjoint)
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
// ---- tuning optimiser (gradient ascent on log ratio, finite differences, backtracking)
function tune(s,th,iters=40){ // gradient ascent with the exact gradient, run until it stops improving
  let cur=solveGrad(s,th),f=Math.log(cur.ratio),step=.02;
  for(let it=0;it<iters;it++){const g=cur.g,gn=Math.hypot(...g);if(!(gn>0))break;let moved=false;
    for(let bt=0;bt<14;bt++){const old=s.map(a=>th[a]);s.forEach((a,i)=>{th[a]=Math.min(Math.PI-1e-3,Math.max(1e-3,th[a]+step*g[i]/gn));});const nx=solveGrad(s,th),fn=Math.log(nx.ratio);
      if(fn>f+1e-7){const gain=fn-f;f=fn;cur=nx;step*=1.6;moved=true;if(gain<1e-6)it=iters;break;}s.forEach((a,i)=>th[a]=old[i]);step/=2;}
    if(!moved||step<1e-7)break;}
  return Math.exp(f);
}
// ---- greedy set moves with tunings held
function greedy(s,th,steps){
  let cur=solve(s,th).ratio;
  for(let st=0;st<steps;st++){let best=null;const inS=new Uint8Array(n);s.forEach(a=>inS[a]=1);
    for(let a=0;a<n;a++){let trial;if(inS[a])trial=s.filter(b=>b!==a);else{let bad=false;for(const b of s)if(DM[a*n+b]<1.0){bad=true;break;}if(bad)continue;trial=s.concat([a]);if(th[a]===undefined)th[a]=TH0;}
      const r=solve(trial,th);if(r.P>0&&(!best||r.ratio>best.ratio))best={ratio:r.ratio,trial,a,add:!inS[a]};}
    if(!best||best.ratio<=cur*1.002)break;s=best.trial;cur=best.ratio;
    log(`    ${best.add?'add':'remove'} ${cnt[best.a]} at ${Math.hypot(reps[best.a][0]-C[0],reps[best.a][1],reps[best.a][2]).toFixed(1)} m → ratio ×${(cur/REF).toPrecision(4)}`);}
  return s;
}
// ---- masses from a solution: Strong-Wave Law at the power that gives the target wave lag
let LAGSCALE=1,KM=1,REF=1;
function massesOf(s,th){const r=solve(s,th),lagW=r.ratio*LAGSCALE,Pt=TARGET/lagW,nn=nnOf(s);
  const m=s.map((a,i)=>KM*Pt*r.U2[i]/r.P*k/interp(k*.45*nn[i],'F'));return {m,lagW,Pt,r};}
const total=(s,m)=>s.reduce((t,a,i)=>t+cnt[a]*m[i],0);
(async()=>{
  const th=new Float64Array(n).fill(TH0);
  sums(0);
  const ev=B.evaluate(design),r0=solve(sel,th);LAGSCALE=ev.lagPerW/r0.ratio;REF=r0.ratio;
  {const nn=nnOf(sel);let mOld=0;sel.forEach((a,i)=>{mOld+=cnt[a]*TARGET/(r0.ratio*LAGSCALE)*r0.U2[i]/r0.P*k/interp(k*.45*nn[i],'oldF');});KM=ev.mass/mOld;}
  if(arg.check){sums(0);const g=solveGrad(sel,th);for(const j of [0,5,40]){const a=sel[j],o=th[a],h=1e-6;th[a]=o+h;const fp=Math.log(solve(sel,th).ratio);th[a]=o-h;const fm=Math.log(solve(sel,th).ratio);th[a]=o;log(`grad check set ${j}: exact ${g.g[j].toExponential(5)}  finite-diff ${((fp-fm)/(2*h)).toExponential(5)}`);}log(`ratio check ${g.ratio/solve(sel,th).ratio}`);process.exit(0);}
  let M=massesOf(sel,th);log(`flat start: lag/W ${M.lagW.toExponential(3)}, power ${M.Pt.toExponential(3)} W, mass ${(total(sel,M.m)/EARTH).toFixed(1)} Earths [${mins()}]`);
  if(!RESUME){tune(sel,th,TUNE);sel=greedy(sel,th,GREEDY*2);tune(sel,th,TUNE);M=massesOf(sel,th);}
  log(`γ=0 tuned/sculpted: ratio ×${(M.r.ratio/REF).toPrecision(4)}, lag/W ${M.lagW.toExponential(3)}, mass ${(total(sel,M.m)/EARTH).toFixed(1)} Earths [${mins()}]`);
  let hist=[],refreshMass=0,stepsSince=99,gamma=G0,step=STEP,prevAfter=REF;
  if(RESUME){const R=JSON.parse(fs.readFileSync(RESUME,'utf8')),idx=new Map();orbits.forEach((o,i)=>idx.set(key(o[0]),i));
    const ks=new Map();orbits.forEach((o,i)=>o.forEach(q=>ks.set(key(q),i)));
    const order=[];let p=0;for(const sz of R.setSize){order.push(ks.get(key(R.sites[p])));p+=sz;}
    sel=order;sel.forEach((a,i)=>th[a]=R.theta[i]);hist=R.hist;const last=hist[hist.length-1];
    M=massesOf(sel,th);M.m=R.massPerChamber.slice();gamma=last.gamma*1.15;step=1.15;prevAfter=last.ratio*REF;
    log(`resumed from ${RESUME} at γ=${last.gamma.toExponential(2)} (×${last.ratio.toPrecision(3)} of flat), ${sel.reduce((t,a)=>t+cnt[a],0)} chambers`);}
  while(true){
    const mt=total(sel,M.m);
    if(stepsSince>=REFRESH||!PH){const tb=await buildPhases(potentialModel(sel,M.m));refreshMass=mt;stepsSince=0;log(`  gravity phases rebuilt for this mass shape (${tb.toFixed(0)} s)`);}
    let geff=gamma*mt/refreshMass;sums(geff);
    const before=solve(sel,th).ratio;tune(sel,th,TUNE);sel=greedy(sel,th,GREEDY);let after=tune(sel,th,TUNE);
    for(let it=0;it<3;it++){const Mn=massesOf(sel,th),mn=total(sel,Mn.m);M=Mn;const g2=gamma*mn/refreshMass;if(Math.abs(g2/geff-1)<.01)break;geff=g2;sums(geff);after=tune(sel,th,TUNE);}
    M=massesOf(sel,th);const mt2=total(sel,M.m),Uc=gamma*Uat(potentialModel(sel,M.m),C);stepsSince++;
    hist.push({gamma,lagW:M.lagW,power:M.Pt,mass:mt2/EARTH,chambers:sel.reduce((t,a)=>t+cnt[a],0),Ucore:Uc,weight:Math.sqrt(1-2*Uc+2*Uc*Uc),ratio:after/REF});
    log(`== γ=${gamma.toExponential(2)}: on arrival ×${(before/REF).toPrecision(3)} → retuned ×${(after/REF).toPrecision(3)} of flat; lag/W ${M.lagW.toExponential(3)}, power ${M.Pt.toExponential(3)} W, ${sel.reduce((t,a)=>t+cnt[a],0)} chambers, mass ${(mt2/EARTH).toPrecision(4)} Earths, core U ${Uc.toExponential(2)} [${mins()}]`);
    fs.writeFileSync(`gsculpt-${TAG}.json`,JSON.stringify({hist,sites:sel.flatMap(a=>orbits[a]),theta:sel.map(a=>th[a]),setSize:sel.map(a=>cnt[a]),massPerChamber:M.m}));
    if(gamma>=1)break;
    const arrival=before/Math.max(prevAfter,1e-300);prevAfter=after;
    if(arrival>=.8)step=Math.min(step*1.5,4);else if(arrival<.4)step=Math.max(1.15,step/1.6);
    gamma=Math.min(1,gamma*step);
  }
  // accurate check: every chamber above 0.02 Earths summed exactly, then retune
  {const tb=await buildPhases(potentialModel(sel,M.m,.02,2000));refreshMass=total(sel,M.m);sums(1);
   const before=solve(sel,th).ratio;let after=tune(sel,th,2*TUNE);
   for(let it=0;it<4;it++){const Mn=massesOf(sel,th),g2=total(sel,Mn.m)/refreshMass;M=Mn;if(Math.abs(g2-1)<.01)break;sums(g2);after=tune(sel,th,TUNE);}
   M=massesOf(sel,th);const pmA=potentialModel(sel,M.m,.02,2000),Uc=Uat(pmA,C);
   log(`ACCURATE CHECK (${pmA.HG.length} chambers exact, ${tb.toFixed(0)} s): arriving ×${(before/REF).toPrecision(3)} → retuned ×${(after/REF).toPrecision(3)} of flat; lag/W ${M.lagW.toExponential(3)}, power ${M.Pt.toExponential(3)} W, mass ${(total(sel,M.m)/EARTH).toPrecision(4)} Earths, core U ${Uc.toExponential(2)}, weight alone ${Math.sqrt(1-2*Uc+2*Uc*Uc).toFixed(4)} s/s [${mins()}]`);
   fs.writeFileSync(`gsculpt-${TAG}.json`,JSON.stringify({hist,accurate:{lagW:M.lagW,power:M.Pt,mass:total(sel,M.m)/EARTH,Ucore:Uc},sites:sel.flatMap(a=>orbits[a]),theta:sel.map(a=>th[a]),setSize:sel.map(a=>cnt[a]),massPerChamber:M.m}));}
  log('done');
})();

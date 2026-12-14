// Symmetry-reduced inverse design. With mirror-symmetric lasers the solution is identical on every cube of a
// symmetric set, so the unknowns are one per set. Every candidate move is evaluated exactly.
const L=require('./well-lib.cjs');const fs=require('fs');const {k,C}=L;
const arg=Object.fromEntries(process.argv.slice(2).map(s=>s.split('=')));
const H=+(arg.h||1.4), RMAX=+(arg.rmax||40), BUDGET=+(arg.budget||1e12), LAM=+(arg.lam||0), TAG=arg.tag||('lam'+(arg.lam||0)), MODE='search';
const a0=4*Math.PI*5/k,dI=k*a0/(4*Math.PI),dd=1+dI*dI,AR=a0/dd,AI=-a0*dI/dd;
const G0r=(p,q)=>{const r=Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);return r<1e-9?null:[Math.cos(k*r)/(4*Math.PI*r),-Math.sin(k*r)/(4*Math.PI*r)];};
const key=p=>p.map(v=>Math.round(v*100)).join(',');
const perms=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]],signs=[];for(const a of [1,-1])for(const b of [1,-1])for(const c of [1,-1])signs.push([a,b,c]);
const images=p=>{const d=[p[0]-C[0],p[1]-C[1],p[2]-C[2]],m=new Map();for(const P of perms)for(const s of signs){const q=[C[0]+s[0]*d[P[0]],s[1]*d[P[1]],s[2]*d[P[2]]];m.set(key(q),q);}return [...m.values()];};
// --- mirror-symmetric lasers: union of all images of every emitter, weight 1/48 per image (duplicates merge)
const cps=L.sets.cube8.map(L.coupling),toW=(cp,p)=>cp.A.map((a,i)=>a+p[0]*cp.e[0][i]+p[1]*cp.e[1][i]+p[2]*cp.e[2][i]);
const amp=0.45/L.beam.emitters.length;
const emMap=new Map();
for(const cp of cps)for(const e of L.beam.emitters){const w=toW(cp,e.p),d=[w[0]-C[0],w[1]-C[1],w[2]-C[2]];
  for(const P of perms)for(const s of signs){const q=[C[0]+s[0]*d[P[0]],s[1]*d[P[1]],s[2]*d[P[2]]],kk=key(q)+'|'+Math.round(e.delay*1e13);const o=emMap.get(kk);if(o)o.w+=1/48;else emMap.set(kk,{p:q,delay:e.delay,w:1/48});}}
const EM=[...emMap.values()];
const INC=p=>{let re=0,im=0;for(const e of EM){const dx=p[0]-e.p[0],dy=p[1]-e.p[1],dz=p[2]-e.p[2],r=Math.sqrt(dx*dx+dy*dy+dz*dz);if(r<.35)return null;const a=amp*e.w/r,an=L.w*e.delay+k*r;re+=a*Math.cos(an);im-=a*Math.sin(an);}return [re,im];};
const log=s=>{console.log(s);fs.appendFileSync('sculpt2-'+TAG+'.log',s+'\n');};
// ===== Mass-budgeted sculpting. Every set of chambers pays the Strong-Wave Law mass for its local wave and its room.
const G=6.674e-11,c=299792458,sig=16*Math.PI*G/c**2,Ru=2.08/k,FIT=.45,XMAX=.5,alpha=Math.hypot(AR,AI);
function geom(nn){const Lr=FIT*nn,R=Math.min(Ru,.6*Lr),x=Math.min(XMAX,Lr-R),kr=k*R,J1=Math.sin(kr)/(kr*kr)-Math.cos(kr)/kr;return R*J1*J1*x*x;}
function orbitsOf(points){const seen=new Set(),out=[];for(const p of points){const kk=key(p);if(seen.has(kk))continue;const mem=images(p);mem.forEach(q=>seen.add(key(q)));out.push(mem);}return out;}
const grid=[];{const N=Math.ceil(RMAX/H);
  for(let i=-N;i<=N;i++)for(let j=-N;j<=N;j++)for(let l=-N;l<=N;l++){const d=[i*H,j*H,l*H],r=Math.hypot(...d);if(r<1.4||r>RMAX)continue;const p=[C[0]+d[0],d[1],d[2]];
    if(EM.some(e=>Math.hypot(e.p[0]-p[0],e.p[1]-p[1],e.p[2]-p[2])<1.5))continue;grid.push(p);}}
const orbits=orbitsOf(grid).filter(o=>{for(let a=0;a<o.length;a++)for(let b=a+1;b<o.length;b++)if(Math.hypot(o[a][0]-o[b][0],o[a][1]-o[b][1],o[a][2]-o[b][2])<1.0)return false;return true;});
const n=orbits.length,reps=orbits.map(o=>o[0]),cnt=orbits.map(o=>o.length);
// own-set nearest distance, and distance from a set's representative to the nearest member of another set
const self=orbits.map(o=>{let d=1e9;for(let i=1;i<o.length;i++)d=Math.min(d,Math.hypot(o[0][0]-o[i][0],o[0][1]-o[i][1],o[0][2]-o[i][2]));return d;});
function dmin(a,b){let d=1e9;const p=reps[a];for(const q of orbits[b]){const r=Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);if(r<d)d=r;}return d;}
log(`${n} candidate sets (grid ${H} m to ${RMAX} m), budget ${BUDGET} Earths; precomputing...`);
const t0=Date.now();
// reduced-solve tables (as in the earlier search)
const Sr=new Float64Array(n*n),Si=new Float64Array(n*n),conflict=new Uint8Array(n*n);
for(let a=0;a<n;a++){const p=reps[a];for(let b=0;b<n;b++){let re=0,im=0,close=false;for(const q of orbits[b]){const dx=p[0]-q[0],dy=p[1]-q[1],dz=p[2]-q[2],r=Math.sqrt(dx*dx+dy*dy+dz*dz);if(r<1e-9)continue;if(r<1.0)close=true;const f=1/(4*Math.PI*r);re+=Math.cos(k*r)*f;im-=Math.sin(k*r)*f;}Sr[a*n+b]=re;Si[a*n+b]=im;conflict[a*n+b]=close?1:0;}}
const incR=reps.map(p=>INC(p)||[0,0]);
const T=orbits.map(o=>{let re=0,im=0;for(const q of o){const g=G0r(C,q);re+=g[0];im+=g[1];}return [re,im];});
const nd=600,RR=52,hh=.02,pts=[];for(let j=0;j<nd;j++){const z=1-2*(j+.5)/nd,r=Math.sqrt(1-z*z),an=j*Math.PI*(3-Math.sqrt(5))+.7,d=[r*Math.cos(an),r*Math.sin(an),z];pts.push([C[0]+RR*d[0],RR*d[1],RR*d[2]]);pts.push([C[0]+(RR+hh)*d[0],(RR+hh)*d[1],(RR+hh)*d[2]]);}
const incP=pts.map(p=>INC(p)),Fr=new Float64Array(pts.length*n),Fi=new Float64Array(pts.length*n);
for(let b=0;b<n;b++)for(let t=0;t<pts.length;t++){let re=0,im=0;const p=pts[t];for(const q of orbits[b]){const r=Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]),f=1/(4*Math.PI*r);re+=Math.cos(k*r)*f;im-=Math.sin(k*r)*f;}Fr[t*n+b]=re;Fi[t*n+b]=im;}
const incC=INC(C);
// Lag samples: the lab's radial rule (28 Gauss nodes to 29 m) × directions in one 1/48 wedge (x ≥ y ≥ z ≥ 0 about the core).
const RL=29,NR=28,rad=(()=>{const out=[];const nn=NR;for(let i=1;i<=nn;i++){let x=Math.cos(Math.PI*(i-.25)/(nn+.5)),dp=1;for(let it=0;it<60;it++){let p0=1,p1=x;for(let j=2;j<=nn;j++){const p2=((2*j-1)*x*p1-(j-1)*p0)/j;p0=p1;p1=p2;}dp=nn*(x*p1-p0)/(x*x-1);x-=p1/dp;}out.push([(x+1)/2,1/((1-x*x)*dp*dp)]);}return out;})();
const ND=9600,wedge=[];for(let j=0;j<ND;j++){const z=1-2*(j+.5)/ND,r=Math.sqrt(1-z*z),an=j*Math.PI*(3-Math.sqrt(5))+.3,d=[r*Math.cos(an),r*Math.sin(an),z];const a=d.map(Math.abs).sort((p,q)=>q-p);if(d[0]>=d[1]&&d[1]>=d[2]&&d[2]>=0)wedge.push(d);}
const LS=[];for(const [x,wt] of rad){const r=RL*x;for(const d of wedge)LS.push({p:[C[0]+r*d[0],r*d[1],r*d[2]],w:wt*RL*r*r*4*Math.PI/wedge.length});}
const NS=LS.length,Lr=new Float64Array(NS*n),Li=new Float64Array(NS*n),incL=LS.map(q=>INC(q.p)||[0,0]),near=LS.map(()=>[]);
for(let b=0;b<n;b++)for(let t=0;t<NS;t++){let re=0,im=0;const p=LS[t].p;for(const q of orbits[b]){const r=Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);if(r<.5)near[t].push(b);const f=1/(4*Math.PI*Math.max(r,1e-6));re+=Math.cos(k*r)*f;im-=Math.sin(k*r)*f;}Lr[t*n+b]=re;Li[t*n+b]=im;}
const nearSet=near.map(l=>new Set(l));
log(`lag samples: ${NS} in one wedge`);
log(`precompute ${((Date.now()-t0)/1000).toFixed(0)} s`);
function solve(sel){
  const m=sel.length,Kr=new Float64Array(m*m),Ki=new Float64Array(m*m),br=new Float64Array(m),bi=new Float64Array(m);
  for(let i=0;i<m;i++){const a=sel[i];br[i]=incR[a][0];bi[i]=incR[a][1];for(let j=0;j<m;j++){const b=sel[j],sr=Sr[a*n+b],si=Si[a*n+b];Kr[i*m+j]=(i===j?1:0)-(AR*sr-AI*si);Ki[i*m+j]=-(AR*si+AI*sr);}}
  for(let cc=0;cc<m;cc++){let piv=cc,best=-1;for(let r=cc;r<m;r++){const v=Kr[r*m+cc]**2+Ki[r*m+cc]**2;if(v>best){best=v;piv=r;}}
    if(piv!==cc){for(let q=0;q<m;q++){let t=Kr[cc*m+q];Kr[cc*m+q]=Kr[piv*m+q];Kr[piv*m+q]=t;t=Ki[cc*m+q];Ki[cc*m+q]=Ki[piv*m+q];Ki[piv*m+q]=t;}let t=br[cc];br[cc]=br[piv];br[piv]=t;t=bi[cc];bi[cc]=bi[piv];bi[piv]=t;}
    const pr=Kr[cc*m+cc],pi=Ki[cc*m+cc],pm=pr*pr+pi*pi;
    for(let r=cc+1;r<m;r++){const xr=Kr[r*m+cc],xi=Ki[r*m+cc];if(!xr&&!xi)continue;const fr=(xr*pr+xi*pi)/pm,fi=(xi*pr-xr*pi)/pm;for(let q=cc;q<m;q++){const ur=Kr[cc*m+q],ui=Ki[cc*m+q];Kr[r*m+q]-=fr*ur-fi*ui;Ki[r*m+q]-=fr*ui+fi*ur;}br[r]-=fr*br[cc]-fi*bi[cc];bi[r]-=fr*bi[cc]+fi*br[cc];}}
  const Xr=new Float64Array(m),Xi=new Float64Array(m);
  for(let r=m-1;r>=0;r--){let sr=br[r],si=bi[r];for(let q=r+1;q<m;q++){sr-=Kr[r*m+q]*Xr[q]-Ki[r*m+q]*Xi[q];si-=Kr[r*m+q]*Xi[q]+Ki[r*m+q]*Xr[q];}const pr=Kr[r*m+r],pi=Ki[r*m+r],pm=pr*pr+pi*pi;Xr[r]=(sr*pr+si*pi)/pm;Xi[r]=(si*pr-sr*pi)/pm;}
  const Ur=new Float64Array(m),Ui=new Float64Array(m);for(let i=0;i<m;i++){Ur[i]=AR*Xr[i]-AI*Xi[i];Ui[i]=AR*Xi[i]+AI*Xr[i];}
  let cr=incC[0],ci=incC[1];for(let i=0;i<m;i++){const [tr,ti]=T[sel[i]];cr+=Ur[i]*tr-Ui[i]*ti;ci+=Ur[i]*ti+Ui[i]*tr;}
  let P=0;for(let d=0;d<nd;d++){const t0=2*d,t1=2*d+1;let ar=incP[t0][0],ai=incP[t0][1],b2=incP[t1][0],c2=incP[t1][1];
    for(let i=0;i<m;i++){const b=sel[i];ar+=Ur[i]*Fr[t0*n+b]-Ui[i]*Fi[t0*n+b];ai+=Ur[i]*Fi[t0*n+b]+Ui[i]*Fr[t0*n+b];b2+=Ur[i]*Fr[t1*n+b]-Ui[i]*Fi[t1*n+b];c2+=Ur[i]*Fi[t1*n+b]+Ui[i]*Fr[t1*n+b];}
    P+=(ai*(b2-ar)/hh-ar*(c2-ai)/hh)*RR*RR*4*Math.PI/nd;}
  const inS=new Set(sel);let lag=0;
  for(let t=0;t<NS;t++){let skip=false;for(const b of near[t])if(inS.has(b)){skip=true;break;}if(skip)continue;
    let re=incL[t][0],im=incL[t][1];for(let i=0;i<m;i++){const b=sel[i];re+=Ur[i]*Lr[t*n+b]-Ui[i]*Li[t*n+b];im+=Ur[i]*Li[t*n+b]+Ui[i]*Lr[t*n+b];}
    lag+=LS[t].w*(re*re+im*im)/Math.hypot(LS[t].p[0]-C[0],LS[t].p[1],LS[t].p[2]);}
  return {J:lag,P,X2:Array.from(Xr,(v,i)=>v*v+Xi[i]*Xi[i])};
}
// mass units: Σ count·|X|²/geom(nn) ÷ (J/P)  ∝ physical mass at a fixed core energy. Calibrated against the exact lab bill below.
function score(sel,nn){const r=solve(sel);if(!(r.P>0))return null;const ratio=r.J/r.P;let mu=0;sel.forEach((a,i)=>{mu+=cnt[a]*r.X2[i]/geom(nn[i]);});return {ratio,mu:mu/r.J,X2:r.X2};}
function nnOf(sel){return sel.map(a=>{let d=self[a];for(const b of sel)if(b!==a)d=Math.min(d,dmin(a,b));return d;});}
// calibration: one full-crystal-free design (a single set at the sparse-crystal spacing) evaluated by the exact lab bill
const L2=require('./budget-lib.cjs');
const bare=solve([]),bareRatio=bare.J/bare.P;
let calib=null;
{ // calibrate and validate against the exact lab on two designs: one set at 5.6 m, and the earlier 1-Earth design
  const idx=new Map();orbits.forEach((o,i)=>o.forEach(q=>idx.set(key(q),i)));
  let a0=0,b0=1e9;reps.forEach((p,i)=>{const d=Math.hypot(p[0]-C[0]-5.6,p[1],p[2]);if(d<b0){b0=d;a0=i;}});
  const prev=JSON.parse(fs.readFileSync('sculpt-b1-sites.json','utf8')),selP=[...new Set(prev.map(q=>idx.get(key(q))))].filter(v=>v!==undefined);
  const out=[];for(const [nm,sel] of [['one set at 5.6 m',[a0]],['earlier design',selP]]){const sc=score(sel,nnOf(sel)),ex=L2.evaluate(sel.flatMap(a=>orbits[a]));out.push({nm,sc,ex});}
  const lagScale=out[1].ex.lagPerW/out[1].sc.ratio, check=out[0].ex.lagPerW/(out[0].sc.ratio*lagScale);
  calib=(out[1].ex.mass/5.97e24)/out[1].sc.mu; const mcheck=(out[0].ex.mass/5.97e24)/(out[0].sc.mu*calib);
  log(`calibrated on the earlier design (${out[1].ex.mass/5.97e24|0} Earths). Cross-check on one set: lag proxy/exact = ${check.toFixed(3)}, mass proxy/exact = ${mcheck.toFixed(3)}`);
  globalThis.LAGSCALE=lagScale;
}
let sel=[],nn=[],cur={ratio:bareRatio,mu:1e30/1};
log(`bare lasers: ratio 1.00`);
for(let step=1;step<=300;step++){
  let best=null;const inSel=new Uint8Array(n);sel.forEach(a=>inSel[a]=1);
  for(let a=0;a<n;a++){
    let trial,tnn;
    if(inSel[a]){const i=sel.indexOf(a);trial=sel.filter(b=>b!==a);tnn=nnOf(trial);}
    else{let bad=false;for(const b of sel)if(conflict[a*n+b]){bad=true;break;}if(bad)continue;trial=sel.concat([a]);
      tnn=nn.map((d,i)=>Math.min(d,dmin(sel[i],a)));let own=self[a];for(const b of sel)own=Math.min(own,dmin(a,b));tnn.push(own);}
    const s=score(trial,tnn);if(!s)continue;const M=s.mu*calib;if(M>BUDGET)continue;
    const sc=Math.log(s.ratio)-LAM*Math.log(Math.max(M,1e-30));if(!best||sc>best.sc)best={a,trial,tnn,s,M,sc,add:!inSel[a]};}
  const curSc=Math.log(cur.ratio)-LAM*Math.log(Math.max(cur.mu*calib,1e-30));
  if(!best||best.sc<=curSc+0.002){log(`step ${step}: nothing improves within budget; stopping`);break;}
  sel=best.trial;nn=best.tnn;cur=best.s;const o=orbits[best.a],rad=Math.hypot(o[0][0]-C[0],o[0][1],o[0][2]).toFixed(1);
  log(`step ${step}: ${best.add?'add':'remove'} ${o.length} at ${rad} m → ${sel.reduce((t,a)=>t+cnt[a],0)} chambers, lag per watt ${(cur.ratio*globalThis.LAGSCALE).toExponential(3)} (today 1.209e-47), mass ≈ ${best.M.toPrecision(3)} Earths [${((Date.now()-t0)/60000).toFixed(1)} min]`);
  fs.writeFileSync('sculpt2-'+TAG+'-sites.json',JSON.stringify(sel.flatMap(a=>orbits[a])));
  if(step%10===0)fs.writeFileSync('sculpt2-'+TAG+'-step'+step+'.json',JSON.stringify(sel.flatMap(a=>orbits[a])));
}
log('done');

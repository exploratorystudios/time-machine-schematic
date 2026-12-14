// Sculpting the charged-chamber Time Stasis Chamber INSIDE its own gravity, scoring the waves only.
// Each chamber's mass is the Strong-Wave minimum (exact pure-tone strokes, fit-to-gap) at the power the design needs
// for the 0.952 wave lag. Those masses make a static potential U; waves travel as in index n = 1+2U (phase 2k∫U dl,
// analytic for heavy units with their own size, radial profile for light ones). Knobs:
//   - which symmetric sets of chambers exist (greedy add/remove, as before), and
//   - each set's tuning θ (the holding mechanism's springs/magnets set the resonance: 1/α = (k/4π)(cot θ + i), lossless).
// Gravity is switched on gradually (γ = 0 → 1 times the self-consistent potential) so the design can follow it.
// At every γ the masses are made self-consistent with the design before moving on. Weight is reported, never scored.
const {Worker}=require('worker_threads');const fs=require('fs'),os=require('os');const {makeCore}=require('./gs-core.cjs');
const L=require('./well-lib.cjs');const {k,C}=L;const B=require('./budget-lib.cjs');
const G=6.674e-11,c=299792458,EARTH=5.97e24,TARGET=1-0.952319,TH0=Math.atan(5);
const arg=Object.fromEntries(process.argv.slice(2).map(s=>s.split('=')));
const RESUME=arg.resume||'',MAXSTEPS=+(arg.maxsteps||1e9),SKIPCHECK=!!arg.skipcheck,HMIN=+(arg.hmin||.2),HCAP=+(arg.hcap||240),TUNE=+(arg.tune||600),STEP=+(arg.step||1.5),G0=+(arg.g0||1e-4),REFRESH=+(arg.refresh||1e9),TAG=arg.tag||'g',POOLD=+(arg.pool||1.5),GREEDY=+(arg.greedy||8),NW=+(arg.workers||Math.max(1,os.cpus().length-1));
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
const H=1.4,RMAX=+(arg.rmax||40),grid=[];{const N=Math.ceil(RMAX/H);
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
const nd=300,RR=Math.max(52,RMAX+12),hh=.02,FPt=[];for(let j=0;j<nd;j++){const z=1-2*(j+.5)/nd,r=Math.sqrt(1-z*z),an=j*Math.PI*(3-Math.sqrt(5))+.7,d=[r*Math.cos(an),r*Math.sin(an),z];FPt.push([C[0]+RR*d[0],RR*d[1],RR*d[2]]);FPt.push([C[0]+(RR+hh)*d[0],(RR+hh)*d[1],(RR+hh)*d[2]]);}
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
const NM=MX.length,NE=EM.length;
const NEAR0=PTS.map(p=>{const s=new Set();for(let m=0;m<NM;m++){const r=Math.hypot(p[0]-MX[m],p[1]-MY[m],p[2]-MZ[m]);if(r>1e-9&&r<.5)s.add(MS[m]);}return s;});
const SAB=len=>new SharedArrayBuffer(len*8),shared={Sre:SAB(NP*n),Sim:SAB(NP*n),Ir:SAB(NP),Ii:SAB(NP)};
const T={Sre:new Float64Array(shared.Sre),Sim:new Float64Array(shared.Sim),Ir:new Float64Array(shared.Ir),Ii:new Float64Array(shared.Ii),NEAR:NEAR0};
const {solve,solveGrad}=makeCore({k,n,T,NS,oL,oF,oC,nd,RR,hh,LS});
const PTSF=new Float64Array(NP*3);PTS.forEach((p,i)=>{PTSF[3*i]=p[0];PTSF[3*i+1]=p[1];PTSF[3*i+2]=p[2];});
const pool=[];let msgId=0;const waiting=new Map();
for(let w=0;w<NW;w++){const myRows=[];for(let t=w;t<NP;t+=NW)myRows.push(t);
  const wk=new Worker(__dirname+'/gs-pool-worker.cjs',{workerData:{...geo,PTS:PTSF,myRows:Int32Array.from(myRows),shared,NS,oL,oF,oC,nd,RR,hh,
    LSw:Float64Array.from(LS,s=>s.w),LSr:Float64Array.from(LS,s=>s.r),NEARL:NEAR0.map(s=>[...s])}});
  wk.on('message',m=>{const f=waiting.get(m.id);waiting.delete(m.id);f(m);});wk.on('error',e=>{console.error(e);process.exit(1);});pool.push(wk);}
const ask=(wk,msg)=>new Promise(res=>{const id=++msgId;waiting.set(id,res);wk.postMessage({...msg,id});});
let PH=false;
async function buildPhases(pm){const t0=Date.now();await Promise.all(pool.map(wk=>ask(wk,{type:'phases',pm})));PH=true;return (Date.now()-t0)/1000;}
async function sums(g){await Promise.all(pool.map(wk=>ask(wk,{type:'sums',g})));}
// ---- solve for a selection and tunings

// Complex dense solve (copies A): A x = b
// ratio J/P and d log(J/P)/dθ_j for every selected set, from two solves (forward + adjoint)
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
async function greedy(s,th,steps){
  let cur=solve(s,th).ratio;
  for(let st=0;st<steps;st++){const inS=new Uint8Array(n);s.forEach(a=>inS[a]=1);const cands=[];
    for(let a=0;a<n;a++){if(!inS[a]){let bad=false;for(const b of s)if(DM[a*n+b]<1.0){bad=true;break;}if(bad)continue;if(th[a]===undefined)th[a]=TH0;}cands.push(a);}
    const chunks=pool.map(()=>[]);cands.forEach((a,i)=>chunks[i%pool.length].push(a));
    const res=await Promise.all(pool.map((wk,i)=>chunks[i].length?ask(wk,{type:'eval',sel:Int32Array.from(s),th,cands:chunks[i]}):{best:null}));
    let best=null;for(const r of res)if(r.best&&(!best||r.best.ratio>best.ratio))best=r.best;
    if(!best||best.ratio<=cur*1.002)break;const add=!inS[best.a];s=add?s.concat([best.a]):s.filter(b=>b!==best.a);cur=best.ratio;
    log(`    ${add?'add':'remove'} ${cnt[best.a]} at ${Math.hypot(reps[best.a][0]-C[0],reps[best.a][1],reps[best.a][2]).toFixed(1)} m → ratio ×${(cur/REF).toPrecision(4)}`);}
  return s;
}
// ---- masses from a solution: Strong-Wave Law at the power that gives the target wave lag
let LAGSCALE=1,KM=1,REF=1;
function massesOf(s,th){const r=solve(s,th),lagW=r.ratio*LAGSCALE,Pt=TARGET/lagW,nn=nnOf(s);
  const m=s.map((a,i)=>KM*Pt*r.U2[i]/r.P*k/interp(k*.45*nn[i],'F'));return {m,lagW,Pt,r};}
const total=(s,m)=>s.reduce((t,a,i)=>t+cnt[a]*m[i],0);
(async()=>{
  const th=new Float64Array(n).fill(TH0);
  await sums(0);
  const ev=B.evaluate(design),r0=solve(sel,th);LAGSCALE=ev.lagPerW/r0.ratio;REF=r0.ratio;
  {const nn=nnOf(sel);let mOld=0;sel.forEach((a,i)=>{mOld+=cnt[a]*TARGET/(r0.ratio*LAGSCALE)*r0.U2[i]/r0.P*k/interp(k*.45*nn[i],'oldF');});KM=ev.mass/mOld;}
  if(arg.export){const out={k,w:L.w,C,amp,TH0,TARGET,REF,LAGSCALE,KM,G,c,EARTH,
      EM:EM.map(e=>[e.p[0],e.p[1],e.p[2],amp*e.w,L.w*e.delay]),LS:LS.map(s=>[s.p[0],s.p[1],s.p[2],s.w,s.r]),FP:FPt,nd,RR,hh,
      stroke:tab.map(r=>[r.kL,r.F,r.oldF]),design,allReps:allOrb.map(o=>o[0]),allCounts:allOrb.map(o=>o.length),poolReps:reps,sel:sel.map(a=>key(reps[a])),
      flatRatio:r0.ratio};
    fs.writeFileSync(arg.export,JSON.stringify(out));log('exported '+arg.export);process.exit(0);}
  if(arg.check){await sums(0);const g=solveGrad(sel,th);for(const j of [0,5,40]){const a=sel[j],o=th[a],h=1e-6;th[a]=o+h;const fp=Math.log(solve(sel,th).ratio);th[a]=o-h;const fm=Math.log(solve(sel,th).ratio);th[a]=o;log(`grad check set ${j}: exact ${g.g[j].toExponential(5)}  finite-diff ${((fp-fm)/(2*h)).toExponential(5)}`);}log(`ratio check ${g.ratio/solve(sel,th).ratio}`);process.exit(0);}
  let M=massesOf(sel,th);log(`flat start: lag/W ${M.lagW.toExponential(3)}, power ${M.Pt.toExponential(3)} W, mass ${(total(sel,M.m)/EARTH).toFixed(1)} Earths [${mins()}]`);
  if(!RESUME){tune(sel,th,TUNE);sel=await greedy(sel,th,GREEDY*2);tune(sel,th,TUNE);M=massesOf(sel,th);}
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
    let geff=gamma*mt/refreshMass;await sums(geff);
    if(arg.probe){const r=solve(sel,th);log(`PROBE gamma ${gamma} geff ${geff} before ${(r.ratio/REF).toPrecision(12)} J ${r.J.toPrecision(12)} P ${r.P.toPrecision(12)}`);process.exit(0);}
    const before=solve(sel,th).ratio;tune(sel,th,TUNE);sel=await greedy(sel,th,GREEDY);let after=tune(sel,th,TUNE);
    for(let it=0;it<3;it++){const Mn=massesOf(sel,th),mn=total(sel,Mn.m);M=Mn;const g2=gamma*mn/refreshMass;if(Math.abs(g2/geff-1)<.01)break;geff=g2;await sums(geff);after=tune(sel,th,TUNE);}
    M=massesOf(sel,th);const mt2=total(sel,M.m),Uc=gamma*Uat(potentialModel(sel,M.m),C);stepsSince++;
    hist.push({gamma,lagW:M.lagW,power:M.Pt,mass:mt2/EARTH,chambers:sel.reduce((t,a)=>t+cnt[a],0),Ucore:Uc,weight:Math.sqrt(1-2*Uc+2*Uc*Uc),ratio:after/REF});
    log(`== γ=${gamma.toExponential(2)}: on arrival ×${(before/REF).toPrecision(3)} → retuned ×${(after/REF).toPrecision(3)} of flat; lag/W ${M.lagW.toExponential(3)}, power ${M.Pt.toExponential(3)} W, ${sel.reduce((t,a)=>t+cnt[a],0)} chambers, mass ${(mt2/EARTH).toPrecision(4)} Earths, core U ${Uc.toExponential(2)} [${mins()}]`);
    fs.writeFileSync(`gsculpt-${TAG}.json`,JSON.stringify({hist,sites:sel.flatMap(a=>orbits[a]),theta:sel.map(a=>th[a]),setSize:sel.map(a=>cnt[a]),massPerChamber:M.m}));
    if(gamma>=1||hist.length>=MAXSTEPS)break;
    const arrival=before/Math.max(prevAfter,1e-300);prevAfter=after;
    if(arrival>=.8)step=Math.min(step*1.5,4);else if(arrival<.4)step=Math.max(1.15,step/1.6);
    gamma=Math.min(1,gamma*step);
  }
  // accurate check: every chamber above 0.02 Earths summed exactly, then retune
  if(!SKIPCHECK){const tb=await buildPhases(potentialModel(sel,M.m,.02,2000));refreshMass=total(sel,M.m);await sums(1);
   const before=solve(sel,th).ratio;let after=tune(sel,th,2*TUNE);
   for(let it=0;it<4;it++){const Mn=massesOf(sel,th),g2=total(sel,Mn.m)/refreshMass;M=Mn;if(Math.abs(g2-1)<.01)break;await sums(g2);after=tune(sel,th,TUNE);}
   M=massesOf(sel,th);const pmA=potentialModel(sel,M.m,.02,2000),Uc=Uat(pmA,C);
   log(`ACCURATE CHECK (${pmA.HG.length} chambers exact, ${tb.toFixed(0)} s): arriving ×${(before/REF).toPrecision(3)} → retuned ×${(after/REF).toPrecision(3)} of flat; lag/W ${M.lagW.toExponential(3)}, power ${M.Pt.toExponential(3)} W, mass ${(total(sel,M.m)/EARTH).toPrecision(4)} Earths, core U ${Uc.toExponential(2)}, weight alone ${Math.sqrt(1-2*Uc+2*Uc*Uc).toFixed(4)} s/s [${mins()}]`);
   fs.writeFileSync(`gsculpt-${TAG}.json`,JSON.stringify({hist,accurate:{lagW:M.lagW,power:M.Pt,mass:total(sel,M.m)/EARTH,Ucore:Uc},sites:sel.flatMap(a=>orbits[a]),theta:sel.map(a=>th[a]),setSize:sel.map(a=>cnt[a]),massPerChamber:M.m}));}
  log('done');process.exit(0);
})();

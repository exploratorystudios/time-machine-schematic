// Weight and waves together. The chambers' masses make a static potential U (Newtonian, summed). In it,
// (1) the being's clock runs at N = √(1−2U+2U²) (first post-Newtonian lapse), and
// (2) temporal waves travel as in a medium of index n = 1+2U: every path picks up an extra phase k·2∫U dl.
// The wave solve is the same symmetry-reduced Foldy–Lax solve as the sculpting search, with that extra phase
// on every propagator (lasers→units, unit→unit, units→samples, →far sphere). Masses scale with power (Strong-Wave
// Law: m ∝ ψ² ∝ P), so running at a fraction p of the flat-space power scales U, and every extra phase, by p.
const L=require('./well-lib.cjs');const fs=require('fs');const {k,C}=L;const B=require('./budget-lib.cjs');
const G=6.674e-11,c=299792458,EARTH=5.97e24;
const FILE=process.argv[2]||'charged-chamber-sites.json',MASSFIX=process.argv[3]!=='old';
const sites=JSON.parse(fs.readFileSync(FILE,'utf8'));
// ---- flat-space evaluation and per-unit masses
const ev=B.evaluate(sites);const {SX,SY,SZ}=globalThis.LAST;const n0=ev.n;
const tab=JSON.parse(fs.readFileSync('stroke-table.json','utf8')).filter(r=>r.F);{let mx=0;for(const r of tab){mx=Math.max(mx,r.F);r.F=mx;}} // a bigger room can always hold the smaller unit
const interp=(x,key)=>{if(x<=tab[0].kL)return tab[0][key];for(let i=1;i<tab.length;i++)if(x<=tab[i].kL){const a=tab[i-1],b=tab[i],t=(Math.log(x)-Math.log(a.kL))/(Math.log(b.kL)-Math.log(a.kL));return Math.exp(Math.log(a[key])*(1-t)+Math.log(b[key])*t);}return tab[tab.length-1][key];};
const dnn=new Float64Array(n0).fill(1e9);for(let i=0;i<n0;i++)for(let j=i+1;j<n0;j++){const r=Math.hypot(SX[i]-SX[j],SY[i]-SY[j],SZ[i]-SZ[j]);if(r<dnn[i])dnn[i]=r;if(r<dnn[j])dnn[j]=r;}
const mass=Float64Array.from(ev.per,(m,j)=>{if(!MASSFIX)return m;const kL=k*.45*dnn[j];return m*interp(kL,'oldF')/interp(kL,'F');});
let Mt=0,Min=0;for(let j=0;j<n0;j++){Mt+=mass[j];if(Math.hypot(SX[j]-C[0],SY[j],SZ[j])<11)Min+=mass[j];}
console.log(`${FILE}: ${n0} chambers; flat lag/W ${ev.lagPerW.toExponential(3)}, power for 0.952 ${ev.power.toExponential(3)} W`);
console.log(`mass at that power: old stroke model ${(ev.mass/EARTH).toFixed(1)} Earths → exact pure-tone strokes ${(Mt/EARTH).toFixed(1)} Earths (inner 11 m: ${(Min/EARTH).toFixed(1)})`);
// ---- potential: heavy units explicit, light ones as a spherical profile
const heavy=[],lightR=[],lightM=[];for(let j=0;j<n0;j++){const r=Math.hypot(SX[j]-C[0],SY[j],SZ[j]),gm=G*mass[j]/c**2;if(mass[j]>0.05*EARTH)heavy.push([SX[j],SY[j],SZ[j],gm]);else{lightR.push(r);lightM.push(gm);}}
const NRB=400,RB=80,encl=new Float64Array(NRB+1),outer=new Float64Array(NRB+1);
for(let i=0;i<lightR.length;i++){const b=Math.min(NRB,Math.floor(lightR[i]/RB*NRB));encl[b]+=lightM[i];outer[b]+=lightM[i]/Math.max(lightR[i],1e-3);}
for(let b=1;b<=NRB;b++)encl[b]+=encl[b-1];for(let b=NRB-1;b>=0;b--)outer[b]+=outer[b+1];
const Ulight=r=>{const b=Math.min(NRB,Math.floor(r/RB*NRB));return (b>0?encl[b-1]:0)/Math.max(r,.3)+(b<NRB?outer[b+1]:0)+((encl[b]-(b>0?encl[b-1]:0))/Math.max(r,.3));};
const soft=.3;
function U(p){let u=Ulight(Math.hypot(p[0]-C[0],p[1],p[2]));for(const h of heavy){u+=h[3]/Math.max(soft,Math.hypot(p[0]-h[0],p[1]-h[1],p[2]-h[2]));}return u;}
const GLX=[-.9602898565,-.7966664774,-.5255324099,-.1834346425,.1834346425,.5255324099,.7966664774,.9602898565],GLW=[.1012285363,.2223810345,.3137066459,.3626837834,.3626837834,.3137066459,.2223810345,.1012285363];
function lineU(a,b){ // ∫U dl from a to b
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],Ls=Math.hypot(dx,dy,dz);if(Ls<1e-9)return 0;const ex=dx/Ls,ey=dy/Ls,ez=dz/Ls;let s=0;
  for(const h of heavy){const ax=a[0]-h[0],ay=a[1]-h[1],az=a[2]-h[2],sa=ax*ex+ay*ey+az*ez,d2=ax*ax+ay*ay+az*az-sa*sa,dp=Math.sqrt(Math.max(d2,soft*soft));s+=h[3]*(Math.asinh((sa+Ls)/dp)-Math.asinh(sa/dp));}
  let l=0;for(let q=0;q<8;q++){const t=(GLX[q]+1)/2;l+=GLW[q]*Ulight(Math.hypot(a[0]+t*dx-C[0],a[1]+t*dy,a[2]+t*dz));}return s+l*Ls/2;
}
const Uc=U(C),lapse=u=>Math.sqrt(1-2*u+2*u*u);
console.log(`potential at the core U = ${Uc.toFixed(4)} (heavy units ${heavy.length}); weight alone: lapse ${lapse(Uc).toFixed(4)} s/s (1PN; plain √(1−2U) would say ${Math.sqrt(1-2*Uc).toFixed(4)})`);
// ---- reduced solver (as mass-sculpt2), restricted to the design's own sets, with gravity phases
const a0=4*Math.PI*5/k,dI=k*a0/(4*Math.PI),dd=1+dI*dI,AR=a0/dd,AI=-a0*dI/dd;
const key=p=>p.map(v=>Math.round(v*100)).join(',');
const perms=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]],signs=[];for(const a of [1,-1])for(const b of [1,-1])for(const cc of [1,-1])signs.push([a,b,cc]);
const images=p=>{const d=[p[0]-C[0],p[1]-C[1],p[2]-C[2]],m=new Map();for(const P of perms)for(const s of signs){const q=[C[0]+s[0]*d[P[0]],s[1]*d[P[1]],s[2]*d[P[2]]];m.set(key(q),q);}return [...m.values()];};
const cps=L.sets.cube8.map(L.coupling),toW=(cp,p)=>cp.A.map((a,i)=>a+p[0]*cp.e[0][i]+p[1]*cp.e[1][i]+p[2]*cp.e[2][i]);
const amp=0.45/L.beam.emitters.length;const emMap=new Map();
for(const cp of cps)for(const e of L.beam.emitters){const w=toW(cp,e.p),d=[w[0]-C[0],w[1]-C[1],w[2]-C[2]];
  for(const P of perms)for(const s of signs){const q=[C[0]+s[0]*d[P[0]],s[1]*d[P[1]],s[2]*d[P[2]]],kk=key(q)+'|'+Math.round(e.delay*1e13);const o=emMap.get(kk);if(o)o.w+=1/48;else emMap.set(kk,{p:q,delay:e.delay,w:1/48});}}
const EM=[...emMap.values()];
const seen=new Set(),orbits=[];for(const p of sites){const kk=key(p);if(seen.has(kk))continue;const mem=images(p);mem.forEach(q=>seen.add(key(q)));orbits.push(mem);}
const n=orbits.length,reps=orbits.map(o=>o[0]);
console.log(`${EM.length} emitter points, ${n} symmetric sets; precomputing gravity phases...`);let t0=Date.now();
// Φ = 2k∫U dl for each needed path, at full mass (p=1). Stored with the geometric propagator.
function prop(p,q){const r=Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);return {r,ph:2*k*lineU(p,q)};}
const SR=[],incRep=[];
for(let a=0;a<n;a++){const row=[];for(let b=0;b<n;b++){const l=[];for(const q of orbits[b]){const t=prop(reps[a],q);if(t.r>1e-9)l.push([t.r,t.ph]);}row.push(l);}SR.push(row);}
console.log(`  unit↔unit ${((Date.now()-t0)/1000).toFixed(0)} s`);
function incList(p){const l=[];for(const e of EM){const r=Math.hypot(p[0]-e.p[0],p[1]-e.p[1],p[2]-e.p[2]);if(r<.35)return null;l.push([amp*e.w/r,L.w*e.delay+k*r,2*k*lineU(e.p,p),r]);}return l;}
for(let a=0;a<n;a++)incRep.push(incList(reps[a]));
const incCore=incList(C);console.log(`  lasers→units ${((Date.now()-t0)/1000).toFixed(0)} s`);
const nd=300,RR=52,hh=.02,pts=[];for(let j=0;j<nd;j++){const z=1-2*(j+.5)/nd,r=Math.sqrt(1-z*z),an=j*Math.PI*(3-Math.sqrt(5))+.7,d=[r*Math.cos(an),r*Math.sin(an),z];pts.push([C[0]+RR*d[0],RR*d[1],RR*d[2]]);pts.push([C[0]+(RR+hh)*d[0],(RR+hh)*d[1],(RR+hh)*d[2]]);}
const incP=pts.map(incList),FP=pts.map(p=>orbits.map(o=>o.map(q=>{const t=prop(p,q);return [t.r,t.ph];})));
console.log(`  far sphere ${((Date.now()-t0)/1000).toFixed(0)} s`);
const RL=29,NR=28,rad=(()=>{const out=[];const nn=NR;for(let i=1;i<=nn;i++){let x=Math.cos(Math.PI*(i-.25)/(nn+.5)),dp=1;for(let it=0;it<60;it++){let p0=1,p1=x;for(let j=2;j<=nn;j++){const p2=((2*j-1)*x*p1-(j-1)*p0)/j;p0=p1;p1=p2;}dp=nn*(x*p1-p0)/(x*x-1);x-=p1/dp;}out.push([(x+1)/2,1/((1-x*x)*dp*dp)]);}return out;})();
const ND=+(process.env.ND||2400),wedge=[];for(let j=0;j<ND;j++){const z=1-2*(j+.5)/ND,r=Math.sqrt(1-z*z),an=j*Math.PI*(3-Math.sqrt(5))+.3,d=[r*Math.cos(an),r*Math.sin(an),z];if(d[0]>=d[1]&&d[1]>=d[2]&&d[2]>=0)wedge.push(d);}
const LS=[];for(const [x,wt] of rad){const r=RL*x;for(const d of wedge){const p=[C[0]+r*d[0],r*d[1],r*d[2]];if(orbits.some(o=>o.some(q=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])<.5)))continue;LS.push({p,w:wt*RL*r*r*4*Math.PI/wedge.length,r,U:U(p)});}}
const incL=LS.map(s=>incList(s.p)),FL=LS.map(s=>orbits.map(o=>o.map(q=>{const t=prop(s.p,q);return [t.r,t.ph];})));
console.log(`  ${LS.length} lag samples ${((Date.now()-t0)/1000).toFixed(0)} s`);
// ---- solve at gravity scale g (0 = flat space)
let U0=0; // uniform retune: the builders rescale everything for a uniform potential U0 (equivalence principle), leaving only its variation
function field(list,g){let re=0,im=0;if(!list)return [0,0];for(const [a,an,ph,r] of list){const t=an+g*(ph-2*k*U0*r);re+=a*Math.cos(t);im-=a*Math.sin(t);}return [re,im];}
function gsum(l,g){let re=0,im=0;for(const [r,ph] of l){const t=k*r+g*(ph-2*k*U0*r),f=1/(4*Math.PI*r);re+=Math.cos(t)*f;im-=Math.sin(t)*f;}return [re,im];}
function solveG(g,Ucore){
  const m=n,Kr=new Float64Array(m*m),Ki=new Float64Array(m*m),br=new Float64Array(m),bi=new Float64Array(m);
  for(let i=0;i<m;i++){const f=field(incRep[i],g);br[i]=f[0];bi[i]=f[1];for(let j=0;j<m;j++){const [sr,si]=gsum(SR[i][j],g);Kr[i*m+j]=(i===j?1:0)-(AR*sr-AI*si);Ki[i*m+j]=-(AR*si+AI*sr);}}
  for(let cc=0;cc<m;cc++){let piv=cc,best=-1;for(let r=cc;r<m;r++){const v=Kr[r*m+cc]**2+Ki[r*m+cc]**2;if(v>best){best=v;piv=r;}}
    if(piv!==cc){for(let q=0;q<m;q++){let t=Kr[cc*m+q];Kr[cc*m+q]=Kr[piv*m+q];Kr[piv*m+q]=t;t=Ki[cc*m+q];Ki[cc*m+q]=Ki[piv*m+q];Ki[piv*m+q]=t;}let t=br[cc];br[cc]=br[piv];br[piv]=t;t=bi[cc];bi[cc]=bi[piv];bi[piv]=t;}
    const pr=Kr[cc*m+cc],pi=Ki[cc*m+cc],pm=pr*pr+pi*pi;
    for(let r=cc+1;r<m;r++){const xr=Kr[r*m+cc],xi=Ki[r*m+cc];const fr=(xr*pr+xi*pi)/pm,fi=(xi*pr-xr*pi)/pm;for(let q=cc;q<m;q++){const ur=Kr[cc*m+q],ui=Ki[cc*m+q];Kr[r*m+q]-=fr*ur-fi*ui;Ki[r*m+q]-=fr*ui+fi*ur;}br[r]-=fr*br[cc]-fi*bi[cc];bi[r]-=fr*bi[cc]+fi*br[cc];}}
  const Xr=new Float64Array(m),Xi=new Float64Array(m);
  for(let r=m-1;r>=0;r--){let sr=br[r],si=bi[r];for(let q=r+1;q<m;q++){sr-=Kr[r*m+q]*Xr[q]-Ki[r*m+q]*Xi[q];si-=Kr[r*m+q]*Xi[q]+Ki[r*m+q]*Xr[q];}const pr=Kr[r*m+r],pi=Ki[r*m+r],pm=pr*pr+pi*pi;Xr[r]=(sr*pr+si*pi)/pm;Xi[r]=(si*pr-sr*pi)/pm;}
  const Ur=Array.from(Xr,(v,i)=>AR*v-AI*Xi[i]),Ui=Array.from(Xr,(v,i)=>AR*Xi[i]+AI*v);
  const at=(inc,F)=>{let [re,im]=inc;for(let b=0;b<m;b++){const [gr,gi]=gsum(F[b],g);re+=Ur[b]*gr-Ui[b]*gi;im+=Ur[b]*gi+Ui[b]*gr;}return [re,im];};
  let P=0;for(let d=0;d<nd;d++){const A=at(field(incP[2*d],g),FP[2*d]),Bv=at(field(incP[2*d+1],g),FP[2*d+1]);P+=(A[1]*(Bv[0]-A[0])/hh-A[0]*(Bv[1]-A[1])/hh)*RR*RR*4*Math.PI/nd;}
  // lag integral: |ψ|²/r, with local energy blueshifted by (N_core... ) relative to where the lasers sit: weight (N_L/N)² folded as 1/N(x)²·N_L²
  let J=0,Jb=0;for(let t=0;t<LS.length;t++){const v=at(field(incL[t],g),FL[t]),e=(v[0]**2+v[1]**2)*LS[t].w/LS[t].r;J+=e;Jb+=e/lapse(g*LS[t].U)**2;}
  return {J,Jb,P};
}
const UL=EM.reduce((t,e)=>t+U(e.p)*e.w,0)/EM.reduce((t,e)=>t+e.w,0);
console.log(`potential at the lasers U = ${UL.toFixed(4)}`);
const flat=solveG(0),scale=ev.lagPerW/(flat.J/flat.P);
console.log(`flat check: reduced-solve lag/W ${(flat.J/flat.P*scale).toExponential(3)} (calibrated to the lab's ${ev.lagPerW.toExponential(3)})`);
if(process.env.COMP){for(const p of process.env.PS.split(',').map(Number))for(const u of process.env.COMP.split(',').map(Number)){U0=u;const r=solveG(p),lagW=r.J/r.P*scale;console.log(`power ×${p}, uniform retune U0=${u}: lag/W ${lagW.toExponential(3)} (×${(lagW/ev.lagPerW).toPrecision(3)} of flat)`);}process.exit(0);}
const out=[];
for(const p of (process.env.PS||'1,0.5,0.3,0.2,0.15,0.1,0.05,0.02,0.01,0.001').split(',').map(Number)){
  const r=solveG(p),Pw=ev.power*p,uc=p*Uc,ul=p*UL;
  const lagW=r.J/r.P*scale, lagWb=r.Jb/r.P*scale*lapse(ul)**2, D=lagWb*Pw;
  const both=lapse(uc)*(1-D);
  out.push({p,Pw,mass:Mt*p/EARTH,Uc:uc,weight:lapse(uc),lagW,lagWb,D,both});
  console.log(`power ×${p} (${Pw.toExponential(2)} W, ${(Mt*p/EARTH).toPrecision(3)} Earths): weight ${lapse(uc).toFixed(4)}; waves in the chambers' gravity: lag/W ${lagW.toExponential(3)} (flat ${ev.lagPerW.toExponential(3)}, ×${(lagW/ev.lagPerW).toPrecision(3)}), with blueshift ${lagWb.toExponential(3)}; wave lag ${D.toExponential(3)}; BOTH ${both.toFixed(4)} s/s`);
}
fs.writeFileSync('gravity-'+FILE.replace('.json','')+'.json',JSON.stringify(out));

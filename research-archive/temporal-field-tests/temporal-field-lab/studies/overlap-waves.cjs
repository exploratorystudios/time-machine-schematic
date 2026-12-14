// Temporal waves from the base chamber's magnetic-field overlap, using the lab's own model.
const fs=require('fs'),vm=require('vm');
const lab=__dirname+'/../';
const ctx={console,Math,Map,Set,Array,Object,JSON,Number,Float64Array};vm.createContext(ctx);
vm.runInContext(fs.readFileSync(lab+'model.js','utf8')+'\n'+fs.readFileSync(lab+'temporal-sources.js','utf8')+'\nthis.L=fieldLab;this.T=temporalSources;',ctx);
const {L,T}=ctx, G=6.6743e-11, c=299792458;
const tesla=+(process.argv[2]||1);
const cfg=L.configuration(1,0), spin=T.defaultSpin();
console.log('chamber period',cfg.period,'s; magnet spin',spin,'Hz; tesla',tesla);
const span=50, N=20000, dt=span/N;
const rows=[];
for(let k=0;k<N;k++){const t=k*dt, set=T.build(cfg,null,t,spin,tesla);
  // energy-weighted second moments of the overlap (lab convention: each pair's energy at its midpoint)
  const Q=[[0,0,0],[0,0,0],[0,0,0]];let E=0,D=[0,0,0];
  for(const p of set.pairs){E+=p.energy;for(let i=0;i<3;i++){D[i]+=p.energy*p.mid[i];for(let j=0;j<3;j++)Q[i][j]+=p.energy*p.mid[i]*p.mid[j];}}
  rows.push({t,E,D,Q,self:set.selfEnergy,pairs:set.pairs.map(p=>({e:p.energy,m:p.mid}))});}
const Es=rows.map(r=>r.E),Emin=Math.min(...Es),Emax=Math.max(...Es),Emean=Es.reduce((a,b)=>a+b)/N;
console.log('self field energy',rows[0].self.toExponential(3),'J (constant)');
console.log('overlap energy: mean',Emean.toExponential(3),'J, min',Emin.toExponential(3),'max',Emax.toExponential(3),'swing ±',((Emax-Emin)/2).toExponential(3),'J');
// dominant frequency of overlap energy swing
let best=[0,0];for(let f=0.05;f<=20;f+=0.01){let re=0,im=0;for(const r of rows){re+=(r.E-Emean)*Math.cos(2*Math.PI*f*r.t);im+=(r.E-Emean)*Math.sin(2*Math.PI*f*r.t);}const a=2*Math.hypot(re,im)/N;if(a>best[1])best=[f,a];}
console.log('strongest overlap-energy line',best[0].toFixed(2),'Hz, amplitude',best[1].toExponential(3),'J');
// 1) the clock-rate swing (temporal drag) near the chamber, lab formula 2G E/(c^4 d), retarded
for(const R of [1,2,5,10,100]){let lo=1e9,hi=-1e9;const x=[R,0.3*R,0.2*R];
  for(let k=0;k<N;k+=4){const r=rows[k];let s=0;for(const p of r.pairs){const d=Math.max(Math.hypot(x[0]-p.m[0],x[1]-p.m[1],x[2]-p.m[2]),0.05);s+=2*G*p.e/(c**4*d);}lo=Math.min(lo,s);hi=Math.max(hi,s);}
  console.log(`  overlap temporal drag at ${R} m: swings ±${((hi-lo)/2).toExponential(3)} s/s  (±${((hi-lo)/2*3600).toExponential(3)} s per hour)`);}
// 2) far away: the swing leaves at light speed. Breathing (monopole) part:
console.log('far monopole swing (overlap alone):  δD·r = 2GΔE/c⁴ =',(2*G*(Emax-Emin)/2/c**4).toExponential(3),'m  → at 1 km',(2*G*(Emax-Emin)/2/c**4/1e3).toExponential(3));
// 3) squeeze part: reduced quadrupole of the overlap energy, third derivative, radiated power and amplitude
const Qr=rows.map(r=>{const tr=(r.Q[0][0]+r.Q[1][1]+r.Q[2][2])/3;return r.Q.map((row,i)=>row.map((v,j)=>(v-(i===j?tr:0))/c**2));});
let P=0,h2max=0;for(let k=3;k<N-3;k++){let s=0,s2=0;for(let i=0;i<3;i++)for(let j=0;j<3;j++){const d3=(Qr[k+2][i][j]-2*Qr[k+1][i][j]+2*Qr[k-1][i][j]-Qr[k-2][i][j])/(2*dt**3);const d2=(Qr[k+1][i][j]-2*Qr[k][i][j]+Qr[k-1][i][j])/dt**2;s+=d3*d3;s2=Math.max(s2,Math.abs(d2));}P+=s;h2max=Math.max(h2max,s2);}
P*=G/(5*c**5)/(N-6);
console.log('squeeze-wave power from overlap',P.toExponential(3),'W; squeeze strength h·r ≈ 2G·Q̈/c⁴ =',(2*G*h2max/c**4).toExponential(3),'m');
// compare: the chamber's own moving masses (spheres + magnets), same formula
const mq=[];for(let k=0;k<N;k++){const b=L.chamberLocal(rows[k].t,5);const Q=[[0,0,0],[0,0,0],[0,0,0]];for(const x of b){const m=x.share*5050000;for(let i=0;i<3;i++)for(let j=0;j<3;j++)Q[i][j]+=m*x.p[i]*x.p[j];}const tr=(Q[0][0]+Q[1][1]+Q[2][2])/3;mq.push(Q.map((row,i)=>row.map((v,j)=>v-(i===j?tr:0))));}
let Pm=0;for(let k=3;k<N-3;k++){let s=0;for(let i=0;i<3;i++)for(let j=0;j<3;j++){const d3=(mq[k+2][i][j]-2*mq[k+1][i][j]+2*mq[k-1][i][j]-mq[k-2][i][j])/(2*dt**3);s+=d3*d3;}Pm+=s;}Pm*=G/(5*c**5)/(N-6);
console.log('squeeze-wave power from the moving spheres and magnets themselves',Pm.toExponential(3),'W');

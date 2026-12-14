// Persistent worker for grav-sculpt-par.cjs. It owns a fixed set of field-point rows (its gravity phases stay in its own
// memory), fills its rows of the shared propagator tables, and evaluates candidate designs on the shared tables.
const {parentPort,workerData:W}=require('worker_threads');
const {makeCore}=require('./gs-core.cjs');
const {k,C,n,MX,MY,MZ,MS,EX,EY,EZ,EA,EP,PTS,myRows,shared,NS,oL,oF,oC,nd,RR,hh,LSw,LSr,NEARL}=W;
const NM=MX.length,NE=EX.length;
const T={Sre:new Float64Array(shared.Sre),Sim:new Float64Array(shared.Sim),Ir:new Float64Array(shared.Ir),Ii:new Float64Array(shared.Ii),NEAR:NEARL.map(l=>new Set(l))};
const LS=Array.from(LSw,(w,i)=>({w,r:LSr[i]}));
const core=makeCore({k,n,T,NS,oL,oF,oC,nd,RR,hh,LS});
const R=myRows.length;let PH=null,PE=null;
const GLX=[-.9602898565,-.7966664774,-.5255324099,-.1834346425,.1834346425,.5255324099,.7966664774,.9602898565],GLW=[.1012285363,.2223810345,.3137066459,.3626837834,.3626837834,.3137066459,.2223810345,.1012285363];
function phases(pm){
  const {HX,HY,HZ,HG,HA,encl,outer,NRB,RB}=pm,nH=HG.length;
  const Ul=r=>{const b=Math.min(NRB,Math.floor(r/RB*NRB)),rr=Math.max(r,.3);return (b>0?encl[b-1]:0)/rr+(b<NRB?outer[b+1]:0)+(encl[b]-(b>0?encl[b-1]:0))/rr;};
  const lineU=(ax,ay,az,bx,by,bz)=>{const dx=bx-ax,dy=by-ay,dz=bz-az,Ls=Math.sqrt(dx*dx+dy*dy+dz*dz);if(Ls<1e-9)return 0;const ex=dx/Ls,ey=dy/Ls,ez=dz/Ls;let s=0;
    for(let h=0;h<nH;h++){const px=ax-HX[h],py=ay-HY[h],pz=az-HZ[h],sa=px*ex+py*ey+pz*ez,d2=px*px+py*py+pz*pz-sa*sa+HA[h]*HA[h],dp=Math.sqrt(Math.max(d2,1e-6));s+=HG[h]*(Math.asinh((sa+Ls)/dp)-Math.asinh(sa/dp));}
    let l=0;for(let q=0;q<8;q++){const t=(GLX[q]+1)/2,x=ax+t*dx-C[0],y=ay+t*dy,z=az+t*dz;l+=GLW[q]*Ul(Math.sqrt(x*x+y*y+z*z));}return s+l*Ls/2;};
  PH=new Float32Array(R*NM);PE=new Float32Array(R*NE);
  for(let i=0;i<R;i++){const t=myRows[i],px=PTS[3*t],py=PTS[3*t+1],pz=PTS[3*t+2];
    for(let m=0;m<NM;m++)PH[i*NM+m]=2*k*lineU(px,py,pz,MX[m],MY[m],MZ[m]);
    for(let e=0;e<NE;e++)PE[i*NE+e]=2*k*lineU(EX[e],EY[e],EZ[e],px,py,pz);}
}
function sums(g){
  for(let i=0;i<R;i++){const t=myRows[i],px=PTS[3*t],py=PTS[3*t+1],pz=PTS[3*t+2];
    T.Sre.fill(0,t*n,(t+1)*n);T.Sim.fill(0,t*n,(t+1)*n);
    for(let m=0;m<NM;m++){const dx=px-MX[m],dy=py-MY[m],dz=pz-MZ[m],r=Math.sqrt(dx*dx+dy*dy+dz*dz);if(r<1e-9)continue;const ph=k*r+(g&&PH?g*PH[i*NM+m]:0),f=1/(4*Math.PI*r),b=t*n+MS[m];T.Sre[b]+=Math.cos(ph)*f;T.Sim[b]-=Math.sin(ph)*f;}
    let a=0,bb=0,bad=false;for(let e=0;e<NE;e++){const dx=px-EX[e],dy=py-EY[e],dz=pz-EZ[e],r=Math.sqrt(dx*dx+dy*dy+dz*dz);if(r<.35){bad=true;break;}const ph=EP[e]+k*r+(g&&PE?g*PE[i*NE+e]:0),A=EA[e]/r;a+=A*Math.cos(ph);bb-=A*Math.sin(ph);}
    T.Ir[t]=bad?0:a;T.Ii[t]=bad?0:bb;}
}
parentPort.on('message',msg=>{
  if(msg.type==='phases'){phases(msg.pm);parentPort.postMessage({id:msg.id});}
  else if(msg.type==='sums'){sums(msg.g);parentPort.postMessage({id:msg.id});}
  else if(msg.type==='eval'){ // candidates: add a set not in sel, or remove one that is
    const sel=Array.from(msg.sel),th=msg.th,inS=new Set(sel);let best=null;
    for(const a of msg.cands){const trial=inS.has(a)?sel.filter(b=>b!==a):sel.concat([a]);const r=core.solve(trial,th);if(r.P>0&&(!best||r.ratio>best.ratio))best={ratio:r.ratio,a};}
    parentPort.postMessage({id:msg.id,best});}
});

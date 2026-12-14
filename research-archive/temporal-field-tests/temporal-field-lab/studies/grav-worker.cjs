// Worker: complex propagator sums with gravity phases, for a slice of field points.
// For each point p: S_b = Σ_{q∈set b} e^{-i(k r + γ·2k∫U dl)}/(4πr)  and the lasers' incident field.
const {parentPort,workerData:W}=require('worker_threads');
const {k,C,gamma,MX,MY,MZ,MS,n,EX,EY,EZ,EA,EP,HX,HY,HZ,HG,HA,encl,outer,NRB,RB,rows,nearR}=W;
const nH=HG.length;
const GLX=[-.9602898565,-.7966664774,-.5255324099,-.1834346425,.1834346425,.5255324099,.7966664774,.9602898565],GLW=[.1012285363,.2223810345,.3137066459,.3626837834,.3626837834,.3137066459,.2223810345,.1012285363];
function Ul(r){const b=Math.min(NRB,Math.floor(r/RB*NRB));const rr=Math.max(r,.3);return (b>0?encl[b-1]:0)/rr+(b<NRB?outer[b+1]:0)+(encl[b]-(b>0?encl[b-1]:0))/rr;}
function lineU(ax,ay,az,bx,by,bz){const dx=bx-ax,dy=by-ay,dz=bz-az,Ls=Math.sqrt(dx*dx+dy*dy+dz*dz);if(Ls<1e-9)return 0;const ex=dx/Ls,ey=dy/Ls,ez=dz/Ls;let s=0;
  for(let h=0;h<nH;h++){const px=ax-HX[h],py=ay-HY[h],pz=az-HZ[h],sa=px*ex+py*ey+pz*ez,d2=px*px+py*py+pz*pz-sa*sa+HA[h]*HA[h],dp=Math.sqrt(Math.max(d2,1e-6));s+=HG[h]*(Math.asinh((sa+Ls)/dp)-Math.asinh(sa/dp));}
  let l=0;for(let q=0;q<8;q++){const t=(GLX[q]+1)/2,x=ax+t*dx-C[0],y=ay+t*dy,z=az+t*dz;l+=GLW[q]*Ul(Math.sqrt(x*x+y*y+z*z));}return s+l*Ls/2;}
const R=rows.length/3,NM=MX.length,NE=EX.length,PH=new Float32Array(R*NM),PE=new Float32Array(R*NE);
for(let t=0;t<R;t++){const px=rows[3*t],py=rows[3*t+1],pz=rows[3*t+2];for(let m=0;m<NM;m++)PH[t*NM+m]=2*k*lineU(px,py,pz,MX[m],MY[m],MZ[m]);for(let e=0;e<NE;e++)PE[t*NE+e]=2*k*lineU(EX[e],EY[e],EZ[e],px,py,pz);}
parentPort.postMessage({PH,PE},[PH.buffer,PE.buffer]);
process.exit(0);
const re=null,im=null,ir=null,ii=null,near=[];
const g2k=gamma*2*k;
for(let t=0;t<R;t++){const px=rows[3*t],py=rows[3*t+1],pz=rows[3*t+2];const nr=[];
  for(let m=0;m<MX.length;m++){const dx=px-MX[m],dy=py-MY[m],dz=pz-MZ[m],r=Math.sqrt(dx*dx+dy*dy+dz*dz);if(r<1e-9)continue;if(r<nearR)nr.push(MS[m]);
    const ph=k*r+(g2k?g2k*lineU(px,py,pz,MX[m],MY[m],MZ[m]):0),f=1/(4*Math.PI*r),b=t*n+MS[m];re[b]+=Math.cos(ph)*f;im[b]-=Math.sin(ph)*f;}
  near.push([...new Set(nr)]);
  let a=0,b=0,bad=false;for(let e=0;e<EX.length;e++){const dx=px-EX[e],dy=py-EY[e],dz=pz-EZ[e],r=Math.sqrt(dx*dx+dy*dy+dz*dz);if(r<.35){bad=true;break;}
    const ph=EP[e]+k*r+(g2k?g2k*lineU(EX[e],EY[e],EZ[e],px,py,pz):0),A=EA[e]/r;a+=A*Math.cos(ph);b-=A*Math.sin(ph);}
  if(!bad){ir[t]=a;ii[t]=b;}
}
parentPort.postMessage({re,im,ir,ii,near},[re.buffer,im.buffer,ir.buffer,ii.buffer]);

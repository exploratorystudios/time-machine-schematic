// Node.js. Original chamber field/step equations copied verbatim below.
const fs=require('fs');
const PI=Math.PI, TAU=2*PI,G=6.67430e-11,C=299792458;
const defaults={det:1,mod:.12,beta:.45,rot:2,ginf:8,tau:3,orbit:2,spin:3,outer:.25,central:.8,mass:10,displacement:.05,fg:1,speed:1,window:30};
function centralRate(p){return ({co:p.rot,still:0,counter:-p.rot,orbit:p.orbit,antiOrbit:-p.orbit,spin:p.orbit+p.spin,antiSpin:-p.orbit-p.spin,off:0})[p.center]}
function sphere(x){return Math.abs(x)<1e-5?1:3*(Math.sin(x)-x*Math.cos(x))/(x*x*x)}
// Continuous state: angular coordinates and coupling envelope are integrated,
// not recalculated from a changed frequency times the entire elapsed time.
function field(s,p){const {a,o,s:spin,cm,gm,betaAngle,b}=s;
 const rx=.2+p.displacement*Math.cos(gm),ry=.2-p.displacement*Math.cos(gm),Q=6*G*p.mass*(rx**-3-ry**-3);
 const nx=Math.cos(o),ny=Math.sin(o),mx=Math.cos(spin),my=Math.sin(spin),dot=nx*mx+ny*my,bx=3*nx*dot-mx,by=3*ny*dot-my;
 const proj=(bx*Math.cos(a)+by*Math.sin(a))/2,align=p.center==='off'?0:Math.cos(cm-a),centerFactor=p.center==='off'?1-p.central*.7:1-p.central*.5*(1-align),beta=p.beta*Math.sin(betaAngle),vis=1/Math.cosh(beta),overlap=p.geom==='overlap'?(1+sphere(4*PI*.01/.1))/2:sphere(Math.sqrt(2)*TAU*.01/.1);
 const g=b*overlap*vis*centerFactor*(1+p.outer*proj),grav=p.geom==='perp'?(C/.1)*Q*.05**2/(2*C*C)*Math.cos(2*a):0,d=p.det+2*p.mod*Math.sin(betaAngle)+grav;
 return {a,o,s:spin,cm,rx,ry,Q,bx,by,proj,align,vis,g,grav,d,eig:(d+21)/2-Math.hypot((d-21)/2,g)};
}
const DT=.0005, SAMPLE_EVERY=40, MAX_ROWS=6001;
function initial(){return {t:0,a:0,o:0,s:0,cm:0,gm:0,betaAngle:0,b:0,ar:Math.SQRT1_2,ai:0,cr:0,ci:0,phase:0,count:0,prevAngle:0,lastQuad:null,control:0,steps:0,maxNorm:0,minAmp:1,peak:0,firstReverse:null};}
function advanceField(s,p,dt){const wrap=a=>a%TAU;return {a:wrap(s.a+TAU*p.rot*dt),o:wrap(s.o+TAU*p.orbit*dt),s:wrap(s.s+TAU*(p.orbit+p.spin)*dt),cm:wrap(s.cm+TAU*centralRate(p)*dt),gm:wrap(s.gm+TAU*p.fg*dt),betaAngle:wrap(s.betaAngle+TAU*dt),b:s.b+(p.ginf-s.b)*(-Math.expm1(-dt/p.tau))};}
function observe(s,p){const f=field(s,p),zr=s.ar*Math.SQRT1_2,zi=-s.ai*Math.SQRT1_2,angle=Math.atan2(zi,zr),amp=Math.hypot(zr,zi)/.5,valid=amp>.08&&!p.dropout;
 let delta=angle-s.prevAngle;delta-=TAU*Math.round(delta/TAU);s.phase+=delta/TAU;s.prevAngle=angle;
 const quad=((Math.floor((angle+.1)/(PI/2))%4)+4)%4;
 if(valid){if(s.lastQuad!==null){const diff=(quad-s.lastQuad+6)%4-2;if(Math.abs(diff)<=1)s.count+=diff;}s.lastQuad=quad}else s.lastQuad=null;
 const pop=s.cr*s.cr+s.ci*s.ci,popA=s.ar*s.ar+s.ai*s.ai,rate=f.d+(popA>1e-12?f.g*(s.cr*s.ar+s.ci*s.ai)/popA:0);
 s.maxNorm=Math.max(s.maxNorm,Math.abs(pop+popA-.5));s.minAmp=Math.min(s.minAmp,amp);s.peak=Math.max(s.peak,s.count);if(rate<0&&s.firstReverse===null)s.firstReverse=s.t;
 return {t:s.t,phase:s.phase,count:s.count,rate,amp,valid,pop:2*pop,g:f.g,eig:f.eig,control:s.control,controlCount:Math.floor(s.control*4+.1/(PI/2)),ar:s.ar,ai:s.ai,cr:s.cr,ci:s.ci,zr,zi,f};
}
function stepState(s,p,dt=DT){const mid=field(advanceField(s,p,dt/2),p),mu=(mid.d+21)/2,hz=(mid.d-21)/2,r=Math.hypot(hz,mid.g),co=Math.cos(TAU*r*dt),si=r?Math.sin(TAU*r*dt)/r:TAU*dt,pc=Math.cos(TAU*mu*dt),ps=-Math.sin(TAU*mu*dt);
 const {ar,ai,cr,ci}=s,xa=co*ar+si*(hz*ai+mid.g*ci),ya=co*ai-si*(hz*ar+mid.g*cr),xc=co*cr+si*(mid.g*ai-hz*ci),yc=co*ci-si*(mid.g*ar-hz*cr);
 Object.assign(s,advanceField(s,p,dt),{ar:pc*xa-ps*ya,ai:pc*ya+ps*xa,cr:pc*xc-ps*yc,ci:pc*yc+ps*xc,control:s.control+mid.d*dt,t:s.t+dt,steps:s.steps+1});return observe(s,p);
}
// Added single input/output port on clock mode and a weak-readout operation probe.
// da/dt = ... - kappa*a/2 + sqrt(kappa)*u; y=u-sqrt(kappa)*a.
// Probe Bloch vector precesses around (0.8 Re[a exp(i 2pi t)],0,.23) in Hz.
// Probe backaction omitted; coefficients illustrative. No input replay or inverse Hamiltonian.
const bits=[1,0,1,1,0], start=.5, slot=.6, off=3.5, end=20, kappa=.15;
function input(t,send){let j=Math.floor((t-start)/slot);if(!send||j<0||j>=bits.length)return [0,0];let x=(t-start)/slot-j, e=.25*(2*bits[j]-1)*Math.sin(PI*x)**2;return [e*Math.cos(TAU*t),-e*Math.sin(TAU*t)]}
function port(s,u,h){let decay=Math.exp(-kappa*h/2),factor=2/Math.sqrt(kappa)*(1-decay);s.ar=decay*s.ar+factor*u[0];s.ai=decay*s.ai+factor*u[1];}
function probe(v,a,t,dt){let x=.8*(a.ar*Math.cos(TAU*t)-a.ai*Math.sin(TAU*t)),z=.23,r=Math.hypot(x,z),nx=x/r,nz=z/r,ang=2*TAU*r*dt,co=Math.cos(ang),si=Math.sin(ang),dot=nx*v[0]+nz*v[2];return [v[0]*co-nz*v[1]*si+nx*dot*(1-co),v[1]*co+(nz*v[0]-nx*v[2])*si,v[2]*co+nx*v[1]*si+nz*dot*(1-co)];}
function simulate(target,send,dt){let p={...defaults,ginf:0,geom:'overlap',center:'co',dropout:false},s=initial(),v=[0,0,1],rows=[],phase=0,prev=0,firstNegative=null,peak=-Infinity;let N=Math.round(end/dt);for(let i=0;i<=N;i++){let t=i*dt;let angle=Math.atan2(-s.ai,s.ar),delta=angle-prev;delta-=TAU*Math.round(delta/TAU);phase+=delta/TAU;prev=angle;let u=input(t,send);let row={t,phase,ar:s.ar,ai:s.ai,cr:s.cr,ci:s.ci,v:[...v],yr:u[0]-Math.sqrt(kappa)*s.ar,yi:u[1]-Math.sqrt(kappa)*s.ai,g:field(s,p).g};rows.push(row);if(i>0&&t>off&&delta<0&&firstNegative===null)firstNegative=t;peak=Math.max(peak,phase);if(i===N)break;p.ginf=t>=off-1e-10?target:0;let um=input(t+dt/2,send);port(s,um,dt/2);stepState(s,p,dt);port(s,um,dt/2);v=probe(v,s,t+dt,dt);}return {rows,firstNegative,peak};}
function dist(a,b){return Math.hypot(...a.map((x,i)=>x-b[i]));}
function compare(target,dt){let A=simulate(target,true,dt),B=simulate(target,false,dt),a=A.rows,b=B.rows,i0=Math.round(off/dt),d=(x,y)=>[x.ar-y.ar,x.ai-y.ai,x.cr-y.cr,x.ci-y.ci],energy=0,inputEnergy=0;let returnRows=[];for(let t of [.8,1.4,2,2.6,3.2]){let i=Math.round(t/dt),k=i0;for(let j=i0;j<a.length;j++)if(Math.abs(a[j].phase-a[i].phase)<Math.abs(a[k].phase-a[i].phase))k=j;returnRows.push({original:t,later:a[k].t,phaseError:Math.abs(a[k].phase-a[i].phase),modeDistance:Math.hypot(...d(a[k],a[i])),probeDistance:dist(a[k].v,a[i].v),probeDistanceFromNoTransmission:dist(a[k].v,b[k].v)});}
let trace=[];for(let i=0;i<a.length;i++){if(i<i0){let u=input(a[i].t,true);inputEnergy+=(u[0]**2+u[1]**2)*dt;}else energy+=((a[i].yr-b[i].yr)**2+(a[i].yi-b[i].yi)**2)*dt;if(i%Math.round(.5/dt)===0)trace.push({t:a[i].t,phase:a[i].phase,controlPhase:b[i].phase,outputResidual:Math.hypot(a[i].yr-b[i].yr,a[i].yi-b[i].yi),memoryDifference:dist(a[i].v,b[i].v)});}
// Compare residual outgoing complex envelope against time-reversed conjugate of input
// over all post-shutdown windows at 0.02 s increments. Unit-normalized overlap, insensitive to gain/constant phase.
let stride=Math.round(.005/dt), L=Math.round(3/dt), best={fidelity:0};for(let j=i0;j+L<a.length;j+=Math.round(.02/dt)){let cr=0,ci=0,na=0,nb=0;for(let k=0;k<L;k+=stride){let r=a[j+k],q=b[j+k],t=r.t,yr=r.yr-q.yr,yi=r.yi-q.yi,er=yr*Math.cos(TAU*t)-yi*Math.sin(TAU*t),ei=yr*Math.sin(TAU*t)+yi*Math.cos(TAU*t);let rt=off-k*dt,u=input(rt,true),ref=u[0]*Math.cos(TAU*rt)-u[1]*Math.sin(TAU*rt);cr+=ref*er;ci+=ref*ei;na+=ref*ref;nb+=er*er+ei*ei;}let f=(cr*cr+ci*ci)/(na*nb||1);if(f>best.fidelity)best={fidelity:f,start:a[j].t};}
let out={target,dt,firstNegative:A.firstNegative,peak:A.peak,phaseOff:a[i0].phase,phaseEnd:a.at(-1).phase,probeDifferenceOff:dist(a[i0].v,b[i0].v),probeDifferenceEnd:dist(a.at(-1).v,b.at(-1).v),modeDifferenceEnd:Math.hypot(...d(a.at(-1),b.at(-1))),inputEnergy,postOffResidualEnergy:energy,bestReverseWaveformOverlap:best,returnRows,trace};return out;}
let result={bits,off,kappa,model:'Original chamber Hamiltonian plus illustrative damped coherent signal port and weak-readout Bloch operation probe.',runs:[compare(0,.0005),compare(8,.0005),compare(8,.00025)]};fs.writeFileSync('/mnt/data/live_coupling_receiver_results.json',JSON.stringify(result,null,2));for(let r of result.runs)console.log(JSON.stringify({...r,trace:undefined},null,2));

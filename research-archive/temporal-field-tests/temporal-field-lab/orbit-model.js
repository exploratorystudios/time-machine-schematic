'use strict';

const orbitLab = (() => {
  const {G,C,TAU}=fieldLab;
  const unitGravity=G/C**2;
  const zero=[0,0,0], zAxis=[0,0,1], xAxis=[1,0,0];
  const orientation=[.72,.36,Math.sqrt(1-.72**2-.36**2)];
  const add=(a,b)=>a.map((v,i)=>v+b[i]);
  const sub=(a,b)=>a.map((v,i)=>v-b[i]);
  const scale=(a,k)=>a.map(v=>v*k);
  const norm=a=>Math.hypot(...a);
  const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
  const polar=(r,p)=>[r*Math.cos(p),r*Math.sin(p),0];

  function system(count) {
    const level=count===12?7:6;
    const body=fieldLab.configuration(level,0), child=fieldLab.configuration(6,0);
    return {count,level,r:body.r,m:body.m,bodyRadius:body.bodyRadius,primaryMass:body.primaryMass,
      primaryRadius:body.primaryRadius,near:body.near,child, timeUnit:Math.sqrt(body.r**3/(G*body.primaryMass)),
      gravityRadius:unitGravity*body.primaryMass,period:body.period*body.count};
  }

  // Solve the exact Kerr spherical-geodesic equations R = R' = 0 in units
  // G = M = c = 1. Scaled binding energy and angular momentum avoid subtracting
  // O(r^4) terms at the planetary radii. Inclination is the polar turning angle.
  function kerr(radius,spin,inclination,mass) {
    const r=radius,a=spin,x=1/r,u=Math.sin(inclination)**2,w=1-u;
    if(r<=1+Math.sqrt(1-a*a)||w<=0)return null;
    const equations=(binding,l)=>{
      const E=Math.sqrt(1-binding*x);
      const l2q=l*l/w+a*a*binding*x*x*u;
      const q=l2q-l*l;
      const A=l2q+a*a*binding*x*x;
      const B=(l-a*E*Math.sqrt(x))**2+q;
      return [-binding+2-A+2*x*B-a*a*q*x*x,-4*binding+6-2*A+2*x*B, -12*binding+12-2*A];
    };
    let binding=1,l=Math.sqrt(w);
    for(let i=0;i<36;i++) {
      const [f,g]=equations(binding,l);
      if(Math.hypot(f,g)<1e-13)break;
      const h=1e-5;
      const [fp,gp]=equations(binding+h,l),[fm,gm]=equations(binding-h,l);
      const [lp,mp]=equations(binding,l+h),[lm,mm]=equations(binding,l-h);
      const A=(fp-fm)/(2*h),B=(lp-lm)/(2*h),D=(mp-mm)/(2*h),K=(gp-gm)/(2*h),det=A*D-B*K;
      if(!Number.isFinite(det)||Math.abs(det)<1e-11)return null;
      binding-=(D*f-B*g)/det;
      l-=(A*g-K*f)/det;
    }
    const [f,g,radial]=equations(binding,l);
    if(!Number.isFinite(f)||Math.hypot(f,g)>1e-10||l<=0||binding<=0)return null;
    const E=Math.sqrt(1-binding*x),L=l*Math.sqrt(r),beta=a*a*binding/r;
    const delta=r*r-2*r+a*a,U=(2*E*r-a*L)/delta,massTime=G*mass/C**3;
    const Q=u*(beta+L*L/w);
    const Mino=(chi)=>{
      const zr=Math.sqrt(u)*Math.cos(chi),s2=1-zr*zr,sigma=r*r+a*a*zr*zr;
      const epsilon=beta*s2*w/(L*L),root=Math.sqrt(1+epsilon);
      const inv=Math.sqrt(w)/(L*root);
      const lost=-binding*x/(1+E)*sigma+a*L+(r*r+a*a)*U;
      const node=a*U*inv-Math.sqrt(w)/s2*epsilon/(root*(1+root));
      return {time:(sigma+lost)*inv*massTime,loss:lost*inv*massTime,node,zr};
    };
    const count=512,step=TAU/count,table=[{time:0,node:0}], cumulative={time:0,node:0,loss:0};
    for(let i=0;i<count;i++) {
      const rate=Mino((i+.5)*step);
      for(const key of ['time','loss','node'])cumulative[key]+=step*rate[key];
      table.push({time:cumulative.time,node:cumulative.node});
    }
    const cycle=cumulative.time;
    return {r,a,E,L,Q,radial,residual:Math.hypot(f,g),stable:radial<0,cycle,
      meanLoss:cumulative.loss/cycle,nodalFrequency:cumulative.node/(TAU*cycle),
      position:(time)=>{
        const completed=Math.floor(time/cycle), within=time-completed*cycle;
        let lo=0,hi=count;
        while(hi-lo>1){const mid=(hi+lo)>>1;if(table[mid].time<=within)lo=mid;else hi=mid;}
        const split=(within-table[lo].time)/(table[hi].time-table[lo].time);
        const chi=(lo+split)*step,z=Math.sqrt(u)*Math.cos(chi);
        const azimuth=Math.atan2(Math.sin(chi),Math.sqrt(w)*Math.cos(chi))+completed*cumulative.node+
          table[lo].node+split*(table[hi].node-table[lo].node);
        return [Math.sqrt(1-z*z)*Math.cos(azimuth),Math.sqrt(1-z*z)*Math.sin(azimuth),z];
      }};
  }

  function radialBench(sys,spin,inclination) {
    return {physical:kerr(sys.r/sys.gravityRadius,spin,inclination,sys.primaryMass),
      compact:kerr(8,spin,inclination,sys.primaryMass),
      child:sys.level===7?kerr(sys.child.r/(unitGravity*sys.child.primaryMass),spin,inclination,sys.child.primaryMass):null};
  }

  function integrateFrame(sys,kind,phase) {
    const test=integratedOrbits[sys.count+'-'+kind];
    const u=phase*(test.frames.length-1),i=Math.floor(u),lo=test.frames[i],hi=test.frames[i+1]||lo;
    const points=[];
    for(let j=0;j<lo.length;j+=3)points.push([0,1,2].map(k=>sys.r*(lo[j+k]+(u-i)*(hi[j+k]-lo[j+k]))));
    if(kind==='nested') {
      const groups=Array.from({length:12},(_,j)=>points.slice(1+8*j,9+8*j));
      const centers=groups.map(group=>group.slice(1).reduce((sum,p)=>add(sum,scale(p,1/207)),scale(group[0],200/207)));
      return {points:[points[0],...centers],groups,elapsed:phase*test.duration*sys.timeUnit};
    }
    return {points,elapsed:phase*test.duration*sys.timeUnit};
  }

  function xTurn([x,y,z],a) { const c=Math.cos(a),s=Math.sin(a);return [x,y*c-z*s,y*s+z*c]; }
  function zTurn([x,y,z],a) { const c=Math.cos(a),s=Math.sin(a);return [x*c-y*s,x*s+y*c,z]; }

  function axisMotion(vector,radius,setting,t,offset=0) {
    const z=setting.z*t+offset, x=setting.x*t;
    const p=zTurn(xTurn(scale(vector,radius),x),z);
    const v=cross(add(scale(zAxis,setting.z),scale(zTurn(xAxis,z),setting.x)),p);
    return {p,v};
  }

  const plan=(radius,budget,ratio)=>{
    const z=budget*C/(radius*Math.hypot(1,ratio));
    return {z,x:z*ratio};
  };

  function drives(sys,outer,inner,ratio) {
    // Each pair of instantaneous rotation axes remains perpendicular. Add
    // the separate tiers' speed bounds before applying the shared budget.
    const sum=outer+inner, cut=sum>.999?.999/sum:1, first=outer*cut, second=inner*cut;
    const subRadius=sys.level===7?sys.child.r:sys.bodyRadius;
    const a=plan(sys.r,first,ratio), b=plan(subRadius,sys.level===7?second*.86:second,1/ratio);
    const c=sys.level===7?plan(sys.child.bodyRadius,second*.14,ratio):null;
    const fastest=Math.max(a.z,a.x,b.z,b.x,c?.z||0,c?.x||0)/TAU;
    return {a,b,c,subRadius,first,second,cut,fastest,window:fastest?12/fastest:1};
  }

  function drivenPoint(sys,settings,t,part=0,satellite=0) {
    const a=axisMotion(polar(1,TAU*part/sys.count),sys.r,settings.a,t);
    const b=axisMotion(sys.level===7?polar(1,TAU*satellite/7+.41):orientation,settings.subRadius,settings.b,t,.27);
    const c=settings.c?axisMotion(orientation,sys.child.bodyRadius,settings.c,t,.63):{p:zero,v:zero};
    return {orbit:a,internal:b,body:c,p:add(add(a.p,b.p),c.p),v:add(add(a.v,b.v),c.v)};
  }

  function velocities(outer,inside,cosine) {
    const gamma=1/Math.sqrt(1-outer**2), parallel=inside*cosine, perpendicular=inside*Math.sqrt(1-cosine*cosine);
    const divider=1+outer*parallel;
    return Math.hypot((outer+parallel)/divider,perpendicular/(gamma*divider));
  }

  function mean(xs) { return xs.reduce((sum,v)=>sum+v,0)/xs.length; }
  const span=xs=>Math.max(...xs)-Math.min(...xs);

  function spectrum(signal,seconds) {
    const n=signal.length,offset=mean(signal),real=new Float64Array(n),imag=new Float64Array(n);
    for(let i=0,j=0;i<n;i++) {
      real[j]=(signal[i]-offset)*(.5-.5*Math.cos(TAU*i/(n-1)));
      let bit=n>>1;
      while(bit&&(j&bit)){j^=bit;bit>>=1;}
      j^=bit;
    }
    for(let len=2;len<=n;len*=2) {
      for(let i=0;i<n;i+=len)for(let j=0;j<len/2;j++) {
        const a=TAU*j/len,c=Math.cos(a),s=Math.sin(a),lo=i+j,hi=lo+len/2;
        const re=real[hi]*c+imag[hi]*s,im=imag[hi]*c-real[hi]*s;
        real[hi]=real[lo]-re;imag[hi]=imag[lo]-im;
        real[lo]+=re;imag[lo]+=im;
      }
    }
    const peaks=[];
    for(let k=1;k<n/2-1;k++) {
      const y=Math.hypot(real[k],imag[k]);
      if(y>=Math.hypot(real[k-1],imag[k-1])&&y>Math.hypot(real[k+1],imag[k+1])&&y>0)peaks.push({f:k/seconds,amp:4*y/n});
    }
    peaks.sort((a,b)=>b.amp-a.amp);
    return peaks.slice(0,6);
  }

  function rateExperiment(sys,outer,inner,axisRatio,driveRatio,tesla,reference='formation',probe=.5,samples=2048) {
    const settings=drives(sys,outer,inner,axisRatio), dt=settings.window/samples;
    const motion=[],magnetic=[],speed=[];
    const dipole=fieldLab.configuration(1,0,true);
    const referenceHz=reference==='chamber'?inner*C/(TAU*.35*Math.sqrt(2/3)):settings.fastest;
    const magnetHz=referenceHz*driveRatio;
    const retarded=TAU*magnetHz*probe/C>.15;
    for(let i=0;i<samples;i++) {
      const t=i*dt, body=drivenPoint(sys,settings,t);
      const beta=norm(body.v)/C;
      speed.push(beta);
      motion.push(3600*fieldLab.deficit(beta));
      if(!retarded)magnetic.push(3600*fieldLab.magnetic(dipole,i/samples,probe,0,0,tesla));
    }
    const fast=spectrum(motion,settings.window), derivative=[];
    for(let i=1;i<samples-1;i++)derivative.push(((motion[i+1]-motion[i-1])/(2*dt))**2);
    return {settings,motion,magnetic,magnetHz,retarded,span:span(motion),magneticSpan:retarded?null:magnetHz?span(magnetic):0,
      f:fast[0]?.f||0,peaks:fast,slope:Math.sqrt(mean(derivative)),mean:mean(motion),maxBeta:Math.max(...speed)};
  }

  function potential(sys,points,probe,groups) {
    let value=0;
    function contribution(p,radius,mass) {
      const d=norm(sub(probe,p));
      const potentialPerMass=d>=radius?1/d:(3-(d/radius)**2)/(2*radius);
      value+=mass*potentialPerMass;
    }
    contribution(points[0],sys.primaryRadius,sys.primaryMass);
    if(groups) {
      for(const group of groups) {
        contribution(group[0],sys.child.primaryRadius,sys.child.primaryMass);
        for(const p of group.slice(1))contribution(p,sys.child.bodyRadius,sys.child.m);
      }
    } else {
      for(const p of points.slice(1))contribution(p,sys.bodyRadius,sys.m);
    }
    return 3600*unitGravity*value;
  }

  function probes(sys,points,distance,fixedNear) {
    const surface=add(points[0],[sys.primaryRadius,0,0]);
    const near=fixedNear||Math.max(sys.near,...points.slice(1).map(p=>norm(p)+sys.bodyRadius+(sys.level===6?1e7:5e8)));
    return [{name:'Central-mass surface',p:surface},{name:'Nearby stationary clock',p:[near,0,0]},
      {name:'Distant stationary clock',p:[Math.max(distance,near*1.01),0,0]}];
  }

  function tideEstimate(sys,points) {
    if(sys.level!==7)return null;
    const scale=sys.child.r, local=sys.child.primaryMass;
    let bound=0;
    for(let i=1;i<points.length;i++) {
      let sum=0;
      for(let j=0;j<points.length;j++)if(i!==j) {
        const distance=norm(sub(points[i],points[j]))-scale-(j===0?0:sys.bodyRadius);
        if(distance<=0)return null;
        sum+=2*(j===0?sys.primaryMass:sys.m)/local*(scale/distance)**3;
      }
      bound=Math.max(bound,sum);
    }
    return bound;
  }

  return {system,kerr,radialBench,integrateFrame,drives,drivenPoint,velocities,rateExperiment,potential,probes,tideEstimate,
    axisMotion,polar,add,scale,norm};
})();

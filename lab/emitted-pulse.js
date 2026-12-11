'use strict';

function createEmittedPulse() {
  const TAU=2*Math.PI;
  const focus=[24,0,0];
  const probes=[
    {key:'near',label:'Near axis',p:[12,0,0]},
    {key:'focus',label:'Focus',p:focus},
    {key:'off',label:'Off axis',p:[24,7,0]},
    {key:'far',label:'Far axis',p:[42,0,0]},
    // Mirror image of the focus behind the aperture: shows the back lobe.
    {key:'behind',label:'Behind the array',p:[-24,0,0]},
  ];

  function positions(geometry) {
    if(geometry==='single')return [[0,0,0]];   // one Temporal Emitter (a breathing Hyper Time Cube)
    if(geometry==='disk'){
      const points=[];
      for(let y=-6;y<=6;y++)for(let z=-6;z<=6;z++){
        if(y*y+z*z<=36)points.push([0,y,z]);
      }
      return points;
    }
    const rings=geometry==='cylinder'?[[0,6],[-2,6],[-4,6]]:[[0,3],[0,6]];
    return rings.flatMap(([x,radius],ring)=>Array.from({length:24},(_,i)=>{
      const angle=TAU*(i+.5*(ring%2))/24;
      return [x,radius*Math.cos(angle),radius*Math.sin(angle)];
    }));
  }

  // A sum of outgoing scalar solutions, in SI units. A common delay makes
  // all launch times nonnegative without affecting phase at the target.
  // Back-wave canceller (an end-fire pair): a copy of every emitter a quarter
  // wavelength behind it, fired a quarter cycle earlier. Forward, the rear
  // wave arrives in step with the front one; backward, it arrives half a
  // cycle out of step and cancels. With focus timing the delays come out of
  // the path lengths automatically; firing together needs the explicit lead.
  function model({geometry,timing,frequency,coupling,cancel='off'},c) {
    const front=positions(geometry), quarter=c/frequency/4;
    const points=cancel==='endfire'?[...front,...front.map(([x,y,z])=>[x-quarter,y,z])]:front;
    const lengths=points.map(([x,y,z])=>Math.hypot(x-focus[0],y,z));
    const longest=Math.max(...lengths), omega=TAU*frequency, pulseWidth=4/frequency;
    const lead=cancel==='endfire'&&timing!=='focus'?1/(4*frequency):0;
    const emitters=points.map((p,i)=>({p,rear:i>=front.length,delay:timing==='focus'?(longest-lengths[i])/c:i<front.length?lead:0}));
    const sourceAmplitude=.45/points.length;
    const period=pulseWidth+.02e-6+lead+(longest-Math.min(...lengths)+Math.hypot(52,19,18))/c;
    function at([x,y,z]) {
      const data=new Float64Array(4*emitters.length);
      let earliest=Infinity, latest=-Infinity;
      for(const [i,{p,delay}] of emitters.entries()){
        const r=Math.hypot(x-p[0],y-p[1],z-p[2]);
        // Omit the immediate vicinity of ideal point sources from the map.
        if(r<.35)return null;
        const arrival=delay+r/c, coefficient=sourceAmplitude/r;
        data[4*i]=arrival;
        data[4*i+1]=coefficient*Math.cos(omega*arrival);
        data[4*i+2]=-coefficient*Math.sin(omega*arrival);
        data[4*i+3]=coefficient;
        earliest=Math.min(earliest,arrival);
        latest=Math.max(latest,arrival+pulseWidth);
      }
      function sample(t,envelope=false) {
        if(t<=earliest||t>=latest)return 0;
        let re=0,im=0;
        for(let i=0;i<data.length;i+=4){
          const age=t-data[i];
          if(age<=0||age>=pulseWidth)continue;
          const s=Math.sin(Math.PI*age/pulseWidth), window=s*s;
          re+=window*data[i+1];im+=window*data[i+2];
        }
        return envelope?Math.hypot(re,im):re*Math.cos(omega*t)-im*Math.sin(omega*t);
      }
      // Integrate the raised-cosine envelope times exactly four carrier
      // cycles. Each completed emitter pulse has zero linear integral.
      function integral(t) {
        if(t<=earliest||t>=latest)return 0;
        let sum=0;
        for(let i=0;i<data.length;i+=4){
          const age=t-data[i];
          if(age<=0||age>=pulseWidth)continue;
          const angle=TAU*age/pulseWidth;
          sum+=data[i+3]*(Math.sin(4*angle)/8-Math.sin(5*angle)/20-Math.sin(3*angle)/12);
        }
        return sum*pulseWidth/TAU;
      }
      return {sample,integral,earliest,latest};
    }
    // Continuous firing (the sustained beam): every emitter runs forever with
    // its delay as a phase. Returns the steady complex amplitude at p.
    function steadyWave([x,y,z],withAxialDerivative=false) {
      let re=0,im=0,dr=0,di=0;
      for(const {p,delay} of emitters){
        const dx=x-p[0], r=Math.hypot(dx,y-p[1],z-p[2]);
        if(r<.35)return null;
        const a=sourceAmplitude/r, angle=omega*(delay+r/c);
        const zr=a*Math.cos(angle),zi=-a*Math.sin(angle);
        re+=zr;im+=zi;
        if(withAxialDerivative){
          const projection=dx/r,k=omega/c;
          dr+=projection*(-zr/r+k*zi);
          di+=projection*(-zi/r-k*zr);
        }
      }
      return withAxialDerivative?[re,im,dr,di]:[re,im];
    }
    function steady(p) { const w=steadyWave(p);return w&&Math.hypot(w[0],w[1]); }
    // Mean lag of a clock bathed in a steady wave of amplitude A. Linear
    // coupling averages to zero; the square-root law leaves ≈ A²/4.
    function steadyLag(A) {
      if(coupling==='linear'||!A)return 0;
      const a=Math.min(A,.5);let sum=0;
      for(let k=0;k<256;k++)sum+=Math.sqrt(Math.max(0,1-2*a*Math.cos(TAU*(k+.5)/256)));
      return 1-sum/256;
    }
    // The rationalized form retains the signed lag at small amplitudes.
    const lag=psi=>coupling==='linear'?psi:2*psi/(1+Math.sqrt(1-2*psi));
    const nonlinearLag=psi=>coupling==='linear'?0:2*(psi/(1+Math.sqrt(1-2*psi)))**2;
    return {geometry,timing,frequency,coupling,cancel,emitters,probes,at,steady,steadyWave,steadyLag,focus,lag,period,pulseWidth,omega,
      nonlinearLag,compareScale:.45/focus[0],wavelength:c/frequency};
  }

  function timeline(period,count,probes) {
    const step=period/count;
    const tracks=probes.map(()=>({rates:new Float64Array(count+1),lags:new Float64Array(count+1)}));
    let next=0;
    function advance(sample,amount) {
      const end=Math.min(count+1,next+amount);
      for(;next<end;next++){
        const values=sample(next*step);
        for(const [j,{rates,lags}] of tracks.entries()){
          rates[next]=values[j];
          if(next>0)lags[next]=lags[next-1]+step*(rates[next-1]+rates[next])/2;
        }
      }
      return next>count;
    }
    function read(index,time) {
      const i=Math.max(0,Math.min(count,time/step)), k=Math.min(count-1,Math.floor(i)), portion=i-k;
      if(k+1>=next)return null;
      const {rates,lags}=tracks[index], change=(rates[k+1]-rates[k])*portion;
      return {rate:rates[k]+change,lag:lags[k]+step*portion*(rates[k]+change/2)};
    }
    return {advance,read};
  }

  return {model,timeline};
}
const emittedPulse=createEmittedPulse();

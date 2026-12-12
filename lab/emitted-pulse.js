'use strict';

function createEmittedPulse() {
  const TAU=2*Math.PI;
  const focus=[24,0,0];
  // The real-size Temporal Laser (studies/laser-real-size.cjs, studies/dish-packing.cjs): 48 Temporal Emitters, each
  // 18.6 m across, packed edge to edge on a hemispherical dish centred on the focus. The relaxed packing (unit vectors
  // below, z toward the back) touches at a radius of 48.1 m. Every emitter is the same distance from the focus, so they all fire together.
  const DISH_RADIUS=48.1, DISH_UNITS=[[-0.95195,-0.30626,0],[-0.0202,0.73506,0.6777],[0.37848,0.85236,0.36087],[-0.18998,-0.66042,0.72647],[0.00223,0.94081,0.33892],[0.74245,-0.6699,0],[-0.38938,0.1399,0.91039],[0.21449,0.97673,0],[-0.5855,0.81067,0],[-0.0096,-0.99995,0],[0.54092,-0.75012,0.38042],[0.65212,0.30388,0.69455],[0.6872,0.61642,0.38442],[-0.91728,-0.09071,0.38776],[-0.89608,0.29194,0.33438],[0.9942,0.10754,0],[0.94845,-0.31692,0],[0.21124,-0.71198,0.66968],[0.19313,-0.92239,0.33451],[-0.40398,0.57624,0.71046],[-0.21227,0.97721,0],[-0.54795,-0.75712,0.3557],[0.93559,-0.09971,0.33872],[0.37213,0.61598,0.69433],[-0.37121,0.84595,0.38283],[0.86526,0.50132,0],[0.09787,-0.40195,0.91042],[0.80081,-0.46061,0.38281],[-0.18959,-0.90201,0.38787],[-0.74445,-0.66768,0],[0.39693,-0.11918,0.91008],[-0.6853,0.28613,0.6697],[-0.4075,-0.9132,0],[0.41202,-0.91117,0],[0.30621,0.27544,0.91125],[0.5921,0.80586,0],[-0.68717,0.61892,0.38045],[-0.99512,0.09871,0],[0.88823,0.28386,0.3612],[-0.30628,-0.27525,0.91128],[-0.07659,0.40725,0.9101],[0.72882,-0.09884,0.67753],[-0.86115,0.50835,0],[-0.67711,-0.11848,0.72628],[-0.00062,-0.00057,1],[0.5296,-0.46321,0.7106],[-0.81188,-0.46266,0.35608],[-0.55331,-0.49712,0.66836]];
  const probesFor=geometry=>[
    {key:'near',label:'Near axis',p:[12,0,0]},
    {key:'focus',label:'Focus',p:focus},
    {key:'off',label:'Off axis',p:[24,7,0]},
    {key:'far',label:'Far axis',p:[42,0,0]},
    // Behind the aperture: the flat arrays' mirror focus, or just outside the dish's back.
    {key:'behind',label:geometry==='dish'?'Behind the dish':'Behind the array',p:geometry==='dish'?[focus[0]-DISH_RADIUS-16,0,0]:[-24,0,0]},
  ];

  function positions(geometry) {
    if(geometry==='single')return [[0,0,0]];   // one Temporal Emitter (a breathing Hyper Time Cube)
    if(geometry==='dish')return DISH_UNITS.map(([u,v,w])=>[focus[0]-DISH_RADIUS*w,DISH_RADIUS*u,DISH_RADIUS*v]);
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
    const front=positions(geometry), quarter=c/frequency/4, probes=probesFor(geometry);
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
      nonlinearLag,compareScale:.45/(geometry==='dish'?DISH_RADIUS:focus[0]),wavelength:c/frequency};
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

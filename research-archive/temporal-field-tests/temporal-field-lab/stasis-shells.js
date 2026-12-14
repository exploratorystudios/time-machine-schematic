'use strict';

// Spherical Israel junctions with Schwarzschild vacuum gaps. Geometric
// masses below are GM/c² in metres, and stresses use surface energy units.
const stasisShells=(()=>{
  const presets={
    nested:{name:'16 shells, evenly doubled',count:16,u:.60,ratio:2},
    compact:{name:'63 shells, closer spacing',count:63,u:.632,ratio:1.09},
    breathing:{name:'16 shells, breathing exterior',count:16,u:.60,ratio:2,stroke:.3,properSpeed:.1},
    radiation:{name:'16 shells with held radiation',count:16,u:.60,ratio:2,radiationFraction:.7},
    light:{name:'8 radiation-only shells',count:8,ratio:2,radiationFraction:1}
  };

  function staticInterface(uInside,uOutside,response,radiationFraction){
    const a=Math.sqrt(1-uInside), b=Math.sqrt(1-uOutside);
    const stress=(1/(a*b)-1)/4, jump=a-b, delta=(uOutside-uInside)/2;
    let supportStress=null;
    if(radiationFraction===1)response=.5;
    else if(radiationFraction){
      // Tangential null rays have p=σ/2. Both components conserve their own
      // surface energy under a radial perturbation, dσ/dR=−2(σ+p)/R.
      const supportFraction=1-radiationFraction;
      supportStress=(stress-.5*radiationFraction)/supportFraction;
      response=(.75*radiationFraction+response*supportFraction*(1+supportStress))/(1+stress);
    }
    // Dimensionless R² V'' with neighbouring Schwarzschild masses fixed.
    const first=-2*stress*jump, second=jump*(-2*stress+4*response*(1+stress));
    const curvature=-uOutside-uInside-((first-jump)**2+jump*(second-2*first+2*jump))/2
      -(delta/jump)**2*(6*(first/jump)**2-2*second/jump);
    return {lapse:b/a,stress,curvature,compactness:uOutside,supportStress};
  }

  function equilibrium(count,u=.6,ratio=2,response=.8,radiationFraction=0){
    let last=0;
    const interfaces=Array.from({length:count},()=>{
      const uInside=last/ratio;
      // The radiation-only shell fixes p/σ=1/2, so a*b=1/3.
      last=radiationFraction===1?1-1/(9*(1-uInside)):u;
      return staticInterface(uInside,last,response,radiationFraction);
    });
    return {interfaces,rate:interfaces.reduce((q,shell)=>q*shell.lapse,1),
      stress:Math.max(...interfaces.map(shell=>shell.stress)),
      curvature:Math.min(...interfaces.map(shell=>shell.curvature))};
  }

  function create(preset,innerRadius,c,G){
    const {name,count,u,ratio,stroke,properSpeed,radiationFraction=0}=presets[preset];
    const radii=Array.from({length:count},(_,j)=>innerRadius*ratio**j);
    const radius=radii.at(-1), fixedCount=stroke?count-1:count;
    const staticPart=equilibrium(fixedCount,u,ratio,radiationFraction ? .95 : .8,radiationFraction);
    const masses=radii.map((r,i)=>(staticPart.interfaces[i]?.compactness??u)*r/2), mass=masses.at(-1)*c*c/G;
    const base={name,radii,radius,mass,radiationFraction};
    // Normalize the innermost cavity clock to the time in the outermost
    // vacuum gap of the stationary subassembly.
    const lapse=[1];
    for(let i=fixedCount-1;i>=0;i--)lapse.unshift(lapse[0]*staticPart.interfaces[i].lapse);
    const insideRate=r=>{
      const index=radii.slice(0,fixedCount).findIndex(edge=>r<edge);
      if(index===0)return lapse[0];
      const region=index<0?fixedCount:index;
      return lapse[region]*Math.sqrt(1-2*masses[region-1]/r);
    };
    function staticFrame(fraction){
      const time=3600*fraction;
      return {time,elapsed:time*staticPart.rate,rate:staticPart.rate,radius,rateAt:insideRate};
    }
    if(!stroke)return {...base,period:3600,mean:staticPart.rate,range:[staticPart.rate,staticPart.rate],
      peakStress:staticPart.stress,compactness:Math.max(...staticPart.interfaces.map(s=>s.compactness)),
      supportTension:Math.max(...staticPart.interfaces.map(s=>Math.abs(s.supportStress??0))),
      curvature:staticPart.curvature,frame:staticFrame};

    function moving(angle){
      const r=radius*(1+stroke*Math.cos(angle)), v=-properSpeed*Math.sin(angle);
      const acc=-(properSpeed**2)/(radius*stroke)*Math.cos(angle);
      const mIn=masses.at(-2),mOut=masses.at(-1);
      const fIn=1-2*mIn/r,fOut=1-2*mOut/r,bIn=Math.sqrt(fIn+v*v),bOut=Math.sqrt(fOut+v*v);
      const tIn=bIn/fIn,tOut=bOut/fOut,match=tIn/tOut;
      const stress=((acc+mOut/r**2)/bOut-(acc+mIn/r**2)/bIn+(bOut-bIn)/r)*r/(2*(bIn-bOut));
      return {r,tIn,tOut,match,stress,rate:match*staticPart.rate,compactness:2*mOut/r};
    }
    const samples=4096, dAngle=2*Math.PI/samples, dProper=radius*stroke*dAngle/(c*properSpeed);
    const at=[moving(0)], times=[0], elapsed=[0];
    for(let i=1;i<=samples;i++){
      const next=moving(i*dAngle), prev=at[i-1];
      at.push(next);
      times.push(times[i-1]+dProper*(prev.tOut+next.tOut)/2);
      elapsed.push(elapsed[i-1]+dProper*staticPart.rate*(prev.tIn+next.tIn)/2);
    }
    const period=times.at(-1), mean=elapsed.at(-1)/period, rates=at.map(s=>s.rate);
    function frame(fraction){
      const time=fraction*period;
      let lo=0,hi=samples;
      while(hi-lo>1){const mid=(lo+hi)>>1;if(times[mid]>time)hi=mid;else lo=mid;}
      const a=(time-times[lo])/(times[hi]-times[lo]), m=moving((lo+a)*dAngle);
      return {time,elapsed:elapsed[lo]+a*(elapsed[hi]-elapsed[lo]),rate:m.rate,radius:m.r,
        stress:m.stress,compactness:m.compactness,rateAt:r=>r<m.r?insideRate(r)*m.match:Math.sqrt(1-2*masses.at(-1)/r)};
    }
    return {...base,period,mean,range:[Math.min(...rates),Math.max(...rates)],swingRadius:radius*(1-stroke),
      peakStress:Math.max(staticPart.stress,...at.map(s=>Math.abs(s.stress))),
      compactness:Math.max(...at.map(s=>s.compactness)),frame,breathing:true};
  }
  return {create,equilibrium};
})();
if(typeof module!=='undefined')module.exports=stasisShells;

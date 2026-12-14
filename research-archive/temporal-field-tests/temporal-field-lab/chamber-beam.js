'use strict';

// Geometry shared by the frequency sweep and the interactive field.
const chamberBeam = (() => {
  const tau=2*Math.PI, phi=(1+Math.sqrt(5))/2;
  const signs=[-1,1];
  const directions=signs.flatMap(a=>signs.flatMap(b=>[[0,a,b*phi],[b*phi,0,a],[a,b*phi,0]]))
    .map(p=>p.map(v=>v/Math.hypot(...p)));

  function directionAt([x,y,z],time,fastRocking=true) {
    const pitch=.16*Math.sin(tau*.1*time), yaw=fastRocking?.18*Math.sin(tau*.16*time):0;
    const side=x*Math.sin(yaw)+y*Math.cos(yaw);
    return [x*Math.cos(yaw)-y*Math.sin(yaw),side*Math.cos(pitch)-z*Math.sin(pitch),side*Math.sin(pitch)+z*Math.cos(pitch)];
  }

  // dOn² − dOff², used to evaluate 1/dOn − 1/dOff without subtracting
  // nearly equal potentials. The offset points from the probe to the source.
  function inverseDistanceChange(dOff,radialOffset,stroke) {
    const difference=stroke*(2*radialOffset+stroke);
    const dOn=Math.sqrt(dOff*dOff+difference);
    return -difference/(dOff*dOn*(dOff+dOn));
  }

  function frame(lab,study,selection,time) {
    const {lengthScale,mass,control,channel,selected}=selection;
    const radius=(selection.radiusM??study.radiusM)*lengthScale;
    const angle=tau*selected.frequencyHz*time;
    const sign=channel==='extraLagPerHour'?1:-1;
    const [cosine,sine]=study.coefficientsM;
    const geometryTime=selection.stationary?0:time;
    const local=lab.chamberLocal(geometryTime,lab.research.s,selection.pattern);
    const chambers=directions.map((vertex,j)=>{
      const direction=directionAt(vertex,geometryTime,!control);
      // cornerStroke: every chamber slides toward and away from the centre in step (Level 15's breathing Hyper Time Cube).
      const stroke=selection.stationary?0:selection.cornerStroke!=null?lengthScale*selection.cornerStroke*Math.sin(angle)
        :sign*lengthScale*(cosine[j]*Math.cos(angle)+sine[j]*Math.sin(angle));
      const center=direction.map(v=>v*(radius+stroke));
      const sources=local.map(part=>{
        const p=part.p.map((v,axis)=>v*lengthScale+radius*direction[axis]);
        return {off:p,on:p.map((v,axis)=>v+stroke*direction[axis]),radius:part.r*lengthScale,
          weight:lab.coefficient*mass/directions.length*part.share,type:part.type};
      });
      return {center,direction,stroke,sources};
    });
    const probes=['inside','target'].map(key=>({key,p:selected[key].positionM.map(v=>v*lengthScale)}));
    function sample([x,y,z],difference=true) {
      let loss=0;
      for(const {direction:[a,b,c],stroke,sources} of chambers)for(const source of sources){
        const p=difference?source.off:source.on;
        const dx=p[0]-x,dy=p[1]-y,dz=p[2]-z;
        const d=Math.sqrt(dx*dx+dy*dy+dz*dz);
        if(d<=source.radius)return null;
        if(difference){
          if(d<=source.radius+Math.abs(stroke)&&Math.hypot(source.on[0]-x,source.on[1]-y,source.on[2]-z)<=source.radius)return null;
          loss+=source.weight*inverseDistanceChange(d,dx*a+dy*b+dz*c,stroke);
        }else loss+=source.weight/d;
      }
      return loss;
    }
    const differenceScale=lab.coefficient*mass/directions.length*(selection.cornerStroke??study.maxStrokeM)*lengthScale/radius**2;
    return {chambers,probes,sample,radius,differenceScale};
  }

  return {directions,directionAt,inverseDistanceChange,frame};
})();

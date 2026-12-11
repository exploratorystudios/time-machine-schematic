'use strict';

// A blob worker keeps the same solver available when serving the static file locally.
function runStasisAnalysis(entries,{radius,includeSources=false},onResult,onFinish,onError){
  const constants={C:fieldLab.C,G:fieldLab.G,TAU:fieldLab.TAU};
  const body=[
    createEmittedPulse,createTemporalCrystal,createDesignedStructures,createStasisWave
  ].map(factory=>factory.toString()).join('\n')+`
    const engine=createStasisWave(${JSON.stringify(constants)},createEmittedPulse(),createTemporalCrystal(),600);
    self.onmessage=({data})=>{
      for(const [index,crystal] of data.entries.entries()){
        let result;
        try{
          result=engine.analyze(crystal,{radius:data.radius,radial:36,includeSamples:data.includeSources});
        }catch(error){result={invalid:error.message};}
        const transfer=result.sources?[result.sources.buffer]:[];
        self.postMessage({index,result},transfer);
      }
      self.postMessage({finished:true});
    };
  `;
  const url=URL.createObjectURL(new Blob([body],{type:'text/javascript'}));
  let worker;
  try{worker=new Worker(url);}finally{URL.revokeObjectURL(url);}
  const cancel=()=>worker.terminate();
  worker.onmessage=({data})=>{
    if(data.finished){cancel();onFinish();}
    else onResult(data.index,data.result);
  };
  worker.onerror=event=>{cancel();onError(event.message||'The analysis worker stopped.');};
  worker.postMessage({entries,radius,includeSources});
  return cancel;
}

// The resonance trace (the core's energy across ±span of the carrier) re-solves the structure at many
// frequencies; a worker keeps that off the page.
function runStasisSpectrum(crystal,{count=25,span=.01},onPoint,onError){
  const constants={C:fieldLab.C,G:fieldLab.G,TAU:fieldLab.TAU};
  const body=[createEmittedPulse,createTemporalCrystal,createDesignedStructures,createStasisWave].map(f=>f.toString()).join('\n')+`
    const engine=createStasisWave(${JSON.stringify(constants)},createEmittedPulse(),createTemporalCrystal(),600);
    self.onmessage=({data})=>{
      const {crystal,count,span}=data;
      for(let i=0;i<count;i++){
        const f=crystal.frequency*(1-span+2*span*i/(count-1));
        let core=0;try{core=engine.solve(crystal,f).core??0;}catch(error){}
        self.postMessage({f,core});
      }
      self.postMessage({finished:true});
    };
  `;
  const url=URL.createObjectURL(new Blob([body],{type:'text/javascript'}));
  let worker;
  try{worker=new Worker(url);}finally{URL.revokeObjectURL(url);}
  const cancel=()=>worker.terminate();
  worker.onmessage=({data})=>{if(data.finished)cancel();else onPoint(data);};
  worker.onerror=event=>{cancel();onError(event.message||'The resonance worker stopped.');};
  worker.postMessage({crystal,count,span});
  return cancel;
}

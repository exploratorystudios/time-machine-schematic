// Scan: does the chamber scalarize, and what does it cost to reach the 0.0086 room clock?
const {model,L,SUN,EARTH}=require('./st-chamber.cjs');
if(!globalThis.ND){globalThis.ND=+(process.env.ND||400);globalThis.NX=+(process.env.NX||500);}
const T=0.0086;
function scalarRoot(M,Ro){ // nonzero φ_R with φ(∞)=0, or null
  let prev=null;
  for(let i=0;i<40;i++){const x=0.002*1.2**i,r=M.integrate(x,Ro,T);if(!r){prev=null;continue;}
    if(prev&&Math.sign(prev.r.phiInf)!==Math.sign(r.phiInf)){let lo=prev.x,hi=x,flo=prev.r.phiInf;
      for(let j=0;j<32;j++){const mid=(lo+hi)/2,rm=M.integrate(mid,Ro,T);if(!rm)return null;if(Math.sign(rm.phiInf)===Math.sign(flo)){lo=mid;flo=rm.phiInf;}else hi=mid;}
      const ph=(lo+hi)/2;return {phiR:ph,...M.integrate(ph,Ro,T)};}
    prev={x,r};}
  return null;}
function sizeFor(M,branch,start=+(process.env.RO0||1.1)){ // smallest Ro (in L) where the room clock reaches T on this branch
  let last=null;
  for(let i=0;i<48;i++){const Ro=start*1.18**i;const r=branch==='gr'?M.integrate(0,Ro,T):scalarRoot(M,Ro);
    if(r&&r.clock<=T){ if(!last)return {...r,Ro}; let lo=last.Ro,hi=Ro;
      for(let j=0;j<18;j++){const mid=(lo+hi)/2,rm=branch==='gr'?M.integrate(0,mid,T):scalarRoot(M,mid);if(rm&&rm.clock<=T)hi=mid;else lo=mid;}
      const rr=branch==='gr'?M.integrate(0,hi,T):scalarRoot(M,hi);return rr?{...rr,Ro:hi}:null;}
    if(r)last={Ro,r};}
  return null;}
module.exports={scalarRoot,sizeFor};
if(require.main===module){
  const betas=(process.argv[2]||'-20,-10,-6,10,20,40').split(',').map(Number), S=(process.argv[3]||'0.088').split(',').map(Number);
  const combos=(process.argv[4]||'-0.9:0.9,-0.5:0.9,0:0.9,0.5:0.9,-0.9:0.6').split(',').map(c=>c.split(':').map(Number));
  console.log('β     κ(radial) λ(hoop) s    | crystal trace | plain GR: size, mass        | scalarized: size, mass,  φ_room, α at room wall / outer wall, A(φ_room)');
  for(const s of S)for(const [k,l] of combos){
    const CAP=process.env.CAP==='1';const M0=model(0,k,l,s);if(!M0){console.log(`κ ${k} λ ${l} s ${s}: no room wall possible`);continue;}const g=sizeFor(M0,'gr');
    for(const b of betas){const M=model(b,k,l,s,0.8,CAP);if(!M)continue;const z=sizeFor(M,'st');
      const gs=g?`${(g.Ro*L/1e3).toFixed(2)} km ${(g.M/SUN).toFixed(3)} Suns`:'none';
      const zs=z?`${(z.Ro*L/1e3).toFixed(2)} km ${(z.M/SUN).toFixed(3)} Suns  φ=${z.phiR.toFixed(3)}  α=${(b*z.phiR).toFixed(2)} / ${(b*z.phiOuter).toFixed(2)}  A=${Math.exp(b*z.phiR**2/2).toFixed(3)}`:'does not scalarize (or no 0.0086 design)';
      console.log(`${String(b).padStart(4)}  ${k.toFixed(1).padStart(5)}    ${l.toFixed(1).padStart(5)}  ${s}  | ${(M.tr/(1-0.8)).toFixed(2).padStart(5)}×E_m     | ${gs.padEnd(26)} | ${zs}`);}}
}

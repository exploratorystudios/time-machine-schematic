// For each design family: every scalarized solution (all roots of φ(∞) = 0) over a range of sizes, with its number of
// unstable scalar modes. Stable = 0. Then the stable branch is followed to the size where the room clock is 0.0086.
const {model,L,SUN,EARTH}=require('./st-chamber.cjs');globalThis.ND=+(process.env.ND||400);globalThis.NX=+(process.env.NX||500);
const T=0.0086;
function roots(M,Ro,cg=T){const out=[];let prev=null;
  for(let i=0;i<70;i++){const x=0.003*1.1**i,r=M.integrate(x,Ro,cg);if(!r){prev=null;continue;}
    if(prev&&Math.sign(prev.r.phiInf)!==Math.sign(r.phiInf)&&Math.abs(prev.r.phiInf)<5&&Math.abs(r.phiInf)<5){let lo=prev.x,hi=x,flo=prev.r.phiInf,ok=true;
      for(let j=0;j<34;j++){const mid=(lo+hi)/2,rm=M.integrate(mid,Ro,cg);if(!rm){ok=false;break;}if(Math.sign(rm.phiInf)===Math.sign(flo)){lo=mid;flo=rm.phiInf;}else hi=mid;}
      if(ok){const ph=(lo+hi)/2,rr=M.integrate(ph,Ro,cg);if(rr&&Math.abs(rr.phiInf)<1e-6)out.push({phiR:ph,...rr});}}
    prev={x,r};}
  return out;}
module.exports={roots};
if(require.main===module){
  const fam=(process.argv[2]||'-40,-0.9,0.9,0.088,0').split(';').map(t=>t.split(',').map(Number));
  for(const [b,k,l,s,cap] of fam){const M=model(b,k,l,s,0.8,!!cap);console.log(`\nβ ${b}, crystal (${k}, ${l}), s ${s}, wall charge ${cap?'capped by scalarization':'free'}`);
    const stable=[];
    for(let i=0;i<34;i++){const Ro=1.1*1.2**i;const rs=roots(M,Ro);if(!rs.length)continue;
      const desc=rs.map(q=>`φ_R ${q.phiR.toFixed(3)} clock ${q.clock.toExponential(2)} modes ${q.nodes}`).join(' | ');
      if(i%2===0||rs.some(q=>q.nodes===0))console.log(`  ${(Ro*L).toFixed(1).padStart(7)} m: ${desc}`);
      for(const q of rs)if(q.nodes===0)stable.push({Ro,...q});}
    // stable design at 0.0086: bracket in size along the stable branch
    let lo=null,hi=null;for(const q of stable){if(q.clock>T)lo=q;else if(!hi)hi=q;}
    if(!hi){console.log('  → no stable solution reaches 0.0086');continue;}
    if(!lo){console.log(`  → stable already below 0.0086 at the smallest size found (${(hi.Ro*L).toFixed(1)} m)`);continue;}
    let a=lo.Ro,bb=hi.Ro,best=null;for(let j=0;j<20;j++){const mid=(a+bb)/2,rs=roots(M,mid).filter(q=>q.nodes===0);if(!rs.length){a=mid;continue;}
      const q=rs.reduce((x,y)=>Math.abs(y.phiR-hi.phiR)<Math.abs(x.phiR-hi.phiR)?y:x);if(q.clock<=T){bb=mid;best={Ro:mid,...q};}else a=mid;}
    if(best)console.log(`  → STABLE design at 0.0086: radius ${(best.Ro*L).toFixed(2)} m, outside ${(best.M/SUN).toFixed(5)} Suns, φ_R ${best.phiR.toFixed(4)}, A ${Math.exp(b*best.phiR**2/2).toFixed(4)}, clock ${best.clock.toFixed(5)}`);}
}

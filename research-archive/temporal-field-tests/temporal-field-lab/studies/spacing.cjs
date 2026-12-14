const L=require('./budget-lib.cjs');const E=5.97e24,G=6.674e-11,c=299792458;
const tc=require('/home/thewindmage/Documents/time-machine/tests/temporal-field-lab/temporal-crystal.js');
const r=p=>Math.hypot(p[0]-L.CEN[0],p[1],p[2]);
const outer=L.ref.filter(p=>r(p)>=11.5);
const args=process.argv.slice(2).map(a=>a.split(':').map(Number)); // spacing:radius:cavity[:pattern index]
const pats=['sc','bcc','fcc','diamond','mackay'];
for(const [d,R,cav,pi=0] of args){
  const crystal=tc.build({pattern:pats[pi],spacing:d,radius:R,cavity:cav,unit:'point',center:L.CEN});
  const keepOuter=outer.filter(q=>r(q)>R+0.5&&!crystal.some(p=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])<.8*d));
  for(const [lab,sites] of [['crystal only',crystal],['+ reflectors',crystal.concat(keepOuter)]]){
    const e=L.evaluate(sites);if(e.invalid){console.log(d,R,cav,lab,e.invalid);continue;}
    console.log(`${pats[pi]} d=${d} R=${R} cav=${cav} ${lab.padEnd(13)} ${String(sites.length).padStart(4)} units  power ${e.power.toExponential(2)} W  mass ${(e.mass/E).toPrecision(3)} Earths  2GM/Rc² ${(2*G*e.mass/(c*c*Math.max(R,46*(lab!=='crystal only')||R))).toFixed(3)}  weight ${e.weightRate.toFixed(3)}`);
  }
}

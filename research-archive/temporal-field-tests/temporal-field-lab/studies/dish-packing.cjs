// How tightly can N Temporal Emitters (18.62 m across) pack on a hemisphere around the focus? Repulsion relaxation on the
// unit hemisphere (z ≥ 0, emitters' centres allowed on the rim), best of several starts; reports the dish radius at which the
// closest pair just touches, and the focus amplitude relative to the area estimate R = 47.9 m (amplitude ∝ N/R).
const D=2*(7+2.31);
function relax(N,seed){let s=seed;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;
  let P=[...Array(N)].map(()=>{const z=rnd(),a=2*Math.PI*rnd(),r=Math.sqrt(1-z*z);return [r*Math.cos(a),r*Math.sin(a),z];});
  for(let it=0;it<4000;it++){const k=0.02*(1-it/4000)+1e-4,F=P.map(()=>[0,0,0]);
    for(let i=0;i<N;i++)for(let j=0;j<N;j++)if(i!==j){const d=P[i].map((v,a)=>v-P[j][a]),r=Math.hypot(...d);const f=1/r**12;for(let a=0;a<3;a++)F[i][a]+=f*d[a]/r;}
    const m=Math.max(...F.map(f=>Math.hypot(...f)));
    P=P.map((p,i)=>{let q=p.map((v,a)=>v+k*F[i][a]/m);if(q[2]<0)q[2]=0;const n=Math.hypot(...q);return q.map(v=>v/n);});}
  let dmin=9;for(let i=0;i<N;i++)for(let j=i+1;j<N;j++)dmin=Math.min(dmin,Math.hypot(...P[i].map((v,a)=>v-P[j][a])));return {P,dmin};}
const out={};
for(const N of [48,66]){let best=null;for(const seed of [1,7,42,99,1234,5555])
  {const r=relax(N,seed);if(!best||r.dmin>best.dmin)best=r;}
  const R=D/best.dmin,est=Math.sqrt(N*Math.sqrt(3)/2*D*D/(2*Math.PI));
  console.log(`N=${N}: closest pair ${best.dmin.toFixed(3)} R → dish radius ${R.toFixed(1)} m (area estimate ${est.toFixed(1)} m); focus amplitude ${(N/R/(48/47.9)*0.86).toFixed(2)}× the old compact laser`);
  out[N]={R,P:best.P.map(p=>p.map(v=>+v.toFixed(5)))};}
require('fs').writeFileSync('dish-packing.json',JSON.stringify(out));

// The passenger in a massive-scalar room. Inside the room ∇²φ = m²φ, so φ grows from the centre outward and ordinary matter
// (the passenger couples with α = βφ like everything else) is pulled by c²·α·∇φ. Tidal pull head-to-foot for a 2 m body.
const {model,L}=require('./st-chamber.cjs');globalThis.ND=800;globalThis.NX=2000;const {roots}=require('./st-stable.cjs');const c=299792458;
function tidal(b,r){const P=r.room.pts;const at=x=>{const q=P.reduce((a,p)=>Math.abs(p[0]-x)<Math.abs(a[0]-x)?p:a);return c*c*b*q[1]*q[2]/L;};return Math.abs(2*at(1/L));}
const cases=[['Candidate 1',-40,-.9,.9,.088,0,21.83,.4037],['Candidate 3',-40,-.9,.6,.003,1,29.80,.3332]];
for(const [n,b,k,l,s,cap,R,ph] of cases)for(const rng of [1e6,2000,200,20,10]){globalThis.MS=L/rng;const M=model(b,k,l,s,.8,!!cap);
  const rs=roots(M,R/L).filter(q=>q.nodes===0);const q=rs.reduce((a,x)=>!a||Math.abs(x.phiR-ph)<Math.abs(a.phiR-ph)?x:a,null);
  if(!q){console.log(`${n}, range ${rng} m: no stable scalarized solution at ${R} m`);continue;}
  const r=M.integrate(q.phiR,R/L,.0086);console.log(`${n}, range ${String(rng).padStart(7)} m: φ centre ${q.phiR.toFixed(4)}, clock ${q.clock.toExponential(2)}, tidal head-to-foot ${tidal(b,r).toExponential(2)} m/s²  (≈ ${(tidal(b,r)/9.81).toExponential(1)} g)`);}

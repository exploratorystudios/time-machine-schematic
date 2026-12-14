// Which solution does the chamber actually reach? Fill it quasi-statically: hold the final size, raise the energy density s
// from 1/1000 of its final value, and list every solution (φ = 0 included) with its unstable-mode count at each step.
// The outer wall is priced at the clock rate the state actually has (iterated), not the final 0.0086.
const {model,L}=require('./st-chamber.cjs');const {roots}=require('./st-stable.cjs');globalThis.ND=400;globalThis.NX=500;
const cases={c1:[-40,-0.9,0.9,0.088,0,21.83],c2:[-10,-0.9,0.6,0.088,0,25.26],c3:[-40,-0.9,0.6,0.003,1,43.32]};
function selfRoots(M,Ro){let cg=0.0086,out=[];for(let it=0;it<3;it++){const rs=roots(M,Ro,cg);if(!rs.length)break;out=rs;cg=Math.max(...rs.filter(q=>q.nodes===0).map(q=>q.clock),rs[0].clock);}
  // final pass: each root priced at its own clock
  return out.map(q=>{let c=q.clock,p=q.phiR,r=q;for(let k=0;k<3;k++){const x=M.integrate(p,Ro,c);if(!x)break;r={...x,phiR:p};c=x.clock;}return r;});}
for(const key of (process.argv[2]||'c1,c2,c3').split(',')){const [b,k,l,sF,cap,Rm]=cases[key],Ro=Rm/L;console.log(`\n${key}: β ${b}, radius ${Rm} m, filling to s = ${sF}`);
  for(let i=0;i<=12;i++){const s=sF*Math.pow(1e-3,1-i/12),M=model(b,k,l,s,0.8,!!cap);
    let gr=null;if(!cap){let c=1;for(let it=0;it<4;it++){const x=M.integrate(0,Ro,c);if(!x){gr=null;break;}gr=x;c=x.clock;}}
    const rs=selfRoots(M,Ro);
    console.log(`  s ${s.toExponential(2)}: φ = 0 ${cap?'not allowed (walls need charge)':gr?`clock ${gr.clock.toExponential(2)}, ${gr.nodes} unstable`:'collapses'} | scalarized: ${rs.length?rs.map(q=>`φ_R ${q.phiR.toFixed(3)} (${q.nodes?q.nodes+' unstable':'stable'}) clock ${q.clock.toExponential(2)}`).join('; '):'none'}`);}}

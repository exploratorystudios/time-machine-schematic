// Resolution test for the moderate (uncapped-wall) scalarized designs.
const {model,L,SUN}=require('./st-chamber.cjs');
const cases=[[-20,-0.9,0.9,0.088],[-40,-0.9,0.9,0.088],[-10,-0.9,0.6,0.088],[-10,-0.9,0.9,0.088]];
for(const [b,k,l,s] of cases){const out=[];
  for(const [nd,nx] of [[400,500],[1500,1600],[5000,5000]]){globalThis.ND=nd;globalThis.NX=nx;delete require.cache[require.resolve('./st-scan.cjs')];
    const {sizeFor}=require('./st-scan.cjs');const z=sizeFor(model(b,k,l,s),'st');
    out.push(z?`${(z.Ro*L/1e3).toFixed(3)} km ${(z.M/SUN).toFixed(4)} Suns φ_R ${z.phiR.toFixed(4)} A ${Math.exp(b*z.phiR**2/2).toFixed(3)} clock ${z.clock.toFixed(5)}`:'none');}
  console.log(`β ${b}, κ ${k}, λ ${l}:\n   `+out.join('\n   '));}

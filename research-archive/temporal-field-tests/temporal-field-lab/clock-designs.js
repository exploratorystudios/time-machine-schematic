'use strict';

const clockDesigns = (() => {
  const L=fieldLab,E=levelEight,{G,C,TAU,coefficient}=L;
  const PC=3.0856775814913673e16;
  const staticLoss=u=>u/(1+Math.sqrt(1-u));
  const closePacking=Math.PI/(3*Math.SQRT2);
  const ringFactor=n=>Array.from({length:n-1},(_,i)=>1/(4*Math.sin(Math.PI*(i+1)/n))).reduce((a,b)=>a+b,0);

  // A hollow Einstein cluster. Between the two edges the geometrized
  // enclosed mass is k(r-a). Integrate d log(lapse)/d log(r) = m/(r-2m)
  // and match the clock at the outer edge to the Schwarzschild exterior.
  function cluster({suns,radius,hole,unit,beta,source:retuned='all'}) {
    const mass=suns*E.SUN, u=2*coefficient*mass/radius;
    const source=L.configuration(unit,beta,unit===1,retuned), inner=radius*hole;
    if(u>=1/3)return {valid:false,u,source,inner};
    // k = 1/2 is a removable singularity of the closed form; step around it.
    let k=u/(2*(1-hole));
    if(Math.abs(1-2*k)<1e-6)k*=1+2e-6;
    const logEdge=.5*Math.log1p(-u), denominator=1-2*k;
    const integral=r=>(k*Math.log(r/inner)+.5*Math.log1p(-2*k*(1-inner/r)))/denominator;
    const total=integral(radius);
    const loss=r=>{
      if(r>=radius)return staticLoss(u*radius/r);
      return -Math.expm1(logEdge-total+(r<=inner?0:integral(r)));
    };
    const atCenter=loss(0), outer=loss(radius), far=loss(10*radius);
    const betaOuter=Math.sqrt(u/(2*(1-u)));
    const betaAt=r=>{
      const compactness=u*radius*(r-inner)/(r*(radius-inner));
      return Math.sqrt(compactness/(2*(1-compactness)));
    };
    const density=mass/(4*Math.PI*inner**2*(radius-inner));
    const spacing=Math.cbrt(source.mass/density);
    const meanFreePath=spacing**3/(4*Math.PI*source.extent**2);
    const fill=4*Math.PI/3*(source.extent/spacing)**3;
    return {valid:true,u,loss,inner,outer,far,atCenter,betaOuter,betaAt,source,spacing,fill,meanFreePath,
      pathsPerLap:TAU*inner/meanFreePath};
  }

  function sparseRadius({suns,hole,unit,beta,source:retuned='all'},encounters) {
    const source=L.configuration(unit,beta,unit===1,retuned), mass=suns*E.SUN, count=mass/source.mass;
    const packing=source.extent*Math.cbrt(count/(3*closePacking*hole**2*(1-hole)));
    const encounter=source.extent*Math.sqrt(TAU*count/(hole*(1-hole)*encounters));
    return 1.001*Math.max(6*coefficient*mass,packing,encounter);
  }

  function ringWithRadius(c,r,primaryRadius=c.primaryRadius,bodyRadius=c.bodyRadius) {
    const omega=Math.sqrt(G*(c.primaryMass+c.m*ringFactor(c.count))/r**3);
    return {...c,r,omega,primaryRadius,bodyRadius,extent:r+bodyRadius,period:TAU/(c.count*omega),near:1.025*(r+bodyRadius)};
  }

  // Upper bound on the differential acceleration across a hosted body.
  // The norm of the Newtonian field derivative of each sphere outside it
  // is 2GM/d^3. Use the nearest point of the envelope for each derivative.
  function tide(c,r,bodyRadius,bindingMass) {
    let sources=c.primaryMass/(r-bodyRadius)**3;
    for(let j=1;j<c.count;j++)
      sources+=c.m/(2*r*Math.sin(Math.PI*j/c.count)-bodyRadius)**3;
    return 2*bodyRadius**3*sources/bindingMass;
  }

  function compactRing(c,primaryRadius,bodyRadius,bindingMass,budget) {
    let lo=Math.max(primaryRadius+1.15*bodyRadius,1.15*bodyRadius/Math.sin(Math.PI/c.count));
    let hi=Math.max(lo, c.r);
    while(tide(c,hi,bodyRadius,bindingMass)>budget)hi*=2;
    for(let iteration=0;iteration<60;iteration++){
      const mid=(lo+hi)/2;
      if(tide(c,mid,bodyRadius,bindingMass)>budget)lo=mid;else hi=mid;
    }
    const result=ringWithRadius(c,hi,primaryRadius,bodyRadius);
    return {...result,tide:tide(c,hi,bodyRadius,bindingMass)};
  }

  function orbitLoss(c) {
    const potential=coefficient*(c.primaryMass+2*c.m*ringFactor(c.count))/c.r;
    return E.join(potential,L.deficit(c.omega*c.r/C));
  }

  function coreLoss(c,centerFactor=1) {
    const own=c.primaryMass*coefficient/c.primaryRadius;
    const local=centerFactor===1?staticLoss(2*own):centerFactor*own;
    const companions=coefficient*c.count*c.m/Math.hypot(c.r,centerFactor===1?c.primaryRadius:0);
    return E.join(local,companions);
  }

  function alternatives(beta,budget,planetLoss,compactCore=true,source='all') {
    const base6=L.configuration(6,beta,false,source),base7=L.configuration(7,beta,false,source);
    const z=base7.primaryMass/(1.44*E.SUN);
    const whiteDwarfRadius=.0112*6.957e8*Math.sqrt(z**(-2/3)-z**(2/3));
    const six=compactRing(base6,base6.primaryRadius,base6.bodyRadius,base6.m,budget);
    const minimum=compactRing(base7,compactCore?whiteDwarfRadius:base7.primaryRadius,six.extent,six.primaryMass,budget);
    const own6=trialPair(six), own7=trialPair(minimum);
    let seven=minimum, nested=null;
    if(own6.pass&&own7.pass){
      // Order the candidates by the carried clock's lag, which increases at
      // smaller radii in this family. Try the strongest first.
      for(const factor of [1,1.12,1.25,1.4,1.6,1.85,2.2,2.6,3.2,4,5.5,8]){
        const orbit=ringWithRadius(minimum,minimum.r*factor);
        const coarse=ringTrial(six,128,24,orbit);
        if(coarse.gap<=0||coarse.drift>.02)continue;
        const fine=ringTrial(six,256,24,orbit);
        if(passes(coarse,fine)){
          seven={...orbit,tide:tide(orbit,orbit.r,six.extent,six.primaryMass)};
          nested={coarse,fine,factor};
          break;
        }
      }
    }
    return [
      {level:6,base:base6,alternate:six,own:own6,pass:own6.pass,baseSurface:coreLoss(base6),surface:coreLoss(six),
        center:coreLoss(six,2),basePlanet:E.join(planetLoss,orbitLoss(base6)),planet:E.join(planetLoss,orbitLoss(six))},
      {level:7,base:base7,alternate:seven,own:own7,nested,pass:nested!==null,baseSurface:coreLoss(base7),surface:coreLoss(seven),
        center:compactCore?coreLoss(seven,1+3.65375/2.71406):null,
        basePlanet:E.join(E.join(planetLoss,orbitLoss(base6)),orbitLoss(base7)),
        planet:E.join(E.join(planetLoss,orbitLoss(six)),orbitLoss(seven))},
    ];
  }

  function passes(coarse,fine) {
    return fine.gap>0&&coarse.gap>0&&fine.drift<=.02&&coarse.drift<=.02&&Math.abs(fine.drift-coarse.drift)<.002;
  }

  function trialPair(c) {
    const coarse=ringTrial(c,128),fine=ringTrial(c,256);
    return {coarse,fine,pass:passes(coarse,fine)};
  }

  // Independently integrate the perturbed circular point-mass ring in
  // units with G = M_primary = radius = 1. The primary can recoil.
  function ringTrial(c,steps,cycles=24,host=null) {
    const n=c.count, mu=c.m/c.primaryMass, speed=Math.sqrt(1+mu*ringFactor(n));
    const p=[[0,0,0]],v=[[0,0,0]],m=[1],radii=[c.primaryRadius/c.r];
    for(let j=0;j<n;j++){
      const a=TAU*j/n;
      p.push([Math.cos(a),Math.sin(a),0]);v.push([-speed*Math.sin(a),speed*Math.cos(a),0]);
      m.push(mu);radii.push(c.bodyRadius/c.r);
    }
    p[1][0]+=.0001;p[1][2]=.0001;
    const timeUnit=Math.sqrt(c.r**3/(G*c.primaryMass));
    const external=host?Array.from({length:host.count},(_,i)=>{
      const a=TAU*i/host.count, scale=host.r/c.r;
      return i?[scale*(Math.cos(a)-1),scale*Math.sin(a),host.m/c.primaryMass]:[-scale,0,host.primaryMass/c.primaryMass];
    }):[];
    for(const body of external)body.push(body[2]/Math.hypot(body[0],body[1])**3);
    let time=0;
    const advance=dt=>{
      for(let i=0;i<=n;i++)for(let j=0;j<3;j++)p[i][j]+=v[i][j]*dt/2;
      time+=dt/2;
      for(let i=0;i<=n;i++)for(let j=i+1;j<=n;j++){
        const dx=p[j][0]-p[i][0],dy=p[j][1]-p[i][1],dz=p[j][2]-p[i][2];
        const factor=dt/(dx*dx+dy*dy+dz*dz)**1.5;
        v[i][0]+=dx*factor*m[j];v[j][0]-=dx*factor*m[i];
        v[i][1]+=dy*factor*m[j];v[j][1]-=dy*factor*m[i];
        v[i][2]+=dz*factor*m[j];v[j][2]-=dz*factor*m[i];
      }
      if(host){
        const a=host.omega*timeUnit*time, ca=Math.cos(a),sa=Math.sin(a);
        for(const [x,y,mass,baseline] of external){
          const bx=x*ca-y*sa,by=x*sa+y*ca;
          for(let i=0;i<=n;i++){
            const dx=bx-p[i][0],dy=by-p[i][1],dz=-p[i][2];
            const factor=mass/(dx*dx+dy*dy+dz*dz)**1.5;
            v[i][0]+=dt*(dx*factor-bx*baseline);v[i][1]+=dt*(dy*factor-by*baseline);v[i][2]+=dt*dz*factor;
          }
        }
      }
      for(let i=0;i<=n;i++)for(let j=0;j<3;j++)p[i][j]+=v[i][j]*dt/2;
      time+=dt/2;
    };
    let drift=0,gap=Infinity;
    const nominal=2*Math.sin(Math.PI/n), dt=TAU/(steps*speed), w=1/(2-Math.cbrt(2));
    const distance=(i,j)=>Math.hypot(p[i][0]-p[j][0],p[i][1]-p[j][1],p[i][2]-p[j][2]);
    for(let i=0;i<=steps*cycles;i++){
      for(let j=1;j<=n;j++)drift=Math.max(drift,Math.abs(distance(j,j%n+1)/nominal-1));
      for(let j=0;j<=n;j++)for(let k=j+1;k<=n;k++)gap=Math.min(gap,distance(j,k)-radii[j]-radii[k]);
      if(gap<=0||i===steps*cycles)return {drift,gap:gap*c.r,cycles:i/steps};
      advance(dt*w);advance(dt*(1-2*w));advance(dt*w);
    }
  }

  function polygon(beta) {
    const source=L.configuration(7,beta), r=1.15*source.extent/Math.sin(Math.PI/12);
    const mass=12*source.mass;
    return {r,mass,loss:mass*coefficient/r};
  }

  // ---- Level 9: an Einstein cluster built from cubes ---------------------
  // Every cube is on its own circular orbit. Two circular orbits at the same
  // radius are great circles, and any two great circles cross. A layer at one
  // radius also cannot be filled with a smooth flow of orbits: a tangent
  // flow on a sphere must stop somewhere (the hairy-ball theorem). So each
  // radius carries one ring of cubes nose to tail, and rings sit one cube
  // width apart in radius, each tilted on two axes from the last. Rings at
  // different radii never touch, so the design is collision-free.
  //
  // Mass a radius can hold: dM/dr = 2πr·m_cube/d² (d = cube clearance width).
  // In geometrized units m(r) = GM(r)/c², and every orbit must keep
  // 2m(r)/r below 1/3 (the lab's circular-orbit stability screen). The
  // deepest arrangement fills every lane until 2m/r reaches the screen, then
  // stays at the screen out to the edge:
  //   core (every lane full, density ∝ 1/r):   m = c(r² − a²)/2,   c = 2πG·m_cube/(c²d²)
  //   mantle (at the screen):   m = u·r/2
  // Clock rate: d ln α/dr = m/(r(r − 2m)), α(R) = √(1 − u). Orbit speed seen
  // by a held clock: β² = m/(r − 2m). A rider's rate is α√(1 − β²).
  function cubeCluster({size=10,margin=.2,unit=2,cavity=1000}={}) {
    const source=L.configuration(unit,0,unit===1), mc=source.mass, d=2*source.extent+margin;
    const u=(1-1e-6)/3, lane=TAU*G*mc/(C*C*d*d);
    const r1=(u/lane+Math.sqrt((u/lane)**2+4*cavity**2))/2, R=size*r1, a=cavity;
    const m=r=>r<=a?0:r<=r1?lane*(r*r-a*a)/2:u*r/2;
    const integrand=r=>{const mm=m(r);return mm/(r*(r-2*mm));};
    // Integrate inward on a log grid from R to the cavity.
    const N=4000, grid=[], logA=Math.log(a), logR=Math.log(R);
    let lnAlpha=.5*Math.log1p(-u);
    grid.push([R,lnAlpha]);
    for(let i=N-1;i>=0;i--){
      const r0=Math.exp(logA+(logR-logA)*(i+1)/N), r=Math.exp(logA+(logR-logA)*i/N), mid=Math.sqrt(r0*r);
      // Simpson in r over each log step.
      lnAlpha-=(r0-r)/6*(integrand(r0)+4*integrand(mid)+integrand(r));
      grid.push([r,lnAlpha]);
    }
    grid.reverse();
    const lnAt=r=>{
      if(r>=R)return .5*Math.log1p(-u*R/r);
      if(r<=a)return grid[0][1];
      const x=(Math.log(r)-logA)/(logR-logA)*N, i=Math.min(N-1,Math.floor(x)), f=x-i;
      return grid[i][1]*(1-f)+grid[i+1][1]*f;
    };
    const loss=r=>-Math.expm1(lnAt(r));
    const betaAt=r=>{const mm=m(r);return r<=a?0:Math.sqrt(mm/(r-2*mm));};
    const riderLoss=r=>{const b=betaAt(r);return -Math.expm1(lnAt(r)+.5*Math.log1p(-b*b));};
    let rider={r:R,loss:riderLoss(R)};
    for(let i=1;i<=400;i++){const r=Math.exp(Math.log(a*1.01)+(logR-Math.log(a*1.01))*i/400), l=riderLoss(r);if(l>rider.loss)rider={r,loss:l};}
    const mass=m(R)*C*C/G, cubes=mass/mc, rings=(R-a)/d;
    const period=r=>TAU*r/(C*betaAt(r)*(1-loss(r)));
    // Tidal stretch across one cube against the cube's own pull, at the
    // deepest point of the mantle (largest GM/r³).
    const rho=source.extent, tide=(u*C*C/(r1*r1))*rho/(G*mc/(rho*rho));
    return {valid:true,u,R,inner:a,outer:loss(R),atCenter:loss(0),loss,betaAt,betaOuter:betaAt(R),m,riderLoss,rider,
      source,unit,d,lane,core:r1,size,mass,cubes,rings,perRing:TAU*R/d,coreRings:(r1-a)/d,period,tide,
      fill:d/(2*r1),spacing:d,meanFreePath:Infinity,pathsPerLap:0};
  }

  // ---- Level 10: a held well with a counter-rotating ring stack ---------
  // Clock rate α(r) for any enclosed geometrized mass m(r) with zero radial
  // stress: d ln α/dr = m/(r(r − 2m)), matched to Schwarzschild at R.
  function lapseTable(m,a,R) {
    const N=4000, logA=Math.log(a), logR=Math.log(R), uEdge=2*m(R)/R, f=r=>{const mm=m(r);return mm/(r*(r-2*mm));};
    const grid=new Float64Array(N+1);
    let ln=.5*Math.log1p(-uEdge);grid[N]=ln;
    for(let i=N-1;i>=0;i--){
      const r0=Math.exp(logA+(logR-logA)*(i+1)/N), r=Math.exp(logA+(logR-logA)*i/N), mid=Math.sqrt(r0*r);
      ln-=(r0-r)/6*(f(r0)+4*f(mid)+f(r));grid[i]=ln;
    }
    return r=>{
      if(r>=R)return .5*Math.log1p(-uEdge*R/r);
      if(r<=a)return grid[0];
      const x=(Math.log(r)-logA)/(logR-logA)*N, i=Math.min(N-1,Math.floor(x)), t=x-i;
      return grid[i]*(1-t)+grid[i+1]*t;
    };
  }
  // The well: a ball of the Level 4 diamond lattice, held by a mechanism
  // with tangential stress only. Equilibrium needs p_t/ρ = m/(2(r − 2m)).
  // Relativity's stress limit p_t ≤ ρ allows 2m/r up to 0.8 at the edge;
  // "half" keeps p_t ≤ ρ/2 (2m/r ≤ 2/3). An optional held mantle keeps
  // 2m/r at that value out to size × the ball's radius (density ∝ 1/r²).
  // The cavity is a tenth of the ball's radius.
  // The stack: N coaxial rings, each sliding at `step` (×c) on the one
  // inside it. Rapidities add, so the top ring has γ = cosh(N·artanh(step)).
  // A twin stack runs the other way, so the net spin is zero.
  // The rider's clock rate is α(cavity)/γ.
  function heldStack({hold='limit',size=1,layers=10,step=.3,margin=.2,layout='coaxial',turn=0}={}) {
    const planet=L.configuration(4,0), rho=planet.density, cube=L.configuration(2,0,false);
    const u=hold==='limit'?.8:2/3, k=8*Math.PI*G*rho/(3*C*C), h=.1;
    const ball=Math.sqrt(u/(k*(1-h**3))), a=h*ball, R=size*ball;
    const m=r=>r<=a?0:r<=ball?k*(r**3-a**3)/2:u*r/2;
    const lnAt=lapseTable(m,a,R), loss=r=>-Math.expm1(lnAt(r));
    const alpha=Math.exp(lnAt(0)), phi=Math.atanh(step), gamma=Math.cosh(layers*phi);
    const speeds=Array.from({length:layers},(_,i)=>Math.tanh((i+1)*phi));
    // Stacks. Coaxial: two mirrored stacks about one axis, just above and
    // below the equator. Shell: three mirrored pairs in the X–Y, Y–Z and
    // Z–X planes through the center, 120° apart in phase, like the chamber's
    // three pairs. Every stack occupies its own band of radii, and inside a
    // band each ring is one cube clearance outside the last, so no two rings
    // ever meet where their planes cross. Drawn radii are spread out.
    const d=2*cube.extent+margin, stack=.6*a;
    const specs=layout==='shell'
      ?[0,1,2].flatMap(p=>[1,-1].map(sign=>({plane:['xy','yz','zx'][p],sign,phase:p*TAU/3,lift:0,pair:p})))
      :[1,-1].map(sign=>({plane:'xy',sign,phase:0,lift:sign*.12*a,pair:0}));
    const bands=specs.length, lo=layout==='shell'?.32:.45;
    const stacks=specs.map((spec,b)=>({...spec,band:b,
      radii:speeds.map((_,i)=>stack+(b*layers+i)*d),
      shown:speeds.map((_,i)=>layout==='shell'?stack*(lo+(1-lo)*(b*layers+i+1)/(bands*layers)):stack*(lo+(1-lo)*(i+1)/layers))}));
    const lap=i=>TAU*stacks[0].radii[i]/(C*speeds[i]*alpha);
    const riderLoss=-Math.expm1(lnAt(0)-Math.log(gamma));
    const mass=m(R)*C*C/G, stress=r=>{const mm=m(r);return r<=a?0:mm/(2*(r-2*mm));};
    // Temporal field for clocks riding the rings. At true scale a stack is
    // only layers × 18.4 m thick, so its drawn band ramps rapidity smoothly
    // from 0 at its inner edge to N·φ at its top ring.
    const inPlane=(p,plane)=>plane==='xy'?[Math.hypot(p[0],p[1]),p[2]]:plane==='yz'?[Math.hypot(p[1],p[2]),p[0]]:[Math.hypot(p[2],p[0]),p[1]];
    const ridingLoss=p=>{
      const r=Math.hypot(...p);
      if(r>a)return loss(r);
      let best=0;
      for(const st of stacks){
        const [rho2,off]=inPlane(p,st.plane), gap=st.shown.length>1?st.shown[1]-st.shown[0]:.05*stack, start=st.shown[0]-gap;
        const x=(rho2-start)/gap, thick=layout==='shell'?.05*a:.2*a;
        if(Math.abs(off-(layout==='shell'?0:0))>thick||x<0||x>layers+.5)continue;
        best=Math.max(best,Math.min(x,layers)*phi);
      }
      return best?-Math.expm1(lnAt(0)-Math.log(Math.cosh(best))):loss(r);
    };
    // Each ring of cubes: proper spacing d, so 2πrγ/d cubes, each with
    // energy γ·m. Static tide of a ring at the center, in clock-rate units:
    // (G·E/(2c⁴r³))(3nnᵀ − I). Summed over the stacks.
    const nAxis={xy:[0,0,1],yz:[1,0,0],zx:[0,1,0]}, H=[[0,0,0],[0,0,0],[0,0,0]];
    let ringEnergy=0;
    for(const st of stacks)st.radii.forEach((r,i)=>{
      const g=Math.cosh((i+1)*phi), E=TAU*r*g/d*g*cube.mass*C*C, w=G*E/(2*C**4*r**3), n=nAxis[st.plane];
      ringEnergy+=E;
      for(let x=0;x<3;x++)for(let y=0;y<3;y++)H[x][y]+=w*(3*n[x]*n[y]-(x===y?1:0));
    });
    const tide=Math.max(...H.flat().map(Math.abs));
    // ---- Dual-axis turning ------------------------------------------------
    // turn = the frame's largest speed at the riders' distance (× c). Coaxial:
    // the whole two-stack assembly turns as one frame, Q = Rz(ωτ)·Rx(ωτ).
    // Its stacks spin oppositely, so tilting it needs no net torque. Shell:
    // each stack turns on its own pair of axes (X–Y pair: Z then X; Y–Z: X
    // then Y; Z–X: Y then Z), twins in opposite senses. Every ring has its
    // own radius, so tilting never makes rings meet. τ is cavity time.
    const rot=(axis,t)=>{const c=Math.cos(t),s=Math.sin(t);return axis==='x'?[[1,0,0],[0,c,-s],[0,s,c]]:axis==='y'?[[c,0,s],[0,1,0],[-s,0,c]]:[[c,-s,0],[s,c,0],[0,0,1]];};
    const mul=(A,B)=>A.map(r=>[0,1,2].map(j=>r[0]*B[0][j]+r[1]*B[1][j]+r[2]*B[2][j]));
    const apply=(M,v)=>M.map(r=>r[0]*v[0]+r[1]*v[1]+r[2]*v[2]);
    const axes={xy:['z','x'],yz:['x','y'],zx:['y','z']};
    const top=stacks[0], reach=Math.hypot(top.radii.at(-1),top.lift);
    const lapLocal=TAU*top.radii[0]/(C*speeds[0]);
    const omega=turn?turn*C/(Math.SQRT2*reach):0, turns=omega?omega*lapLocal/TAU:0, turnSpeed=turn;
    const frameQ=(st,tau)=>{
      if(!omega)return [[1,0,0],[0,1,0],[0,0,1]];
      const a=(layout==='shell'?st.sign:1)*omega*tau, [p,q]=axes[layout==='shell'?st.plane:'xy'];
      return mul(rot(p,a),rot(q,a));
    };
    const basisOf={xy:[[1,0,0],[0,1,0],[0,0,1]],yz:[[0,1,0],[0,0,1],[1,0,0]],zx:[[0,0,1],[1,0,0],[0,1,0]]};
    // Rider on stack 0's top ring: γ = γ_u·γ_w·(1 + u·w), u the frame's
    // velocity at the rider, w the ring's velocity measured in the frame.
    const riderAt=(tau,theta0)=>{
      const [e1,e2,n]=basisOf[top.plane], r=top.radii.at(-1), bw=speeds.at(-1), th=theta0+top.sign*bw*C/r*tau;
      const local=[0,1,2].map(k=>r*(Math.cos(th)*e1[k]+Math.sin(th)*e2[k])+top.lift*n[k]);
      const tangent=[0,1,2].map(k=>top.sign*(-Math.sin(th)*e1[k]+Math.cos(th)*e2[k]));
      const Q=frameQ(top,tau), x=apply(Q,local), w=apply(Q,tangent).map(v=>v*bw);
      let u=[0,0,0];
      if(omega){const hh=1e-3/omega, A=frameQ(top,tau+hh), B=frameQ(top,tau-hh), xa=apply(A,local), xb=apply(B,local);u=[0,1,2].map(k=>(xa[k]-xb[k])/(2*hh*C));}
      const uu=u[0]**2+u[1]**2+u[2]**2, ww=bw*bw, uw=u[0]*w[0]+u[1]*w[1]+u[2]*w[2];
      return 1/Math.sqrt(1-uu)/Math.sqrt(1-ww)*(1+uw);
    };
    let sum=0,count=0,rateLo=Infinity,rateHi=-Infinity;
    const T=omega?TAU/omega:lapLocal;
    for(let j=0;j<16;j++)for(let i=0;i<256;i++){const g=riderAt(T*i/256,TAU*j/16);sum+=1/g;count++;}
    const span=2*Math.max(T,lapLocal);
    for(let i=0;i<4096;i++){const g=riderAt(span*i/4096,0), rate=alpha/g;rateLo=Math.min(rateLo,rate);rateHi=Math.max(rateHi,rate);}
    const riderRate=alpha*sum/count, riderLossTurned=1-riderRate, riderWobble=omega?(rateHi-rateLo)/2:0;
    // Net spin: the twin of every stack turns the other way.
    return {valid:true,hold,u,R,ball,inner:a,outer:loss(R),atCenter:loss(0),loss,alpha,ridingLoss,
      betaAt:()=>0,source:cube,unit:2,mass,density:rho,size,layers,step,phi,gamma,speeds,stack,stacks,layout,d,
      radii:stacks[0].radii,shown:stacks[0].shown,riderLoss:riderLossTurned,riderLossStill:riderLoss,riderWobble,
      motionLoss:1-riderRate/alpha,turn,turnSpeed,turns,omega,turnPeriod:omega?TAU/omega/alpha:0,frameQ,basisOf,apply,gap:2/(Math.exp(2*layers*phi)+1),
      peakStress:stress(ball),stretch:gamma,lap,ringEnergy,tide,centerWobble:0,
      fill:0,meanFreePath:Infinity,pathsPerLap:0};
  }

  return {PC,closePacking,cluster,sparseRadius,alternatives,ringTrial,polygon,cubeCluster,heldStack};
})();

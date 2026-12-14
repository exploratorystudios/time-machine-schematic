// Does the passenger survive the plain-gravity swings from the wall chambers (3–5e-16, flux-passenger.cjs)?
// What a body feels is the TIDAL acceleration (the difference across it; a uniform push is not felt). Exact lattice sum
// (4.6 cm spacing, ~10⁸ chambers, all breathing in step = worst case), evaluated along four body orientations.
const n0=[1,.6,.35].map(v=>v/Math.hypot(1,.6,.35)),K4=(x,y,z,r2)=>(x**4+y**4+z**4)/(r2*r2)-0.6;
const C=chm=>2.36e-21/K4(...n0,1)*(chm/5.05e6)*(0.0267/1.75)**4;
const c=299792458,f=3.2797e9,w=2*Math.PI*f,a=c/f/2,N=Math.ceil(12/a),h=0.01;
const dirs=[[1,0,0],[0,0,1],[1,1,1].map(v=>v/Math.sqrt(3)),n0];
const pts=[[0,0,0]];for(const e of dirs)for(const s of [1,1+h,-1,-1+h])pts.push(e.map(v=>v*s));
const D=new Float64Array(pts.length),cw=C(2.7e20),cc=C(4.3e19);
for(let i=-N;i<=N;i++)for(let j=-N;j<=N;j++)for(let k=-N;k<=N;k++){const x=i*a,y=j*a,z=k*a,r=Math.sqrt(x*x+y*y+z*z);if(r<5||r>12)continue;
  const q=r<7.28?cw*Math.exp(-50.6*(7.28-r)/2.28):cc;if(Math.abs(q)<1e-40)continue;
  for(let p=0;p<pts.length;p++){const dx=pts[p][0]-x,dy=pts[p][1]-y,dz=pts[p][2]-z,r2=dx*dx+dy*dy+dz*dz;D[p]+=q*K4(dx,dy,dz,r2)/(r2*r2*Math.sqrt(r2));}}
let worst=0;for(let d=0;d<4;d++){const b=1+4*d,gHead=c*c*(D[b+1]-D[b])/h,gFoot=c*c*(D[b+3]-D[b+2])/h;worst=Math.max(worst,Math.abs(gHead-gFoot));}
const dmax=Math.max(...[...D].map(Math.abs)),xi=worst/w**2,v=worst/w,I=0.5*1000*1540*v*v;
console.log(`clock swing in the passenger's space: centre ±${Math.abs(D[0]).toExponential(2)}, largest within 1 m ±${dmax.toExponential(2)}`);
console.log(`tidal acceleration head-to-foot (2 m body, worst of 4 orientations): ±${worst.toExponential(2)} m/s², oscillating at ${(f/1e9).toFixed(2)} GHz`);
console.log(`stretch of the body: ±${xi.toExponential(2)} m   (an atom is 1e-10 m across)`);
console.log(`sound power driven into tissue ≤ ${I.toExponential(2)} W/m²; medical ultrasound limit 7,200 W/m² → ${(7200/I).toExponential(1)}× below`);
console.log(`shift of the passenger's own clock per swing: ±${(dmax/w).toExponential(2)} s`);

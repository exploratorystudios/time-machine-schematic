// Plain-gravity swing at the passenger from the room wall + inner crystal chambers (ℓ=4 near fields, ∝ K4(n̂)/d⁵).
// Per-chamber strength from flux-levels.cjs: 5,050 t, R=1.75 m gives 2.36e-26 at 10 m along n=(1,.6,.35)/|…|.
// Wall chambers: 2.7e20 kg (522 Earths / 1.14e7), R=2.67 cm; their breath follows the local wave, which falls
// 25.3 e-folds through the 2.28 m wall, so their energy in flux falls 50.6 e-folds. Inner crystal 7.28–12 m: full breath.
const n0=[1,.6,.35].map(v=>v/Math.hypot(1,.6,.35)),K4=(x,y,z,r)=>(x**4+y**4+z**4)/r**4-0.6;
const C=chm=>2.36e-21/K4(...n0,1)*(chm/5.05e6)*(0.0267/1.75)**4;
const a=299792458/3.2797e9/2,N=Math.ceil(12/a);let uni=0,chk=0,rms=0;
for(let i=-N;i<=N;i++)for(let j=-N;j<=N;j++)for(let k=-N;k<=N;k++){const x=i*a,y=j*a,z=k*a,r=Math.hypot(x,y,z);if(r<5||r>12)continue;
  const wgt=r<7.28?Math.exp(-50.6*(7.28-r)/2.28):1, m=r<7.28?2.7e20:4.3e19, v=C(m)*wgt*K4(x,y,z,r)/r**5;
  uni+=v;chk+=((i+j+k)&1?-1:1)*v;rms+=v*v;}
console.log('passenger swing: all in step',Math.abs(uni).toExponential(2),' neighbours alternating',Math.abs(chk).toExponential(2),' random phases (rms)',Math.sqrt(rms/2).toExponential(2));

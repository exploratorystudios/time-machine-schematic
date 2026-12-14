// Temporal Laser rebuilt at real size. One Temporal Emitter at the 7 m cube radius is 18.6 m across (7 m + a 2.31 m chamber
// envelope, each side) and radiates 4.47/2.66 = 1.68× the 4.83 m emitter (emitter-geometry.cjs). Each emitter is steered
// (timed) so its wave arrives at the focus in step; amplitude at the focus = Σ S/distance. Old compact laser: 48 points on
// 3 m / 6 m rings, focus 24 m ahead, ±6.66e-11 (flux-levels.cjs). One 4.83 m emitter's far field: ψ·r = S = 2.8e-11 m.
const S=2.8e-11,boost=4.47/2.66,D=2*(7+2.31),hexArea=Math.sqrt(3)/2*D*D;
const sum=pts=>pts.reduce((t,d)=>t+S*boost/d,0);
const old=[...Array(24)].flatMap((_,k)=>[Math.hypot(3,24),Math.hypot(6,24)]).reduce((t,d)=>t+S/d,0);
const r1=24*D/(2*Math.PI),r2=r1+D;   // two rings in one plane, emitters touching
const flat=sum([...Array(24)].flatMap(()=>[Math.hypot(r1,24),Math.hypot(r2,24)]));
const Fdish=Math.sqrt(48*hexArea/(2*Math.PI)),dish=sum(Array(48).fill(Fdish));
console.log(`emitter at 7 m cube radius: ${D.toFixed(1)} m across`);
console.log(`old compact laser (points 3 m apart, impossible at real size): focus ±${old.toExponential(2)} at 24 m`);
console.log(`real size, two touching rings (${r1.toFixed(0)} m and ${r2.toFixed(0)} m), focus 24 m ahead: ±${flat.toExponential(2)}  (${(flat/old).toFixed(2)}× old)`);
console.log(`real size, hemispherical dish of radius ${Fdish.toFixed(1)} m around the focus: ±${dish.toExponential(2)}  (${(dish/old).toFixed(2)}× old)`);
console.log(`emitters a dish needs to match the old focus: ${Math.ceil(48*(old/dish)**2)} (a dish's amplitude grows as √N, since its radius grows as √N)`);

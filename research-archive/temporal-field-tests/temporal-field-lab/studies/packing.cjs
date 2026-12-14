// Do the parts physically fit where the wave optics puts them?
const env=1.75+0.25+0.07*Math.cbrt(2/3)*5;            // farthest reach of a base chamber: sphere centre at 2.0 m + sphere radius
const W=2*env,wall=3.0,crys=2.818,cube=2*(4.83+env),cube7=2*(7+env);
console.log(`base chamber reaches ${env.toFixed(2)} m from its centre: ${W.toFixed(2)} m across at full breath`);
console.log(`outer-wall sheet spacing λ/2 = ${wall} m → units must shrink to ${(wall/W).toFixed(3)}× (scaled to the local wave everywhere)`);
console.log(`crystal spacing ${crys} m → base chambers at ${(crys/W).toFixed(3)}×, or Hyper Time Cubes (${cube.toFixed(1)} m across) at ${(crys/cube).toFixed(3)}×`);
console.log(`Hyper Time Cube: icosahedron edge 1.0515 × 4.83 m = ${(1.0515*4.83).toFixed(2)} m vs ${W.toFixed(2)} m chambers → fits; at 7 m: ${(1.0515*7).toFixed(2)} m → fits; emitter ${cube7.toFixed(1)} m across`);
for(const k of [wall/W,crys/W,crys/cube])console.log(`scale ${k.toFixed(3)}: breathing ±${(0.25*k).toFixed(3)} m, peak speed ${(0.262*k).toFixed(3)}c, Strong-Wave charge per kg needed × √scale = ${Math.sqrt(k).toFixed(2)}`);

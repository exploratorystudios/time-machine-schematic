// Table of the best pure-tone unit vs room size kL (outer radius × k): F = k·b²·Rmin (dimensionless).
// Mass of a unit ∝ 1/(b²Rmin) = k/F. Also the old linear sine model's value for comparison.
const S=require('./stroke.cjs');const fs=require('fs');const k=1;
const rows=[];
for(const kL of [.4,.55,.7,.85,1,1.2,1.4,1.6,1.8,2.0,2.3,2.6,2.9,3.2,3.6,4.0,4.4]){
  const t=S.best(k,kL);const R=Math.min(2.08,.6*kL),x=Math.min(.524,kL-R),J1=Math.sin(R)/(R*R)-Math.cos(R)/R,old=(x*J1)**2*R;
  const row={kL,F:t?t.f:null,oldF:old,b:t&&t.b,kRmin:t&&t.rmin,kRmax:t&&t.rmax,speed:t&&t.bmax,eta:t&&t.eta,a:t&&t.a};rows.push(row);
  console.log(`kL ${kL}: best F ${t?t.f.toExponential(3):'-'} (old sine model ${old.toExponential(3)}, ratio ${t?(t.f/old).toFixed(2):'-'}) b ${t?t.b.toFixed(4):''} kR ${t?t.rmin.toFixed(2)+'–'+t.rmax.toFixed(2):''} speed ${t?t.bmax.toFixed(2):''}c η ${t?t.eta.toExponential(1):''}`);
  fs.writeFileSync('stroke-table.json',JSON.stringify(rows));
}

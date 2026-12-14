// Room-wall face of the final calm-room chamber, built from real temporal-charge chambers (same method as
// focus-wall.cjs): a sheet that reflects totally, each chamber re-throwing f = kψ_i d²/(2π); mass ≥ 2GQ²/(Rmin c²).
const fs=require('fs');
const G=6.674e-11,c=299792458,EARTH=5.97e24,sig=16*Math.PI*G/c**2;
const spec=JSON.parse(fs.readFileSync('final_chamber.json','utf8'));
const tab=JSON.parse(fs.readFileSync('stroke-table.json','utf8')).filter(r=>r.F);{let mx=0;for(const r of tab){mx=Math.max(mx,r.F);r.F=mx;}}
const Fof=kL=>{for(let i=1;i<tab.length;i++)if(kL<=tab[i].kL){const a=tab[i-1],b=tab[i],t=(Math.log(kL)-Math.log(a.kL))/(Math.log(b.kL)-Math.log(a.kL));return Math.exp(Math.log(a.F)*(1-t)+Math.log(b.F)*t);}return tab[tab.length-1].F;};
const R=spec.waves_start_m, uE=0.8*spec.density_at_wave_start_kg_m3*c*c, fE=50e6, wE=2*Math.PI*fE, kE=wE/c;
const psiE=Math.sqrt(32*Math.PI*G*uE)/(c*wE), psiI=psiE/Math.SQRT2;
console.log(`face at ${R.toFixed(1)} m: wave energy ${uE.toExponential(2)} J/m³, local 50 MHz, field swing ψ ${psiE.toExponential(2)}`);
for(const kd of [1,1.5,2,2.5,Math.PI]){
  const d=kd/kE,kL=.45*kd,Fv=Fof(kL),fz=kE*psiI*d*d/(2*Math.PI);
  const m=2*G*(4*Math.PI*fz/sig)**2*kE/(Fv*c*c),N=4*Math.PI*R*R/(d*d),Mw=m*N;
  console.log(`  spacing ${d.toFixed(2)} m: ${N.toExponential(2)} chambers × ${(m/EARTH).toExponential(2)} Earths = ${(Mw/EARTH).toExponential(3)} Earths; 2GM/Rc² of the wall alone ${(2*G*Mw/(c*c*R)).toFixed(3)}`);
}
console.log(`dominant-energy floor used in the design: ${spec.room_wall_mass_earths.toFixed(0)} Earths`);

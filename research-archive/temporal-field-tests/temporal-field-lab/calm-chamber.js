'use strict';

// Level 15's calm-room Time Stasis Chamber (studies/ground-truth.md §9, option A). Every clock rate comes from the
// exact static general-relativity solve exported by studies/calm_export.py (calm-chamber-data.js): the whole
// chamber at each fill level, and each part on its own. Nothing here is a weak-field estimate.
const calmChamber=(()=>{
  const D=calmChamberData, inv=D.inventory, R=D.radii, lnR0=Math.log(R[0]), step=Math.log(R[1]/R[0]);
  const SUP={'-':'⁻',0:'⁰',1:'¹',2:'²',3:'³',4:'⁴',5:'⁵',6:'⁶',7:'⁷',8:'⁸',9:'⁹'};
  // Plain digits up to a trillion; beyond that, scientific notation (3.0 × 10⁴⁶).
  const fmt=(n,d=3)=>{if(Math.abs(n)<1e12)return Number(n.toPrecision(d)).toLocaleString('en-US');
    const [m,e]=n.toExponential(d-1).split('e');return m+' × 10'+String(Number(e)).split('').map(c=>SUP[c]).join('');};
  const parts={
    'calm-core':{n:8,name:'Stasis Core',short:'the calm room',
      info:'The passenger’s room: 5 m in radius, empty, held perfectly still. Alone it is just a room, so its clock runs at 1 s/s. Inside the finished chamber it sits in the middle of everything, and general relativity guarantees that energy held evenly all round a hollow pulls on nothing inside it: no force and no tide, only a slower clock. This ideal cavity is vacuum. Leakage and the response to loading remain open.'},
    'calm-wall':{n:9,name:'Room wall',short:'blocking Temporal Reflector',
      info:'The room’s wall, '+fmt(inv.wall_thickness)+' m thick, from 5 m out to '+fmt(inv.waves_start)+' m. It is a stack of new base Time Chambers tuned to the waves’ local '+fmt(inv.face_GHz)+' GHz and shrunk so neighbours fit half a wavelength apart: about 4.6 cm across, breathing radius about 1.7 cm (0.651 of the size that would breathe at that frequency on its own; the holding machinery drives them at 3.28 GHz). The shielding estimate aims to cut the swing from '+fmt(inv.face_swing,2)+' to 10⁻¹⁶, about '+Math.round(inv.block_efolds)+' e-folds, in the design budget. It weighs '+fmt(inv.wall_earths)+' Earths ('+fmt(inv.face_chambers,2)+' chambers in the face): the Strong-Wave Law’s price for throwing back waves this intense, more than relativity’s minimum for holding their push. Alone, its own weight slows the room to '+fmt(D.alone.wall[0],3)+' s/s.'},
    'calm-crystal':{n:10,name:'Load-bearing Temporal Crystal',short:fmt(inv.waves_start)+' m to '+fmt(inv.outer_radius/1e3)+' km',
      info:'The Temporal Crystal around the room: about '+fmt(inv.crystal_chambers,2)+' chambers, each sized to the local wavelength, weighing '+fmt(inv.crystal_earths)+' Earths in all. It holds the stored waves, and it also carries load: its stresses stay 10% inside relativity’s limit (no part may push or pull harder than its own energy density). That stiffness is what makes the chamber compact. In the minimum-wall comparison, the waves-only design is about 19 times wider than the modeled load-bearing version. Alone, held by its machinery, it slows the room to '+fmt(D.alone.crystal[0],3)+' s/s.'},
    'calm-waves':{n:11,name:'Stored temporal waves',short:'80% of the energy',
      info:'The temporal waves held in the crystal: '+fmt(inv.wave_earths)+' Earths of energy ('+fmt(inv.wave_energy_J,2)+' J), 70% of the chamber’s mass-energy (80% of what lies between the walls). Energy digs the temporal well, so this is what makes the room’s time slow. The waves keep their frequency as seen from far away ('+fmt(inv.far_MHz)+' MHz), so locally they speed up as they fall in: 50 MHz at the outer wall, '+fmt(inv.face_GHz)+' GHz at the room wall. Alone (if something held them) they would slow the room to '+fmt(D.alone.waves[0],3)+' s/s.'},
    'calm-outer':{n:12,name:'Outer wall',short:'Temporal Reflector of 50 MHz chambers',
      info:'The outer wall at '+fmt(inv.outer_radius/1e3)+' km: '+fmt(inv.outer_chambers,2)+' new base Time Chambers at 50 MHz, half a wavelength (3 m) apart, keeping the waves in. Full-size chambers are 4.61 m across and would not fit, so these are built at 0.651 scale: 3.0 m across, breathing ±0.16 m at a peak 0.17c. The Strong-Wave wall mass is unchanged. '+fmt(inv.outer_earths)+' Earths (Strong-Wave Law). Alone it slows the room to '+fmt(D.alone.outer[0],4)+' s/s.'},
    'calm-lasers':{n:13,name:'Temporal Lasers',short:'eight inward drives',
      info:'Eight Temporal Lasers point inward from the outer wall. The ideal energy budget gives '+fmt(inv.fill_seconds)+' s at '+fmt(inv.power_W,1)+' W of useful input. The laser mass is outside this static model. Press Play to step through the prescribed fill profiles.'},
    'calm-all':{n:14,name:'Time Stasis Chamber',short:'calm room, all parts',
      info:'Eight Temporal Lasers supply the waves stored between the room wall and outer wall. In the filled static model, the Stasis Core runs at '+fmt(inv.room_clock,3)+' s/s. The modeled structure has '+fmt(inv.total_mass_suns,3)+' Suns of mass and radius '+fmt(inv.outer_radius/1e3)+' km. Its peak compactness is '+fmt(inv.max_compactness,3)+'. With the waves off, the room runs at '+fmt(inv.off_clock,3)+' s/s. Loading and stability need their own evolution calculation.'},
  };
  const probes=[
    {key:'room',label:'Passenger (room centre)',r:0},
    {key:'face',label:'Room wall face ('+fmt(inv.waves_start)+' m)',r:inv.waves_start*1.0001},
    {key:'inner',label:'Inside the crystal (40 m)',r:40},
    {key:'mid',label:'Mid crystal (250 m)',r:250},
    {key:'outer',label:'Outer wall ('+fmt(inv.outer_radius/1e3)+' km)',r:inv.outer_radius*0.9999},
    {key:'outside',label:'Outside (3 km)',r:3000},
  ];
  function sample(arr,r){
    if(r<=R[0])return arr[0];
    const x=(Math.log(r)-lnR0)/step, i=Math.floor(x);
    if(i>=R.length-1){const a=arr[R.length-1], M=(1-a*a)*R[R.length-1]/2;return Math.sqrt(1-2*M/r);}
    const t=x-i;return arr[i]*(1-t)+arr[i+1]*t;
  }
  function create(part){
    const p=parts[part], filling=part==='calm-all'||part==='calm-lasers';
    const period=filling?2*inv.fill_seconds:10;
    const fillAt=t=>filling?Math.min(1,t/inv.fill_seconds):1;
    function rateAt(r,fill){
      if(part==='calm-core'||part==='calm-lasers')return 1;
      if(part==='calm-all'){
        const x=fill*(D.fills.length-1), i=Math.min(D.fills.length-2,Math.floor(x)), t=x-i;
        return sample(D.fillRates[i],r)*(1-t)+sample(D.fillRates[i+1],r)*t;
      }
      const key=part.slice(5), alone=D.alone[key];
      return sample(alone,r);
    }
    // Elapsed proper time of a held clock at r after t seconds of far-away time.
    function elapsed(r,t){
      const n=120;let s=0;
      for(let i=0;i<n;i++){const u=(i+.5)*t/n;s+=rateAt(r,fillAt(u));}
      return s*t/n;
    }
    return {part,...p,inv,period,fillAt,rateAt,elapsed,probes,
      energyAt:r=>sample(D.waveEnergy,r)};
  }
  return {parts,create,inventory:inv,probes};
})();

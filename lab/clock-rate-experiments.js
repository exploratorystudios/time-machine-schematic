'use strict';

const beamLagColumns={original:'extraLagPerHour',reversed:'phaseReversedExtraLagPerHour'};
function beamSelection() {
  const study=clockRateSweepData;
  const bench=element('beam-array').value==='bench';
  const control=element('beam-rocking').value==='control';
  const lengthScale=bench?study.benchLengthScale:1;
  const mass=bench?study.benchMassKg:study.massKg;
  const rateScale=(mass/study.massKg)/lengthScale;
  const probe=element('beam-probe').value;
  const channel=beamLagColumns[element('beam-phase').value];
  const rows=control?study.without016HzRocking:study.readings;
  const selected=rows.find(row=>row.frequencyHz===Number(element('beam-frequency').value));
  const loss=selected[probe][channel]*rateScale/3600;
  return {bench,control,lengthScale,mass,rateScale,probe,channel,rows,selected,loss};
}

// Level 13: the beam fired into a temporal crystal.
const crystalLevel=13, stasisLevel=14, chargeLevel=15;
// Level 15: the temporal-charge Time Chamber. The dropdown picks the single chamber or one of the searched structures.
const CHARGE_COMPONENTS=['chamber','hyper','emitter','laser'];
const CHARGE_NOTES={
  chamber:'The new base Time Chamber: the research Time Chamber rebuilt for temporal waves. Same Core Magnet, three Orbit Magnets and three sphere pairs, but the spheres carry temporal charge and all three pairs breathe in sync. The research chamber’s pairs breathe a third of a cycle apart, so their breathing cancels and it sends out no wave; in sync, it sends out a round breathing wave (the rings leaving it). The Core Magnet now resists any change in total volume (the coils), which puts 99% of the re-thrown wave into the round mode, and the Orbit Magnets levitate and spring the spheres. Breathing ±0.25 m at 1.75 m (98% of the strongest wave amplitude, 96% in power), 50 MHz, peaking at 0.26c. Shown at research size and the research weight of 5,050 t; in the stasis structures each chamber is sized to its gap (stroke up to 0.5 m) and weighs 0.04–11 Earths. Temporal charge is an assumption: it needs 1,700–1,000,000× the coupling Cassini allows ordinary matter.',
  hyper:'The Hyper Time Cube: twelve new base Time Chambers on the corners of an icosahedron, 7 m from the centre, drawn in the same scene as one chamber so every layer is here: temporal field, gravity, magnetic energy, magnetic interference and field lines. It breathes two ways at once: the spheres inside every chamber swell and shrink in sync, and the twelve chambers slide ±0.25 m toward and away from the centre, all in step (the same 0.26c peak as the spheres). At full stroke neighbours are still 7.1 m apart, so the 4.61 m chambers never touch. One breath is shown per cycle; really it is 50 million a second.',
  emitter:'The Temporal Emitter drives all twelve chamber centers inward and outward in step, with a separate sphere motion inside each chamber. This scene follows the outgoing wave using a single point source at 50 MHz. The 4.47× RMS amplitude comes from the separate fixed-center calculation.',
  laser:'Temporal Laser at real size: 48 Temporal Emitters (18.6 m across each) packed edge to edge on a hemispherical dish, 48.1 m from the focus. Every emitter is the same distance from the focus, so they all fire together and their waves arrive in step: 0.86× the focus of the old compact model (48 points on 3 m and 6 m rings, which can’t fit real emitters); 66 emitters on a wider dish match it fully. Two flat rings of real emitters would manage only 0.50×. Same beam scene and controls as Level 12 (studies/laser-real-size.cjs). Emitter strength rests on the assumed temporal charge.',
};
function applyChargeGeometry(){
  const value=element('charge-geometry').value, calm=value.startsWith('calm-'), unit=CHARGE_COMPONENTS.includes(value)||calm, d=stasisWave.designs[value];
  element('charge-gravity-control').hidden=unit||!d?.study;
  if(d){element('stasis-power').value=Math.log10(d.power).toFixed(2);element('stasis-tide-limit').value=15;element('stasis-rings').value=0;}
  element('charge-geometry-note').textContent=calm?'Part '+calmChamber.parts[value].n+' · '+calmChamber.parts[value].name+' · '+calmChamber.parts[value].short+'. The final design: every clock comes from an exact general-relativity solve (studies/ground-truth.md §9).':unit?CHARGE_NOTES[value]:(d?.info??'');
  // The parts reuse the lab's own scenes: Level 1's chamber (in sync), Level 12's icosahedron and its beam.
  if(value==='hyper')element('beam-mode').value='near';
  if(value==='emitter'){element('beam-mode').value='pulse';element('pulse-geometry').value='single';element('pulse-timing').value='flat';}
  if(value==='laser'){element('beam-mode').value='pulse';element('pulse-geometry').value='dish';element('pulse-timing').value='focus';element('pulse-frequency').value='50000000';}
  element('beam-mode-control').hidden=true;
  // The parts have no laser power to set; only the wave-solved structures use the operating point.
  element('crystal-controls').dataset.chargeHidden=unit?'1':'';
}
const crystalProbeOptions={
  13:[['core','Crystal core'],['front','Between beam and crystal'],['past','Past the crystal'],['side','Beside the crystal'],['behind','Behind the beam array']],
  14:[['core','Stasis core'],['rider','Core clock riding the rings'],['off','1.5 m off centre'],['surface','Crystal surface'],['outside','Outside the chamber']],
};
let crystalProbeLevel=13;
const crystalSharedInputs=['crystal-pattern','crystal-unit','crystal-spacing','crystal-cavity','crystal-radius',
  'crystal-strength','crystal-frequency','crystal-geometry','crystal-cancel','crystal-coupling','crystal-probe'];
const crystalSettingsByLevel=new Map();
function syncCrystalProbes(level) {
  if(level===crystalProbeLevel)return;
  crystalSettingsByLevel.set(crystalProbeLevel,crystalSharedInputs.map(id=>element(id).value));
  crystalProbeLevel=level;
  const select=element('crystal-probe');
  select.replaceChildren(...crystalProbeOptions[level].map(([value,label])=>new Option(label,value)));
  select.value='core';
  const saved=crystalSettingsByLevel.get(level);
  if(saved)crystalSharedInputs.forEach((id,i)=>{element(id).value=saved[i];});
  else if(level===14)applyStasisPreset(element('stasis-preset').value);
}
// Presets. design/lasers choose a searched structure and the laser discs; settings sets the power drawn
// (log₁₀ W), the sliding rings and the tide limit so each preset opens at a meaningful operating point.
// Designed structures: the clock lag per watt drawn is ×38 (shell) and ×12,500 (reflectors) that of
// plain crystal A, so each is run at the power that puts its held core just inside the weak-field
// screen (lag ≤ 0.05). Tide per unit of lag is nearly the same for every structure (≈ 8 × 10¹⁵ s⁻²),
// so at this depth any structure has a center tide near 4 × 10¹⁴ s⁻².
const designedBase={pattern:'sc',spacing:2.818,cavity:.5,geometry:'disk',frequency:50,arms:'off',set:'cube8',phasing:'bright'};
const stasisPresets={
  best:{...designedBase,design:'reflector',lasers:'mirror',settings:{power:45.6,rings:25,tide:15}},
  R:{...designedBase,design:'reflector',lasers:'mirror',settings:{power:45.6,rings:0,tide:15}},
  S:{...designedBase,design:'shell',lasers:'standard',settings:{power:48.1,rings:0,tide:15}},
  P:{...designedBase,design:'none',lasers:'standard',settings:{power:49.7,rings:0,tide:15}},
  M:{...designedBase,design:'none',lasers:'mirror',settings:{power:47,rings:0,tide:12.12}},
  A:{set:'cube8',phasing:'bright',pattern:'sc',spacing:2.818,cavity:.5,geometry:'rings',frequency:50,arms:'off'},
  T:{set:'cube8',phasing:'bright',pattern:'sc',spacing:2.818,cavity:.5,geometry:'cylinder',frequency:49.94,arms:'on'},
  B:{set:'ico12',phasing:'steady',pattern:'sc',spacing:2.76,cavity:.65,geometry:'disk',frequency:50,arms:'off'},
  C:{set:'cube8',phasing:'dark',pattern:'fcc',spacing:4.674,cavity:.81,geometry:'disk',frequency:50,arms:'off'},
  L:{set:'axes6',phasing:'steady',pattern:'sc',spacing:3.30,cavity:1.0,geometry:'disk',frequency:50,arms:'off'},
};
function stasisPresetConfig(base,preset){
  const {set,phasing,arms,frequency,settings,design='none',lasers='standard',...crystal}=preset;
  return {...base,...crystal,design,lasers,frequency:frequency*1e6,cancel:'off',
    stasis:{...base.stasis,set,phasing,arms,outer:'none',outerDistance:21}};
}
function writeStasisStructure(config) {
  const {pattern,unit,spacing,cavity,radius,strength,frequency,geometry,cancel,stasis}=config;
  const values={'crystal-pattern':pattern,'crystal-unit':unit,'crystal-spacing':spacing,'crystal-cavity':cavity,
    'crystal-radius':radius,'crystal-strength':strength,'crystal-frequency':frequency/1e6,'crystal-geometry':geometry,
    'crystal-cancel':cancel,'stasis-set':stasis.set,'stasis-phasing':stasis.phasing,'stasis-arms':stasis.arms,
    'stasis-outer':stasis.outer,'stasis-outer-distance':stasis.outerDistance,
    'stasis-design':config.design??'none','stasis-lasers':config.lasers??'standard'};
  for(const [id,value] of Object.entries(values))element(id).value=value;
}
// Focusing-lattice presets: the best chamber (temporal reflectors, mirror lasers, no rings: the being
// is held still) at the centre of a steering lattice. Values: log₁₀ focus, zone (m), storage (ms).
const focusPresets={focus:[7.78,1,5.15],'focus-stable':[1.34,1,5.15],'focus-deep':[12,1,5.15]};
function applyStasisPreset(key) {
  const focus=focusPresets[key], preset=stasisPresets[focus?'R':key];if(!preset)return;
  element('stasis-model').value=focus?'focus':'wave';
  writeStasisStructure(stasisPresetConfig({radius:11,unit:'point',strength:'5'},preset));
  const {power=47,rings=0,tide=12.12}=preset.settings??{};
  element('stasis-power').value=power;element('stasis-rings').value=rings;element('stasis-tide-limit').value=tide;
  if(focus){const [f,zone,storage]=focus;element('stasis-focus').value=f;element('stasis-focus-zone').value=zone;element('stasis-focus-storage').value=storage;}
}
function stasisCandidates(base){
  const a=stasisPresets.A,t=stasisPresets.T;
  const entries=[
    ...[
      ['Eight ring apertures, no arms',a],
      ['Eight ring apertures, 49.95 MHz',{...a,frequency:49.95}],
      ['Eight ring apertures, 49.96 MHz',{...a,frequency:49.96}],
      ['Eight ring apertures, 49.97 MHz',{...a,frequency:49.97}],
      ['Eight ring apertures, 49.98 MHz',{...a,frequency:49.98}],
      ['Eight disks, no arms',{...a,geometry:'disk'}],
      ['Eight disks with arms',{...a,geometry:'disk',arms:'on'}],
      ['Eight cylinders with arms, 49.94 MHz',t],
      ['Eight cylinders with arms, 49.93 MHz',{...t,frequency:49.93}],
      ['Eight cylinders with arms, 50 MHz',{...t,frequency:50}],
      ['Eight cylinders with arms, 2.814 m spacing',{...t,frequency:50,spacing:2.814}],
      ['Eight disks, dark-core phasing',{...a,geometry:'disk',phasing:'dark'}],
      ['Eight rings, steady phasing',{...a,phasing:'steady'}],
      ['Body-centred cubic, eight disks',{...a,geometry:'disk',pattern:'bcc',spacing:3.3}],
      ['Diamond, eight disks',{...a,geometry:'disk',pattern:'diamond',spacing:3.16}],
      ['Icosahedral lattice, eight disks',{...a,geometry:'disk',pattern:'mackay',spacing:3.5}],
      ['Twelve beams, steady phasing',stasisPresets.B],
      ['Face-centred cubic, dark core',stasisPresets.C],
      ['Six-axis geometry',stasisPresets.L],
      ['Compact symmetric sources, plain Crystal A',stasisPresets.M],
      ['Matched shell, 712 cubes',stasisPresets.S],
      ['Temporal reflectors, compact symmetric sources',stasisPresets.R]
    ].map(([label,preset])=>[label,stasisPresetConfig(base,preset)]),
    ['Current design',base]
  ];
  const seen=new Set();
  return entries.filter(([,config])=>{
    const key=stasisStructureKey(config);
    if(seen.has(key))return false;
    seen.add(key);return true;
  });
}
function stasisStructureKey(crystal){
  const {powerBudget,tideLimit,rings,gravity,...structure}=crystal.stasis;
  return JSON.stringify({...crystal,stasis:structure});
}
function crystalSelection() {
  const level=Number(element('level').value);
  if(level===chargeLevel){
    // Level 15 uses Level 14's clock list but none of its crystal settings or presets.
    const select=element('crystal-probe'), keys=crystalProbeOptions[14].map(([value])=>value);
    if([...select.options].map(o=>o.value).join()!==keys.join()){const value=select.value;select.replaceChildren(...crystalProbeOptions[14].map(([v,label])=>new Option(label,v)));select.value=keys.includes(value)?value:'core';}
    // A complete searched design: mirror-symmetric lasers at the 8 cube corners, all in phase, 50 MHz.
    const range=(id,lo,hi,fallback)=>Math.max(lo,Math.min(hi,numeric(id,fallback)));
    const crystal={pattern:'sc',unit:'point',spacing:1.4,radius:11,cavity:.5,strength:'5',frequency:50e6,geometry:'disk',cancel:'off',coupling:'energy',
      design:element('charge-geometry').value,lasers:'mirror',
      stasis:{set:'cube8',phasing:'bright',outer:'none',arms:'off',outerDistance:21,
        powerBudget:10**range('stasis-power',30,52,46.08),tideLimit:10**range('stasis-tide-limit',0,18,15),
        rings:Math.max(0,Math.min(25,Math.round(Number(element('stasis-rings').value)||0))),gravity:element('charge-gravity').value}};
    return {crystal,probe:element('crystal-probe').value,key:'crystal:'+JSON.stringify(crystal)};
  }
  syncCrystalProbes(level===stasisLevel?14:13);
  const strength=element('crystal-strength').value;
  const crystal={
    pattern:element('crystal-pattern').value,unit:element('crystal-unit').value,
    spacing:Math.max(1,Number(element('crystal-spacing').value)||3),
    radius:Math.max(3,Math.min(16,Number(element('crystal-radius').value)||11)),
    cavity:Math.max(0,Number(element('crystal-cavity').value)||0),
    strength,
    frequency:1e6*Math.max(10,Math.min(150,Number(element('crystal-frequency').value)||50)),
    geometry:element('crystal-geometry').value,cancel:element('crystal-cancel').value,coupling:element('crystal-coupling').value
  };
  if(level===stasisLevel){
    crystal.coupling='energy';
    crystal.design=element('stasis-design').value;crystal.lasers=element('stasis-lasers').value;
    crystal.stasis={set:element('stasis-set').value,phasing:element('stasis-phasing').value,
      outer:element('stasis-outer').value,arms:element('stasis-arms').value,outerDistance:Math.max(14,Math.min(24,Number(element('stasis-outer-distance').value)||20.5)),
      powerBudget:10**Math.max(30,Math.min(52,numeric('stasis-power',47))),
      tideLimit:10**Math.max(0,Math.min(18,numeric('stasis-tide-limit',12.12))),
      rings:Math.max(0,Math.min(25,Math.round(Number(element('stasis-rings').value)||0)))};
  }
  return {crystal,probe:element('crystal-probe').value,key:'crystal:'+JSON.stringify(crystal)};
}
function beamSceneSelection() {
  const level=Number(element('level').value);
  // Hyper-focus: the chamber scene as usual, plus the steering lattice around it. The focus settings
  // stay out of the key, so retuning them repaints without re-solving the chamber's waves.
  if(level===stasisLevel&&element('stasis-model').value==='focus'){
    const range=(id,lo,hi,fallback)=>Math.max(lo,Math.min(hi,numeric(id,fallback)));
    return {...crystalSelection(),focus:{focus:10**range('stasis-focus',0,14,7.78),zone:range('stasis-focus-zone',.1,100,1),
      storage:range('stasis-focus-storage',.01,1e5,5.15)/1000}};
  }
  if(level===stasisLevel&&element('stasis-model').value==='shells'){
    const shell={preset:element('stasis-shell-preset').value,innerRadius:Math.max(1,Math.min(10000,numeric('stasis-inner-radius',1)))};
    return {shell,probe:'shell-center',key:'shell:'+JSON.stringify(shell)};
  }
  // Level 15's parts: the base chamber is the regular Level 1 scene (no beam scene); the others are Level 12's.
  if(level===chargeLevel&&element('charge-geometry').value.startsWith('calm-')){
    const part=element('charge-geometry').value;
    return {calm:{part},probe:'room',key:'calm:'+part};
  }
  const chargePart=level===chargeLevel&&CHARGE_COMPONENTS.includes(element('charge-geometry').value);
  // Parts 1 and 2 (the base chamber and the Hyper Time Cube) are Level 1 scenes: every field layer, clock and field line.
  if(chargePart&&['chamber','hyper'].includes(element('charge-geometry').value))return null;
  if([crystalLevel,stasisLevel].includes(level)||level===chargeLevel&&!chargePart)return crystalSelection();
  if(element('beam-mode').value==='near'){
    const selection=beamSelection();
    const {bench,control,channel,selected}=selection;
    // The Hyper Time Cube breathes two ways at once: the spheres inside every chamber (pattern 'sync'), and the twelve
    // chambers themselves sliding ±0.25 m toward and away from the centre in step (the same 0.26c peak as the spheres;
    // at full stroke neighbours are still 7.1 m apart, so the 4.61 m chambers never touch).
    if(chargePart)return {...selection,pattern:'sync',radiusM:7,cornerStroke:.25,key:[bench,control,channel,selected.frequencyHz,'sync',7].join('/')};
    return {...selection,key:[bench,control,channel,selected.frequencyHz].join('/')};
  }
  const pulse={
    geometry:element('pulse-geometry').value,
    timing:element('pulse-timing').value,
    frequency:Number(element('pulse-frequency').value),
    coupling:element('pulse-coupling').value,
    cancel:element('pulse-cancel').value
  };
  return {pulse,probe:element('pulse-probe').value,key:JSON.stringify(pulse)};
}

{
  const study=clockRateSweepData;
  const targetRate=.01;
  const {original,reversed}=beamLagColumns;
  const frequencies=element('beam-frequency');

  function drawSweep(state) {
    const {ctx,w,h}=canvasContext('beam-chart');
    if(w<140||h<100)return;
    const {rows,probe,channel,selected,rateScale}=state;
    const left=57,right=w-16,top=32,bottom=h-34,middle=(top+bottom)/2;
    const minHz=Math.log10(rows[0].frequencyHz),maxHz=Math.log10(rows.at(-1).frequencyHz);
    const largest=Math.max(...rows.flatMap(row=>[Math.abs(row[probe][original]),Math.abs(row[probe][reversed])]))*rateScale;
    const span=largest*1.1;
    const x=f=>left+(right-left)*(Math.log10(f)-minHz)/(maxHz-minHz);
    const y=value=>middle-(middle-top)*value/span;
    ctx.font='11px system-ui';
    ctx.textBaseline='middle';
    ctx.textAlign='right';
    for(const level of [-largest,0,largest]){
      const py=y(level);
      line(ctx,[[left,py],[right,py]],level?'#27384d':'#5a718b');
      ctx.fillStyle='#b5c7d9';
      ctx.fillText(level?sci(level):'0',left-7,py);
    }
    ctx.textAlign='center';
    const ticks=(minHz<-1?[.02,.1,1,10,20]:[.16,.32,.6,2]).filter(f=>f>=rows[0].frequencyHz&&f<=rows.at(-1).frequencyHz);
    for(const tick of ticks){
      const px=x(tick);
      line(ctx,[[px,top],[px,bottom]],'#27384d');
      ctx.fillStyle='#b5c7d9';ctx.fillText(tick+' Hz',px,h-13);
    }
    line(ctx,[[x(selected.frequencyHz),top],[x(selected.frequencyHz),bottom]],'#566a80');
    for(const [index,key] of [original,reversed].entries()){
      const color=index?colors.magnetic:colors.gravity;
      for(const row of rows){
        const highlight=row===selected&&channel===key;
        disk(ctx,x(row.frequencyHz),y(row[probe][key]*rateScale),highlight?5:2.5,color,highlight?'#f1f5fd':undefined);
      }
      const legendX=left+index*92;
      disk(ctx,legendX,15,3,color);
      ctx.textAlign='left';
      ctx.fillStyle=color;
      ctx.fillText(index?'Reversed phase':'Original phase',legendX+8,15);
    }
  }

  function loadFrequencies() {
    const previous=Number(frequencies.value)||.32;
    const rows=element('beam-rocking').value==='control'?study.without016HzRocking:study.readings;
    frequencies.replaceChildren(...rows.map(row=>new Option(row.frequencyHz+' Hz',row.frequencyHz)));
    frequencies.value=String(rows.some(row=>row.frequencyHz===previous)?previous:.32);
  }

  function renderBeam() {
    const state=beamSelection();
    const {bench,control,lengthScale,mass,rateScale,probe,selected,rows,loss}=state;
    const position=Math.hypot(...selected[probe].positionM)*lengthScale;
    const direction=loss>0?'Loses ':loss<0?'Gains ':'Changes by ';
    element('beam-setup').textContent='12 chambers · '+rounded(mass)+' kg · '+distanceText(study.widthM*lengthScale)
      +' across the full motion envelope · clock '+distanceText(position)+' from center · averaged over '+study.periodSeconds+' s.'
      +(bench?' This scales the mass and dimensions of the prescribed motion and keeps its timing.':'');
    element('beam-rate').textContent=fractionText(loss)+' vs drive off';
    element('beam-effect').textContent=direction+lag(3600*Math.abs(loss))+' at '+selected.frequencyHz+' Hz'
      +(control?' with the 0.16 Hz rocking axis off.':'.');
    const table=element('beam-table');
    table.replaceChildren();
    for(const reading of rows){
      const row=table.insertRow();
      const heading=document.createElement('th');
      heading.scope='row';
      if(reading===selected){row.className='current';heading.setAttribute('aria-current','true');}
      heading.textContent=reading.frequencyHz+' Hz';
      row.append(heading);
      const measurement=reading[probe];
      row.insertCell().textContent=signedLag(measurement[original]*rateScale);
      row.insertCell().textContent=signedLag(measurement[reversed]*rateScale);
      row.insertCell().textContent=lag(measurement.amplitudeAtDriveFrequency*rateScale);
    }
    const {frequencyHz,firstZeroRadiusM,amplitudeForOneSecondLagPerHour}=study.scalarBeam;
    element('beam-hypothesis').textContent='In the hypothetical Bessel beam, the first radial null at '+selected.frequencyHz
      +' Hz is '+distanceText(firstZeroRadiusM*frequencyHz/selected.frequencyHz)
      +' from the axis at the same cone angle. The assumed linear clock response averages to zero each cycle. With an imposed square-root clock law, '
      +rounded(100*amplitudeForOneSecondLagPerHour)+'% wave amplitude produces one second of lag per hour. This assumes a separate propagating field and a clock coupling, both of which would need evidence.';
    drawSweep(state);
    if(beamView&&!beamView.pulse)setBeamScene(beamSceneSelection());
  }

  function setPresetValue(id,value,label) {
    const select=element(id),textValue=String(value);
    if(![...select.options].some(option=>option.value===textValue))select.add(new Option(label,value));
    select.value=textValue;
  }

  function openLevelTen(hold,{size,layers,step,family}) {
    element('stack-hold').value=hold;
    setPresetValue('stack-size',size,'Ball + held mantle to '+rounded(size)+'×');
    setPresetValue('stack-step',step,step.toFixed(6)+'c');
    element('stack-layers').value=layers;
    element('stack-family').value=family;
    element('stack-frame').value=family==='held'?'ball':'cavity';
    element('stack-turn').value='0';
    selectLevel(10);
    element('map-title').scrollIntoView({block:'center'});
  }

  function showClock(clock) {
    watchComparisonClock({reference:'Matched reference',...clock});
    if(clockFrame===null)element('clock-start').click();
  }

  function renderTargetDesigns() {
    const hold=element('rate-target-hold').value;
    const core=designs.heldStack({hold}),gamma=core.alpha/targetRate;
    // The constant-compactness mantle multiplies the core lapse by
    // size^(-u / (2*(1-u))). Solve for the size at the requested clock rate.
    const size=(core.alpha/targetRate)**(2*(1-core.u)/core.u);
    const well=designs.heldStack({hold,size});
    const layers=13,step=Math.tanh(Math.acosh(gamma)/layers);
    const rider=designs.heldStack({hold,layers,step});
    const acceleration=(gamma**2-1)*lab.C**2/rider.radii.at(-1)/9.80665;
    const boost=1/targetRate,beta=Math.sqrt(1-targetRate**2);
    const momentum=.1056583755*Math.sqrt(boost**2-1),radius=momentum/(.299792458*5);
    const restLife=2.1969811e-6,yearAtOneG=lab.C/9.80665/exact.YEAR;
    const entries=[
      {title:'Level 10 · Held cavity',label:'Held cavity',rate:well.alpha,requirements:distanceText(well.R)
        +' outer radius · '+rounded(well.mass/1.98847e36)+' million solar masses · '+rounded(size)+'× mantle · peak spherical compactness '+rounded(core.u)+'.',
        apply:()=>openLevelTen(hold,{size,layers:10,step:.3,family:'held'})},
      {title:'Level 10 · Top-ring rider',label:'Top-ring rider',rate:1-rider.riderLoss,requirements:distanceText(core.R)
        +' outer radius · '+rounded(core.mass/1.98847e36)+' million solar masses · '+layers+' rings at '+step.toFixed(6)
        +'c per layer · '+sci(acceleration)+' g proper acceleration.',
        apply:()=>openLevelTen(hold,{size:1,layers,step,family:'riding'})},
      {title:'Muon · 5 T ring',label:'Muon at γ = 100',rate:targetRate,requirements:rounded(radius)+' m ideal orbit radius · '
        +rounded(momentum)+' GeV/c momentum · '+rounded(1000*boost*restLife)+' ms mean lab lifetime.'},
      {title:'Straight coasting clock',label:'Coasting clock',rate:targetRate,requirements:(100*beta).toFixed(7)
        +'% of light speed. From rest at 1 g, reaching that speed takes '+rounded(yearAtOneG*Math.acosh(boost))
        +' years on board and '+rounded(yearAtOneG*Math.sqrt(boost**2-1))+' years in the starting frame.'}
    ];
    const table=element('rate-designs');
    table.replaceChildren();
    for(const entry of entries){
      const row=table.insertRow(),heading=document.createElement('th');
      heading.scope='row';
      heading.textContent=entry.title;
      row.append(heading);
      row.insertCell().textContent=entry.rate.toFixed(5)+' s/s';
      row.insertCell().textContent=entry.requirements;
      const actions=row.insertCell();
      if(entry.apply)actions.append(action('Apply preset',()=>{
        entry.apply();
        watchComparisonClock({title:entry.label+' preset',loss:1-entry.rate,reference:'Distant reference'},false);
      }));
      else actions.append(action('Compare clock',()=>showClock({title:entry.label,loss:1-entry.rate})));
    }
  }

  function action(label,onClick) {
    const button=document.createElement('button');
    button.type='button';
    button.textContent=label;
    button.addEventListener('click',onClick);
    return button;
  }

  element('beam-rocking').addEventListener('change',()=>{loadFrequencies();renderBeam();});
  for(const id of ['beam-array','beam-probe','beam-phase','beam-frequency'])element(id).addEventListener('change',renderBeam);
  for(const id of ['beam-mode','pulse-geometry','pulse-timing','pulse-frequency','pulse-coupling','pulse-cancel','pulse-probe',
    'crystal-pattern','crystal-unit','crystal-spacing','crystal-radius','crystal-cavity','crystal-strength','crystal-frequency','crystal-geometry','crystal-cancel','crystal-coupling','crystal-probe','stasis-set','stasis-phasing','stasis-power','stasis-tide-limit','stasis-rings','stasis-outer','stasis-outer-distance','stasis-arms','stasis-design','stasis-lasers','stasis-model','stasis-shell-preset','stasis-inner-radius','stasis-focus','stasis-focus-zone','stasis-focus-storage'])
    element(id).addEventListener('change',()=>{if(beamView)setBeamScene(beamSceneSelection());});
  for(const id of ['stasis-shell-scale','stasis-shell-field','calm-scale'])element(id).addEventListener('change',renderMap);
  element('stasis-preset').addEventListener('change',()=>{applyStasisPreset(element('stasis-preset').value);if(beamView)setBeamScene(beamSceneSelection());});
  // Turning a structure dial by hand on Level 14 leaves the named presets.
  for(const id of ['stasis-design','stasis-lasers','stasis-set','stasis-phasing','stasis-outer','stasis-outer-distance','stasis-arms','crystal-pattern','crystal-unit','crystal-spacing','crystal-cavity','crystal-strength','crystal-frequency','crystal-radius','crystal-geometry','crystal-cancel'])
    element(id).addEventListener('input',()=>{if(Number(element('level').value)===stasisLevel)element('stasis-preset').value='custom';});
  // Leaving the focus model, or retuning it by hand, leaves the named focus presets.
  for(const id of ['stasis-model','stasis-focus','stasis-focus-zone','stasis-focus-storage'])element(id).addEventListener('input',()=>{
    if(focusPresets[element('stasis-preset').value])element('stasis-preset').value='custom';});
  element('rate-target-hold').addEventListener('change',renderTargetDesigns);
  element('lab-analyses').addEventListener('toggle',()=>{
    if(!element('lab-analyses').open)return;
    drawSweep(beamSelection());
    renderTicking();
  });
  document.querySelector('header a[href="#ticking-title"]').addEventListener('click',()=>{element('lab-analyses').open=true;});
  if(element('lab-analyses').contains(element(location.hash.slice(1))))element('lab-analyses').open=true;
  window.addEventListener('resize',()=>drawSweep(beamSelection()));
  loadFrequencies();
  renderBeam();
  renderTargetDesigns();
  element('crystal-bragg').addEventListener('click',()=>{
    const lambda=lab.C/(1e6*Number(element('crystal-frequency').value||50));
    element('crystal-spacing').value=temporalCrystal.braggSpacing(element('crystal-pattern').value,lambda).toFixed(2);
    if(beamView)setBeamScene(beamSceneSelection());
  });
  element('crystal-optimize').addEventListener('click',optimizeCrystal);
  element('charge-geometry').addEventListener('change',()=>{applyChargeGeometry();selectLevel(chargeLevel);});
  for(const id of ['charge-gravity'])element(id).addEventListener('change',()=>{if(beamView)setBeamScene(beamSceneSelection());});
  // Entering Level 15 loads the chosen geometry's operating point before the scene is built.
  // Level 14's own power, tide limit and rings are kept aside while Level 15 uses the same inputs.
  let shownLevel=Number(element('level').value), level14Settings=null;
  const operatingInputs=['stasis-power','stasis-tide-limit','stasis-rings'];
  document.addEventListener('change',event=>{
    if(event.target.id!=='level')return;
    const next=Number(event.target.value);
    if(next===chargeLevel&&shownLevel!==chargeLevel){level14Settings=operatingInputs.map(id=>element(id).value);applyChargeGeometry();}
    else if(shownLevel===chargeLevel&&next!==chargeLevel&&level14Settings)operatingInputs.forEach((id,i)=>{element(id).value=level14Settings[i];});
    if(next!==chargeLevel){element('crystal-controls').dataset.chargeHidden='';element('beam-mode-control').hidden=false;}
    shownLevel=next;
  },true);
  if(Number(startLevel)===chargeLevel){level14Settings=operatingInputs.map(id=>element(id).value);applyChargeGeometry();shownLevel=chargeLevel;}
  if([beamLevel,crystalLevel,stasisLevel,chargeLevel].includes(Number(startLevel)))selectLevel(Number(startLevel));
}

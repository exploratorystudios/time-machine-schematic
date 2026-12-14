'use strict';
// Time Machine Toolkit: one library of every component, in the order they build up.
// Each entry opens the lab's own view of it (by setting the lab's controls), or the toolkit's own scene
// for parts the lab had no view of. Numbers match the explainer and studies/ground-truth.md.
(() => {
  const $=id=>document.getElementById(id);
  const EXPLAINER=document.body.dataset.explainer||'../../interplanetary-explainer-absurd/index.html';

  const GROUPS=[
    {title:'1 · The base Time Chamber',items:[
      {id:'core-magnet',see:'The base chamber with its Core Magnet lit (circled): the small red magnet at the very centre. Everything is drawn to scale. The grid curves toward slower clock readings; drag to turn it, scroll to zoom.',name:'Core Magnet',line:'The spinning magnet at the centre',kind:'part',
        view:{charge:'chamber',light:'core'},read:'step-1',
        what:'The middle of every Time Chamber: a magnet that spins on its long axis while that axis swings around a second one.',
        how:'In the ideal spring model it supplies a restoring force tied to the chamber’s size. The model sends about 99% of the scattered power into the in-sync breathing mode.',
        numbers:[['Job','volume spring'],['Round-wave share','99%']]},
      {id:'orbit-magnets',see:'The three Orbit Magnets lit (circled), the small blue magnets on tilted orbits around the centre. Drawn to scale; press Play to watch them move.',name:'Orbit Magnets',line:'Three electromagnets on tilted orbits',kind:'part',
        view:{charge:'chamber',light:'magnet'},read:'step-2',
        what:'Three smaller electromagnets, each on its own tilted orbit around the Core Magnet.',
        how:'The proposed magnets guide the Mass Spheres and help supply the spring force. The low-loss requirement belongs to the optical model. Performance at the proposed speed and load remains open.',
        numbers:[['Count','3'],['Required quality factor','≳ 3 × 10⁷']]},
      {id:'mass-spheres',see:'The six Mass Spheres lit (circled). Press Play: they swell outward and back together, and the grid pinches where clocks run slowest.',name:'Mass Spheres',line:'Six charged spheres in three pairs',kind:'part',
        view:{charge:'chamber',light:'body'},read:'new-base-chamber',assumed:true,
        what:'Six heavy spheres in three opposite pairs, the moving mass of the chamber.',
        how:'They carry temporal charge, which lets matter grab time’s own ripple. All three pairs breathe in sync, ±0.25 m around 1.75 m, so the whole chamber swells and shrinks at once.',
        numbers:[['Pairs','3, in sync'],['Breath','±0.25 m at 1.75 m'],['Rate','50 million per second'],['Peak speed','0.26 c']]},
      {id:'base-chamber',see:'The whole base chamber: Core Magnet in the middle, three Orbit Magnets, six Mass Spheres. Press Play to watch one breath.',name:'Base Time Chamber',line:'The brick everything is built from',kind:'assembly',
        view:{charge:'chamber'},read:'new-base-chamber',assumed:true,madeOf:['core-magnet','orbit-magnets','mass-spheres'],
        what:'Core Magnet, three Orbit Magnets and six Mass Spheres, breathing as one. The model gives this motion a coupling to an outgoing scalar wave.',
        how:'The chosen radius gives about 98% of the peak amplitude in the ideal spherical-source calculation. Relativity alone already makes it ripple: every half-breath swaps 1.6 × 10²² J between motion and the springs, and clocks inside swing by ±4 × 10⁻²². The prescribed Temporal Charge drives the extra wave in this model. The design doesn’t care about size: shrink it 10 times and it breathes 10 times faster. Every chamber in the final machine is this design, scaled to its wave.',
        numbers:[['Across','4.61 m'],['Mass (research size)','5,050 t'],['Frequency','50 MHz'],['Share of the best round wave','98%'],['Wave at 10 m','±2.5 × 10⁻¹²']]},
    ]},
    {title:'2 · Making temporal waves',items:[
      {id:'hyper-cube',see:'Twelve Time Chambers on the corners of an icosahedron, 7 m from the centre. Press Play: the spheres in every chamber breathe, and the chambers themselves slide in and out together. Drag to turn it.',name:'Hyper Time Cube',line:'12 chambers on an icosahedron',kind:'assembly',
        view:{charge:'hyper'},read:'hyper-time-cube',madeOf:['base-chamber'],
        what:'Twelve new base Time Chambers on the corners of an icosahedron (a D20 die), 7 m from its centre, in six opposite pairs.',
        how:'It breathes two ways at once: the spheres inside every chamber swell and shrink in sync, and the twelve chambers slide ±0.25 m toward and away from the centre, all in step. At full stroke neighbours are still 7.1 m apart, so nothing touches.',
        numbers:[['Chambers','12'],['Opposite pairs','6'],['Radius','7 m'],['Across','18.6 m']]},
      {id:'emitter',see:'One modeled Temporal Emitter. The rings show a burst of the assumed wave.',name:'Temporal Emitter',line:'A Hyper Time Cube breathing as one',kind:'part',
        view:{charge:'emitter',display:'pulse'},read:'one-emitter',madeOf:['hyper-cube'],assumed:true,
        what:'A Hyper Time Cube whose twelve chambers slide inward and outward in step. The spheres inside each chamber have their own breathing motion.',
        how:'The 4.47× RMS amplitude comes from the fixed-center approximation. This view shows the whole emitter as one point source to follow the outgoing wave.',
        numbers:[['Wave-model frequency','50 MHz'],['Nominal span','18.6 m'],['Fixed-center wave vs one chamber','4.47× RMS'],['Drive','prescribed Temporal Charge']]},
      {id:'temporal-laser',see:'48 emitters packed edge to edge on a hemispherical dish, all 48.1 m from the focus at its centre, drawn to scale. Brighter means stronger.',name:'Temporal Laser',line:'48 emitters on a dish',kind:'assembly',
        view:{charge:'laser',display:'beam'},read:'temporal-laser',madeOf:['emitter'],
        what:'48 Temporal Emitters, each 18.6 m across at nominal size, packed on a hemispherical dish 48.1 m in radius, with the focus at the dish’s centre.',
        how:'All 48 emitters pulse together, and equal path lengths bring the wave peaks together at the focus. Real emitters are too big for flat rings (those keep only 0.50× the focus); the dish keeps 0.86× of the compact point-source benchmark, and 66 emitters on a 57 m dish match it fully.',
        numbers:[['Emitters','48'],['Dish radius','48.1 m'],['Focus vs compact laser','0.86×'],['Full match','66 emitters']]},
      {id:'temporal-beam',see:'The dish firing. Press Fire pulse to watch the waves close in on the focus and travel on.',name:'Temporal Beam',line:'The laser firing',kind:'part',
        view:{level:12,beam:'pulse',display:'pulse'},read:'temporal-beam',madeOf:['temporal-laser'],
        what:'The stream of ripples a Temporal Laser sends out, squeezing into a 2.6 m spot at the focus and travelling on.',
        how:'The dish gives a localized focus. The sampled region behind it averages about 2% of focal intensity. Far away, about half the total power goes into the forward hemisphere.',
        numbers:[['Focus spot','2.6 m (half power)'],['Behind dish','2% of focal peak, sampled region'],['Frequency','50 MHz']]},
    ]},
    {title:'3 · Holding the waves',items:[
      {id:'temporal-crystal',see:'One beam driving a Temporal Crystal. The waves pile up in its hollow core, far brighter than the beam alone.',name:'Temporal Crystal',line:'Hyper Time Cubes on a hollow grid',kind:'assembly',
        view:{level:13},read:'temporal-crystal',madeOf:['hyper-cube'],assumed:true,
        what:'Scaled Hyper Time Cubes occupy fixed sites on a 3D grid. They fill a ball 22 m across with a hollow middle. The 50 MHz wave comes from the laser and scatters off the fixed sites.',
        how:'Each cube throws back a little of any passing wave. At the right frequency all those little bounces pile up in the hollow core: a resonance, about 200 times the bare beam.',
        numbers:[['Spacing (one beam)','3.16 m'],['Across','22 m'],['Build-up at 50 MHz','~217×']]},
      {id:'crystal-a',see:'Temporal Crystal A with eight lasers. Brighter means more stored wave energy; the core is the brightest spot.',name:'Temporal Crystal A',line:'The crystal tuned for eight lasers',kind:'assembly',
        view:{level:14,preset:'P'},read:'tune-crystal',madeOf:['temporal-crystal','temporal-laser'],
        what:'The Temporal Crystal retuned for eight lasers on the corners of a cube: 250 Hyper Time Cubes, 2.82 m apart, in the same 22 m ball. Each cube is built at 0.151 scale, 2.82 m across, so neighbours just touch.',
        how:'A sharp optimum: at 2.75 or 2.9 m the core gets about ten times less. Every later structure starts from it.',
        numbers:[['Cubes','250'],['Spacing','2.818 m'],['Cube scale','0.151 (2.82 m across)'],['Lasers','8, cube corners']]},
      {id:'mirror-laser',see:'Eight inward aiming directions around Temporal Crystal A, shown with compact wave sources.',name:'Eight Temporal Lasers at Crystal A',line:'One inward laser along each cube diagonal',kind:'assembly',
        view:{level:14,preset:'M'},read:'mirror-laser',madeOf:['temporal-laser','crystal-a'],
        what:'Eight of the same Temporal Laser point at the crystal from the corners of an imaginary cube.',
        how:'The 96 m common radius is an area estimate for the full apertures. This scene uses compact sources to compare wave patterns.',
        numbers:[['Directions','8'],['Nominal shared radius','≈96 m']]},
      {id:'mantle',see:'Crystal A wrapped in the Temporal Mantle (violet cubes). Compare its core with Temporal Crystal A’s: same lasers, far more energy.',name:'Temporal Mantle',line:'Echoes timed to land in step',kind:'part',
        view:{level:14,preset:'S'},read:'temporal-mantle',madeOf:['crystal-a'],stepping:true,
        what:'462 stationary Hyper Time Cubes go just outside the 250 in Crystal A. The Mantle runs from about 11 to 19 m from the center.',
        how:'The added cubes send some outward waves back in step. Shift them by 37.5 cm and a radial round trip gains an eighth of a wavelength. The modeled clock drag per watt drops to 0.25 times the bare crystal result.',
        numbers:[['Added cubes','462'],['Core energy, same drive','×18'],['Laser power','×0.45'],['Modeled clock drag per watt','≈40×']]},
      {id:'reflector',see:'',name:'Temporal Reflector',line:'One sheet of chambers: a mirror',kind:'part',
        view:{scene:'reflector'},read:'one-reflector',madeOf:['base-chamber'],
        what:'A flat sheet of fixed scattering sites, half a wavelength apart (3 m at 50 MHz). The model assigns a response to each chamber. A 50 MHz wave arrives from the left.',
        how:'Tuned to the sheet’s collective resonance, the chambers’ ripples cancel the wave behind the sheet and send it straight back. Detune them and it leaks through; add layers to catch the leak.',
        numbers:[]},
      {id:'reflectors',see:'Crystal A inside the Temporal Reflectors: 4,738 cubes reaching 40 m. Almost nothing escapes, so the core keeps growing.',name:'Temporal Reflectors',line:'The energy store: 99.96% comes home',kind:'assembly',
        view:{level:14,preset:'R'},read:'temporal-reflectors',madeOf:['crystal-a','reflector','mirror-laser'],
        what:'A separate search around Crystal A gives 4,738 sites total out to 40 m. It places its own close layer and puts 1,824 sites near and behind the compact laser sources.',
        how:'The compact-source model estimates 99.96% recapture in this particular geometry. Cubes must sit within about 1 mm (1 mm of error keeps 82% of the gain, 1 cm keeps 5%).',
        numbers:[['Cubes','4,738'],['Reach','40 m'],['Modeled clock drag per watt','12,500×'],['Comes home','99.96%'],['Fill (4 × 10⁴⁵ W)','38 Earths in 5 ms']]},
    ]},
    {title:'4 · The Time Stasis Chamber',items:[
      {id:'stasis-core',see:'The finished chamber, seen from outside, with only the Stasis Core in place: the passenger’s 5 m room in the middle. Dots are clocks held still at each radius.',name:'Stasis Core',line:'The calm 5 m room',kind:'part',final:true,
        view:{charge:'calm-core'},read:'stasis-core',
        what:'A round vacuum cavity 5 m in radius in the static model.',
        how:'Energy held evenly all around it slows every clock in the room to the inner wall’s rate, with no force and no tide (Birkhoff’s theorem). No force means no weight: the passenger floats and holds a rail. The separate ideal lattice estimate for the walls’ motion gives a fractional rate swing around ±4 × 10⁻¹⁶ and body displacement of order 10⁻²⁰ m. A practical cavity and its environmental requirements remain open.',
        numbers:[['Radius','5 m'],['Clock, full','0.0086 s/s'],['Force, tide','zero'],['Wave swing reaching it','±4 × 10⁻¹⁶'],['Body stretch','±1.2 × 10⁻²⁰ m']]},
      {id:'room-wall',see:'The room wall: thin layers of small chambers wrapped around the room, stopping the waves before they reach the passenger.',name:'Room wall',line:'Where the waves stop',kind:'part',final:true,
        view:{charge:'calm-wall'},read:'room-wall',madeOf:['reflector','base-chamber'],
        what:'A Temporal Reflector from 5 m to 7.3 m, about 50 layers deep, built from base chambers tuned to 3.28 GHz and shrunk to fit half a wavelength apart: 4.6 cm across, breathing radius about 1.7 cm.',
        how:'Each layer throws most of the wave back; what leaks is caught by the next. The ideal shielding budget aims for about 25 e-folds of attenuation in 2.3 m. Waves arrive 66× faster than they left the outer wall, which keeps its Strong-Wave bill small.',
        numbers:[['Thickness','2.3 m'],['Face chambers','320,000'],['Frequency','3.28 GHz'],['Mass','522 Earths']]},
      {id:'load-crystal',see:'The load-bearing crystal, spreading from the room wall out to 1 km. Each line is a row of chambers.',name:'Load-bearing Temporal Crystal',line:'Holds the waves, carries load',kind:'part',final:true,
        view:{charge:'calm-crystal'},read:'load-bearing-crystal',madeOf:['temporal-crystal'],
        what:'The crystal from 7.3 m out to 1.04 km: about 870 million chambers, each sized to the wave around it.',
        how:'It holds the waves and bears load like the stones of an arch, at 90% of relativity’s stress limit. Carrying a fifth of the energy makes the chamber about 19 times smaller and 15 times lighter than waves alone. The local frequency rises to 3.28 GHz at the room wall. The estimated wavelength shift across a half-wave cell peaks near 0.53% using proper distance. The next calculation is the resonance of the full curved crystal.',
        numbers:[['Extent','7.3 m – 1.04 km'],['Chambers','~870 million'],['Mass','14,000 Earths'],['Stress','90% of the limit'],['Wavelength drift per cell','≈ 0.53% peak']]},
      {id:'stored-waves',see:'The stored temporal waves filling the crystal. Their energy is what slows the room’s clocks.',name:'Stored temporal waves',line:'What slows the room',kind:'part',final:true,
        view:{charge:'calm-waves'},read:'stored-waves',
        what:'The temporal waves held between the walls: 3 × 10⁴⁶ joules, the mass-energy of 56,000 Earths.',
        how:'They dig the well (energy digs the well) and settle into Temporal Balance: densest at the room wall, thinning outward. With them off, the room runs at 0.55 s/s; with them in, 0.0086 s/s.',
        numbers:[['Energy','3.0 × 10⁴⁶ J'],['Mass-energy','56,000 Earths'],['Share of chamber','70%']]},
      {id:'outer-wall',see:'The outer wall at 1 km: base chambers at 0.651 scale keeping the waves inside.',name:'Outer wall',line:'Chambers at 50 MHz, 3 m apart',kind:'part',final:true,
        view:{charge:'calm-outer'},read:'outer-wall',madeOf:['reflector','base-chamber'],
        what:'1.5 million new base Time Chambers at 50 MHz, 3 m apart, at 1.04 km. A full chamber is 4.61 m across, so these are built at 0.651 scale: 3.0 m across, breathing ±0.16 m at up to 0.17c.',
        how:'The same Temporal Reflector on a large shell, designed to return outgoing waves to the crystal.',
        numbers:[['Radius','1.04 km'],['Chambers','1.5 million'],['Chamber scale','0.651 (3.0 m)'],['Frequency','50 MHz'],['Mass','9,500 Earths']]},
      {id:'outer-lasers',see:'The eight Temporal Lasers on the outer wall, all firing at the middle.',name:'Eight Temporal Lasers',line:'Feed energy into the crystal',kind:'part',final:true,
        view:{charge:'calm-lasers'},read:'fill',madeOf:['temporal-laser'],
        what:'Eight Temporal Laser drives around the outer wall, facing inward along the cube-diagonal directions.',
        how:'The ideal budget gives 7.5 seconds by dividing stored energy by assumed input power. The animation samples static profiles while the physics of loading and leakage remains open.',
        numbers:[['Power','4 × 10⁴⁵ W'],['Ideal energy budget','7.5 s'],['Lasers','8']]},
      {id:'time-stasis-chamber',see:'Everything together, filled. Dots are clocks held still at each radius; the passenger’s clock in the middle runs at 0.0086 s/s.',name:'Time Stasis Chamber',line:'Everything together · 0.0086 s/s',kind:'assembly',final:true,
        view:{charge:'calm-all'},read:'calm-chamber',madeOf:['stasis-core','room-wall','load-crystal','stored-waves','outer-wall','outer-lasers'],
        what:'Every part in place: the calm room, the room wall, the load-bearing crystal full of stored waves, the outer wall, and eight Temporal Lasers in the proposed layout.',
        how:'One Earth hour outside is 31 seconds for the passenger. A day inside is 116 days outside. The spherical equilibrium gives the room rate and max compactness 0.74. The assembled design still needs a stability calculation.',
        numbers:[['Passenger’s clock','0.0086 s/s'],['1 hour outside','31 s inside'],['Size','2.1 km across'],['Mass','0.24 Suns'],['Ideal laser energy budget','7.5 s'],['Max compactness','0.74']]},
    ]},
  ];
  const ITEMS=GROUPS.flatMap(g=>g.items), byId=Object.fromEntries(ITEMS.map(i=>[i.id,i]));
  ITEMS.forEach((item,i)=>item.step=i+1);
  const partOf=id=>ITEMS.filter(i=>(i.madeOf||[]).includes(id));

  // ---- library -----------------------------------------------------------------
  const lib=$('kit-library');
  for(const g of GROUPS){
    const h=document.createElement('h2');h.textContent=g.title;lib.append(h);
    const ol=document.createElement('ol');
    for(const item of g.items){
      const li=document.createElement('li'), b=document.createElement('button');
      b.type='button';b.className='kit-item '+item.kind+(item.final?' final':'');b.dataset.kit=item.id;
      b.innerHTML=`<span class="kit-icon" aria-hidden="true">${item.step}</span><span class="kit-name"></span><span class="kit-line"></span>`;
      b.querySelector('.kit-name').textContent=item.name;b.querySelector('.kit-line').textContent=item.line;
      b.addEventListener('click',()=>open(item.id));
      li.append(b);ol.append(li);
    }
    lib.append(ol);
  }
  const adv=document.createElement('button');adv.type='button';adv.className='kit-advanced-toggle';adv.textContent='Show lab details';
  adv.addEventListener('click',()=>{const on=document.body.classList.toggle('kit-advanced');adv.textContent=on?'Hide lab details':'Show lab details';dispatchEvent(new Event('resize'));});
  lib.append(adv);

  // ---- info card ---------------------------------------------------------------
  function chips(title,ids){
    if(!ids.length)return '';
    return `<h3>${title}</h3><div class="kit-chips">${ids.map(id=>`<button type="button" class="kit-chip" data-kit="${id}">${byId[id].name}</button>`).join('')}</div>`;
  }
  function info(item,extra=[]){
    const badges=[`<span class="kit-badge ${item.kind}">${item.kind==='assembly'?'Assembly':'Part'}</span>`];
    if(item.final)badges.push('<span class="kit-badge final">In the final chamber</span>');
    if(item.stepping)badges.push('<span class="kit-badge">Stepping stone</span>');
    if(item.assumed)badges.push('<span class="kit-badge assumed">Assumes temporal charge</span>');
    const rows=[...item.numbers,...extra];
    $('kit-info').innerHTML=`<h2></h2><div class="kit-badges">${badges.join('')}</div><p class="kit-what"></p><p class="kit-how muted"></p>
      ${rows.length?`<dl>${rows.map(([a,b])=>`<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`:''}
      ${chips('Made of',item.madeOf||[])}${chips('Part of',partOf(item.id).map(i=>i.id))}
      <p class="kit-more"><a href="${EXPLAINER}#${item.read}">Read about it in the explainer →</a></p>`;
    $('kit-info').querySelector('h2').textContent=item.name;
    $('kit-info').querySelector('.kit-what').textContent=item.what;
    $('kit-info').querySelector('.kit-how').textContent=item.how;
  }
  $('kit-info').addEventListener('click',e=>{const c=e.target.closest('[data-kit]');if(c)open(c.dataset.kit);});

  // ---- view switches: keep every representation the lab offers next to the picture ---------------
  const stageTools=document.querySelector('.stage-tools'), cameraTools=stageTools.querySelector('.camera-tools');
  stageTools.prepend($('field-view-control'));
  const display=document.createElement('div');display.className='kit-display';display.id='kit-display';
  cameraTools.before(display);
  // Display menus that live in the lab's settings column: mirrored here, shown only when the lab shows the original.
  const MIRRORED=[['pulse-display','Show'],['beam-layer','Field'],['calm-scale','Radius scale']];
  const mirrors=MIRRORED.map(([id,text])=>{
    const orig=$(id), copy=orig.cloneNode(true), label=document.createElement('label');
    copy.id='kit-'+id;label.append(text,copy);display.append(label);
    copy.addEventListener('change',()=>{orig.value=copy.value;orig.dispatchEvent(new Event('change',{bubbles:true}));});
    return {orig,copy,label};
  });
  const shownInLab=node=>{for(let n=node;n&&!n.classList.contains('rail');n=n.parentElement)if(n.hidden)return false;return true;};
  function syncMirrors(){
    for(const m of mirrors){const on=!document.body.classList.contains('kit-advanced')&&shownInLab(m.orig);
      if(m.label.hidden===on)m.label.hidden=!on;if(m.copy.value!==m.orig.value)m.copy.value=m.orig.value;m.copy.disabled=m.orig.disabled;}
  }
  setInterval(syncMirrors,300);

  // ---- driving the lab -----------------------------------------------------------
  const fire=(id,type='change')=>$(id).dispatchEvent(new Event(type,{bubbles:true}));
  const setLevel=n=>{$('level').value=String(n);fire('level');};
  function showLab(view){
    document.body.classList.remove('kit-own-scene');$('kit-scene').hidden=true;
    if(view.charge){$('charge-geometry').value=view.charge;fire('charge-geometry');}
    else if(view.level===14){
      setLevel(14);
      $('stasis-model').value='wave';
      $('stasis-preset').value=view.preset;fire('stasis-preset');
    }
    else if(view.level===12){
      setLevel(12);
      for(const [id,v] of [['pulse-geometry','dish'],['pulse-timing','focus'],['pulse-frequency','50000000']]){const e=$(id);if(e.value!==v){e.value=v;fire(id);}}
      const b=document.querySelector(`[data-beammode="${view.beam}"]`);if(b&&b.ariaPressed!=='true')b.click();
    }
    else setLevel(view.level);
    // Wave steps open on the display their caption describes: the moving pulse, or the steady sustained beam.
    if(view.display){const e=$('pulse-display');if(e.value!==view.display){e.value=view.display;fire('pulse-display');}}
    window.KIT_HIGHLIGHT=view.light||'';dispatchEvent(new Event('resize'));
    // The finished chamber's parts open full: waves in, room at its slowest.
    if(view.charge?.startsWith('calm-')){const id=current?.id;setTimeout(()=>{if(current?.id!==id)return;const r=$('phase');r.value=r.max;fire('phase','input');},400);}
  }

  $('kit-prev').addEventListener('click',()=>{if(current?.step>1)open(ITEMS[current.step-2].id);});
  $('kit-next').addEventListener('click',()=>{if(current&&current.step<ITEMS.length)open(ITEMS[current.step].id);});
  let current=null;
  function open(id,push=true){
    const item=byId[id]||ITEMS[0];
    current=item;
    for(const b of lib.querySelectorAll('.kit-item'))b.setAttribute('aria-current',String(b.dataset.kit===item.id));
    lib.querySelector(`[data-kit="${item.id}"]`)?.scrollIntoView({block:'nearest'});
    info(item);
    $('kit-step').textContent=`Step ${item.step} of ${ITEMS.length} · ${GROUPS.find(g=>g.items.includes(item)).title.replace(/^\d+ · /,'')}`;
    $('kit-title').textContent=item.name;$('kit-line').textContent=item.line;$('kit-caption').textContent=item.see;
    const prev=ITEMS[item.step-2], next=ITEMS[item.step];
    $('kit-prev').disabled=!prev;$('kit-prev').textContent=prev?'← '+prev.name:'';
    $('kit-next').disabled=!next;$('kit-next').textContent=next?next.name+' →':'';
    if(item.view.scene==='reflector')reflectorScene.show();
    else{reflectorScene.hide();showLab(item.view);}
    if(push&&location.hash!=='#'+item.id)window.history.replaceState(null,'','#'+item.id);
  }

  // ---- toolkit scene: one Temporal Reflector (exact solve with the lab's wave solver) ----------
  const reflectorScene=(()=>{
    const TC=createTemporalCrystal(), C=299792458, f=50e6, k=2*Math.PI*f/C, lam=C/f;
    const canvas=$('kit-canvas'), ctrl=$('kit-scene-controls');
    const state={layers:1,tuning:-1.2,spacing:3};
    let solved=null, raf=null, t0=performance.now(), key='';
    ctrl.innerHTML=`<label>Layers<select id="kit-layers"><option>1</option><option>2</option><option>3</option></select></label>
      <label>Chamber tuning<input type="range" id="kit-tuning" min="-3" max="3" step="0.02" value="-1.2"><output id="kit-tuning-out"></output></label>
      <label>Spacing<select id="kit-spacing"><option value="3" selected>3 m · half a wavelength</option><option value="4.5">4.5 m</option><option value="2">2 m</option></select></label>
      <button type="button" id="kit-tune-best">Tune to resonance</button>`;
    const N=13, XR=[-21,21], ZR=[-13,13], GW=168, GH=104;
    function solve(){
      const {layers,tuning,spacing:d}=state, sites=[];
      for(let L=0;L<layers;L++)for(let i=0;i<N;i++)for(let j=0;j<N;j++)sites.push([L*d,(i-(N-1)/2)*d,(j-(N-1)/2)*d]);
      const inc=p=>[Math.cos(k*p[0]),-Math.sin(k*p[0])];
      const sol=TC.solve(sites,k,tuning,inc);
      const re=new Float32Array(GW*GH), im=new Float32Array(GW*GH), y=d/2;
      for(let r=0;r<GH;r++)for(let c=0;c<GW;c++){
        const x=XR[0]+(XR[1]-XR[0])*(c+.5)/GW, z=ZR[1]-(ZR[1]-ZR[0])*(r+.5)/GH;
        const v=sol.field([x,y,z])||[0,0];re[r*GW+c]=v[0];im[r*GW+c]=v[1];
      }
      // Measure: wave left behind the last sheet, and the echo in front (both near the centre line).
      const back=(layers-1)*d, avg=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
      const through=avg([back+4,back+6,back+9].map(x=>Math.hypot(...sol.field([x,y,d/2]))));
      const echo=avg([-6,-8,-10].map(x=>{const v=sol.field([x,y,d/2]),i=inc([x,y,d/2]);return Math.hypot(v[0]-i[0],v[1]-i[1]);}));
      solved={re,im,sites,through,echo,layers,d};
    }
    function draw(){
      if(!solved)return;
      const dpr=devicePixelRatio||1, w=canvas.clientWidth, h=canvas.clientHeight;
      if(canvas.width!==Math.round(w*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
      const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);
      const ph=2*Math.PI*((performance.now()-t0)/1600%1), cs=Math.cos(ph), sn=Math.sin(ph);
      const img=ctx.createImageData(GW,GH), P=[12,25,41], B=[121,200,251], G=[255,209,140];
      for(let i=0;i<GW*GH;i++){
        const v=Math.max(-1,Math.min(1,(solved.re[i]*cs-solved.im[i]*sn)/1.6)), a=Math.abs(v)*.9, col=v>=0?B:G;
        img.data[4*i]=P[0]+(col[0]-P[0])*a;img.data[4*i+1]=P[1]+(col[1]-P[1])*a;img.data[4*i+2]=P[2]+(col[2]-P[2])*a;img.data[4*i+3]=255;
      }
      const off=new OffscreenCanvas(GW,GH);off.getContext('2d').putImageData(img,0,0);
      ctx.imageSmoothingEnabled=true;ctx.drawImage(off,0,0,w,h);
      const X=x=>(x-XR[0])/(XR[1]-XR[0])*w, Z=z=>(ZR[1]-z)/(ZR[1]-ZR[0])*h;
      for(const [x,,z] of solved.sites){if(z<ZR[0]||z>ZR[1])continue;ctx.beginPath();ctx.arc(X(x),Z(z),3.2,0,2*Math.PI);ctx.fillStyle='#dceaf7';ctx.fill();ctx.strokeStyle='#5a7390';ctx.stroke();}
      ctx.font='13px system-ui';ctx.fillStyle='#c7d7e6';
      ctx.fillText('incoming wave →',14,22);ctx.textAlign='right';ctx.fillText('behind the reflector',w-14,22);ctx.textAlign='left';
      ctx.fillStyle='#b5c7d9';ctx.fillText('Slice between two rows of chambers. Blue and gold: opposite phases of the wave. Exact solve, 50 MHz, 6 m wavelength.',14,h-12);
      raf=requestAnimationFrame(draw);
    }
    function update(){
      $('kit-tuning-out').textContent=state.tuning.toFixed(2);
      const k2=JSON.stringify(state);
      if(k2!==key){key=k2;solve();}
      const t=solved.through, e=solved.echo;
      info(byId.reflector,[['Wave energy passing through',(100*t*t).toFixed(t*t<.01?2:1)+'%'],['Thrown back',(100*Math.min(1,e*e)).toFixed(1)+'%'],
        ['Layers',String(state.layers)],['Spacing',state.spacing+' m'],['Chambers per layer',`${N} × ${N}`]]);
    }
    for(const id of ['kit-layers','kit-tuning','kit-spacing'])$(id).addEventListener('input',()=>{
      state.layers=Number($('kit-layers').value);state.tuning=Number($('kit-tuning').value);state.spacing=Number($('kit-spacing').value);update();});
    $('kit-tune-best').addEventListener('click',()=>{
      // Golden-section search for the tuning that leaves the least wave behind.
      let a=-3,b=-.05;const g=(Math.sqrt(5)-1)/2, val=s=>{state.tuning=s;key='';solve();return solved.through;};
      let c=b-g*(b-a), d=a+g*(b-a), fc=val(c), fd=val(d);
      for(let i=0;i<14;i++){if(fc<fd){b=d;d=c;fd=fc;c=b-g*(b-a);fc=val(c);}else{a=c;c=d;fc=fd;d=a+g*(b-a);fd=val(d);}}
      state.tuning=Math.round((a+b)/2*100)/100;$('kit-tuning').value=state.tuning;key='';update();
    });
    return {
      show(){document.body.classList.add('kit-own-scene');$('kit-scene').hidden=false;update();cancelAnimationFrame(raf);raf=requestAnimationFrame(draw);},
      hide(){cancelAnimationFrame(raf);raf=null;document.body.classList.remove('kit-own-scene');$('kit-scene').hidden=true;},
    };
  })();

  // The lab writes its notes and readouts as it repaints. Keep the toolkit's names: no level numbers,
  // the Mantle by its name, and "temporal drag" for how far a clock falls behind.
  const RENAME=[[/^Level \d+ · (part \d+ · )?/,''],[/Matched shell/g,'Temporal Mantle'],[/matched shell/g,'Temporal Mantle'],
    [/\bLag\b/g,'Temporal drag'],[/\blag\b/g,'temporal drag'],[/\blags\b/g,'drags']];
  function tidy(node){
    if(node.nodeType===3){if(node.parentElement?.closest('#kit-library,#kit-info'))return;let t=node.nodeValue,n=t;for(const [a,b] of RENAME)n=n.replace(a,b);if(n!==t)node.nodeValue=n;return;}
    if(node.nodeType===1&&!node.closest('#kit-library,#kit-info'))for(const c of node.childNodes)tidy(c);
  }
  const watched=[document.querySelector('.stage'),document.querySelector('.readouts')];
  const mo=new MutationObserver(list=>{for(const m of list){if(m.type==='characterData')tidy(m.target);else for(const n of m.addedNodes)tidy(n);}});
  for(const w of watched){tidy(w);mo.observe(w,{subtree:true,childList:true,characterData:true});}
  addEventListener('hashchange',()=>{const id=location.hash.slice(1);if(byId[id]&&id!==current?.id)open(id,false);});
  // Let the lab finish its own start-up, then open the requested part (or the finished chamber).
  setTimeout(()=>open(location.hash.slice(1)||ITEMS[0].id,false),60);
})();

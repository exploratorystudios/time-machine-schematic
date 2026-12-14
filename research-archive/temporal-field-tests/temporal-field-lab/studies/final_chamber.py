"""Final calm-room Time Stasis Chamber (choice of 2026-12-11: 80% of the energy as temporal waves, crystal 10% inside
its stress limit, perfect roundness assumed of the holding mechanism). Exact static GR for the structure;
temporal waves and reflector strength 5 are the stated temporal-charge assumption (approach B)."""
import math, json
import stasis_envelope2 as e, room_wall as w
c=299792458.0; G=6.6743e-11; KG=c**2/G; SUN=1476.6; EARTH=4.435e-3; P=4e45
f, kap, lam, s, target = 0.8, -0.9, 0.9, 0.088, 0.0086
ROOM=5.0; SPACING=5.0; RATE=0.191         # room radius; chambers 5 m apart; e-folds per metre at strength 5
A1=3.0e-3                                 # wave swing at a 1.5 m wall for this s and f (scales as 1/L)
L=ROOM+100.0
for _ in range(30):                       # blocking wall thickness and wave start radius, solved together
    A=A1*1.5/L; t=math.log(A/1e-16)/RATE; L=ROOM+t
d=e.run(f,kap,lam,s,target)
Ro=d['Ro']*L; M=d['M']*L; mw=d['mw']*L; Ew=d['E_wave']*L
crystal=(d['M']-d['mw']-d['E_wave'])*L - (d['M']-(d['M']))   # envelope crystal + outer wall
env=(d['M']*L-mw); outer=M-(mw+ (d['E_wave']/f)*L)
n_block=4/3*math.pi*(L**3-ROOM**3)/SPACING**3
rho_L=s/L**2*KG                           # total energy density where the waves start (kg/m³)
spec=dict(room_clock=d['room'], hours_outside_per_hour=1/d['room'], room_radius_m=ROOM,
          wall_thickness_m=t, waves_start_m=L, outer_radius_m=Ro, total_mass_suns=M/SUN, total_mass_earths=M/EARTH,
          room_wall_mass_earths=mw/EARTH, wave_energy_J=Ew*KG*c**2, fill_time_s=Ew*KG*c**2/P,
          crystal_mass_earths=(env/f*(1-f))/EARTH if False else (M-mw-Ew)/EARTH - 0,
          max_2m_over_r=d['cmax'], off_clock=d['off'], wave_swing_at_wall=A,
          density_at_wave_start_kg_m3=rho_L, blocking_chambers=n_block, blocking_chamber_mass_earths=mw/EARTH/n_block,
          roundness_needed=1.0*L**2/(0.6*c**2*d['W']))
for k_,v in spec.items(): print(f"{k_:32s} {v:.4g}")
json.dump(spec,open('final_chamber.json','w'),indent=1)

"""Kinematic orbit + external weak-field spherical mass, SI. Uses the previous
whole-structure model's local mean self-potential. Prescribed rotations and orbit,
not a self-consistent two-body Einstein solution. Spin-odd clock term shown alone,
not all post-Newtonian corrections. Central mass held fixed; supports omitted.
"""
import numpy as np, json
from pathlib import Path
from whole_structure_rotation import run, rot, G, c, x, y, z, axis, norm
P=Path(__file__).parent

def experiment(M=1000.,a=.5,R=2.,fo=10.,fx=10.,fz=10.,sx=5.,sz=10.,N=16001,duration=2.):
    t=np.linspace(0,duration,N); w=2*np.pi
    q=rot(rot(.05*axis,z,w*fz*t),x,w*fx*t)
    W=w*fx*x+w*fz*rot(z,x,w*fx*t)
    vi=np.cross(W,q)
    r0=R*(np.cos(w*fo*t)[:,None]*x+np.sin(w*fo*t)[:,None]*y)
    vo=w*fo*R*(-np.sin(w*fo*t)[:,None]*x+np.cos(w*fo*t)[:,None]*y)
    r=r0+q; v=vo+vi; d=norm(r); e=r/d[:,None]
    # uniform spherical rotor; physical composition Rx(sx) Rz(sz)
    J=.4*M*a*a*w*(sx*x+sz*rot(z,x,w*sx*t))
    drag=G/c**2*(3*e*np.sum(e*J,axis=1)[:,None]-J)/d[:,None]**3
    U=G*M/d/c**2
    beta2=norm(v)**2/c**2
    sr=beta2/(1+np.sqrt(1-beta2))
    spin_odd=-2*G*np.sum(J*np.cross(r,v),axis=1)/(c**4*d**3)
    avg=lambda a:float(np.trapezoid(a,t)/duration)
    return dict(M_kg=M,source_radius_m=a,orbit_radius_m=R,orbit_Hz=fo,structure_x_Hz=fx,structure_z_Hz=fz,large_x_Hz=sx,large_z_Hz=sz,mean_external_gravity=avg(U),mean_SR=avg(sr),mean_internal_SR=avg(norm(vi)**2/(2*c**2)),mean_orbit_SR=avg(norm(vo)**2/(2*c**2)),mean_velocity_cross=avg(np.sum(vo*vi,axis=1)/c**2),mean_spin_odd_delay=avg(spin_odd),peak_abs_spin_odd_delay=float(np.max(np.abs(spin_odd))),peak_external_drag_rad_s=float(norm(drag).max()),max_clock_speed_m_s=float(norm(v).max()),min_external_probe_clearance_m=float(d.min()-a),peak_compactness=float((2*U).max()))

def main():
    base=run(10,10,N=4001,wide=True,diagonal_probe=True)['probes']['carried']
    local=base['gravity_delay_per_s']
    cases=[experiment(fo=f) for f in (0,1,2,5,10)]
    controls=[experiment(M=m,sx=s,sz=2*s) for m in (1.,1000.) for s in (0.,5.,-5.)]
    refined=experiment(N=32001)
    for r in cases+controls+[refined]:
        r['mean_total_leading_delay']=r['mean_external_gravity']+r['mean_SR']+local
        r['delay_ps_per_hour']=r['mean_total_leading_delay']*3600e12
    natural=[]
    for name,M,R in [('1000 kg sphere',1000.,2.),('million kg sphere',1e6,10.),('Earth, 400 km altitude',5.9722e24,6.771e6)]:
        u=G*M/(R*c*c); k=3*u
        natural.append(dict(name=name,M_kg=M,R_m=R,orbit_speed_m_s=np.sqrt(G*M/R),period_s=2*np.pi*np.sqrt(R**3/(G*M)),gravity_plus_orbit_delay=k/(1+np.sqrt(1-k)),note='Schwarzschild test particle; ignores central spin, smaller apparatus self mass and internal clock motion'))
    strong=[dict(r_over_GM_c2=r,clock_rate=np.sqrt(1-3/r)) for r in (100,20,10,6,4,3.1)]
    result=dict(local_baseline=base,forced_cases=cases,spin_mass_controls=controls,refined=refined,natural_orbits=natural,strong_field_nonrotating_control=strong,limitations=__doc__)
    (P/'larger_dual_rotating_mass_results.json').write_text(json.dumps(result,indent=2))
    print('LOCAL',local)
    for r in cases: print('CASE',r['orbit_Hz'],r['mean_SR'],r['mean_external_gravity'],r['mean_velocity_cross'],r['delay_ps_per_hour'],r['peak_external_drag_rad_s'],r['peak_abs_spin_odd_delay'],r['max_clock_speed_m_s'])
    for r in controls: print('CTRL',r['M_kg'],r['large_x_Hz'],r['peak_external_drag_rad_s'],r['mean_spin_odd_delay'])
    print('REFINE',refined['mean_SR']/cases[-1]['mean_SR']-1,refined['peak_external_drag_rad_s']/cases[-1]['peak_external_drag_rad_s']-1)
    print('NATURAL',natural)
if __name__=='__main__': main()

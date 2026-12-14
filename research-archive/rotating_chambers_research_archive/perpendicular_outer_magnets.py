"""SI, prescribed-source quasistatic weak-field model, not self-consistent Einstein-Maxwell.
Reuses prior geometry with second outer magnet at radius .09 m vs .12 m.
No supports, magnet EM stress-energy, radiation, mutual backreaction or torque sources.
"""
import numpy as np, json
from pathlib import Path
G=6.67430e-11; c=299792458.; mu=1e-7; M=.1; Rm=.01; L=.02
Ip=M*Rm**2/2; It=M*(3*Rm**2+L**2)/12
p=np.array([0.,0.,.05]); z=np.array([0.,0.,1.]); R=.2; E=1e6
norm=lambda a:np.linalg.norm(a,axis=-1)
def dip(d,j,k):
    r=norm(d); n=d/r[...,None]; return k*(3*n*np.sum(n*j,axis=-1)[...,None]-j)/r[...,None]**3

def source(t,r,v,mass,J=None,m=None):
    d=p-r; D=norm(d); a=2*G*mass/c**2/D
    h=-4*G*mass/c**3*v/D[:,None]; w=-2*G*mass/c**2*np.cross(d,v)/D[:,None]**3
    B=np.zeros_like(r)
    if J is not None:
        h-=2*G/c**3*np.cross(J,d)/D[:,None]**3; w+=dip(d,J,G/c**2)
    if m is not None: B=dip(d,m,mu)
    return a,h,w,B

def outer(t,R,angle,orb,spin,phase=0):
    a=np.deg2rad(angle); n=np.array([np.sin(a),0,np.cos(a)]); u=np.array([0.,1.,0.]); v=np.cross(n,u)
    phi=2*np.pi*orb*t+phase; chi=2*np.pi*spin*t+phase
    pos=R*(np.cos(phi)[:,None]*u+np.sin(phi)[:,None]*v)
    vel=R*2*np.pi*orb*(-np.sin(phi)[:,None]*u+np.cos(phi)[:,None]*v)
    J=Ip*2*np.pi*spin*n; m=.5*(np.cos(chi)[:,None]*u+np.sin(chi)[:,None]*v)
    return source(t,pos,vel,M,J,m),pos

def base(t):
    a=2*np.pi*10*t; s=2*np.pi*100*t; th=np.pi/4; be=np.pi/6
    n=np.stack([np.sin(th)*np.cos(a),np.sin(th)*np.sin(a),np.full_like(t,np.cos(th))],1)
    e1=np.stack([np.cos(th)*np.cos(a),np.cos(th)*np.sin(a),np.full_like(t,-np.sin(th))],1); e2=np.stack([-np.sin(a),np.cos(a),0*a],1)
    J=It*2*np.pi*10*z+(Ip-It)*2*np.pi*10*np.cos(th)*n+Ip*2*np.pi*100*n
    m=.5*(np.cos(be)*n+np.sin(be)*(np.cos(s)[:,None]*e1+np.sin(s)[:,None]*e2))
    tot=list(source(t,np.zeros_like(n),np.zeros_like(n),M,J,m))
    for ax in (0,1):
        rr=.2+(-1)**ax*.05*np.cos(2*np.pi*t); vv=-(-1)**ax*.05*2*np.pi*np.sin(2*np.pi*t)
        for sign in (-1,1):
            pos=np.zeros_like(n); vel=pos.copy(); pos[:,ax]=sign*rr; vel[:,ax]=sign*vv
            for j,x in enumerate(source(t,pos,vel,10)):tot[j]+=x
    D=np.hypot(R,p[2]); tot[0]+=4*G*E/c**4/D; tot[2]+=2*G*E*R/c**3/D**3*z # axis ring h0=0
    return tot

def run(N,angle=None,orb=10,spin=29,phase=0):
    t=np.linspace(0,1,N); tot=base(t); A,pa=outer(t,.12,0,10,29,-np.pi/2) # starts on +x, prior configuration
    for j,x in enumerate(A):tot[j]+=x
    if angle is not None:
        B,pb=outer(t,.09,angle,orb,spin,phase)
        for j,x in enumerate(B):tot[j]+=x
    h00,h0,w,b=tot
    def stat(x):return dict(peak=float(norm(x).max()),rms=float(np.sqrt(np.trapezoid(norm(x)**2,t))),mean=np.trapezoid(x,t,axis=0).tolist(),component_rms=np.sqrt(np.trapezoid(x*x,t,axis=0)).tolist())
    al=2*np.pi*10*t; v=np.stack([-np.sin(al),np.cos(al),0*al],1); v2=np.stack([-np.sin(al+np.pi/2),np.cos(al+np.pi/2),0*al],1)
    pol1=v*np.cos(al)[:,None]+z*np.sin(al)[:,None]; pol2=v2*np.cos(al)[:,None]-z*np.sin(al)[:,None]
    return dict(drag=stat(w),B=stat(b),h0_peak=float(norm(h0).max()),h00_peak=float(h00.max()),clock_delay_1s=float(np.trapezoid(h00/2,t)),wave_projection_rms_T=[float(np.sqrt(np.trapezoid(np.sum(b*v,axis=1)**2,t))) for v in (pol1,pol2)],min_outer_center_separation_m=None if angle is None else float(norm(pa-pb).min()),min_second_probe_distance_m=None if angle is None else float(norm(p-pb).min()))

cases={'single':(None,10,29,0),'parallel':(0,10,29,0),'perpendicular':(90,10,29,0),'perpendicular_orbit_reverse':(90,-10,29,0),'perpendicular_spin_reverse':(90,10,-29,0),'perpendicular_both_reverse':(90,-10,-29,0),'perpendicular_spin_off':(90,10,0,0)}
results={k:run(4001,*v) for k,v in cases.items()}; fine={k:run(8001,*v) for k,v in cases.items()}
sweep=[]
for angle in (0,30,60,90):
 for orb in (-10,10):
  for spin in (-29,29):
   for phase in (0,np.pi/2,np.pi,3*np.pi/2):
    r=run(2001,angle,orb,spin,phase); sweep.append(dict(angle_deg=angle,orbit_Hz=orb,spin_lab_Hz=spin,phase_rad=phase,peak_drag=r['drag']['peak'],peak_B=r['B']['peak'],rms_drag=r['drag']['rms']))
# conservative source-only leading metric bound over a neighborhood of radius .01 m about probe:
# minimum source center distance >= .03 m; ring spatial block norm <= h00; mass monopole spatial norm = h00.
d=.03; masssum=40+3*M; grav=2*G*masssum/c**2/d+4*G*E/c**4/d
vsum=40*.05*2*np.pi+M*(.12+.09)*2*np.pi*10
Jmax=max(Ip,It)*2*np.pi*110+2*Ip*2*np.pi*29
shift=4*G*vsum/c**3/d+2*G*Jmax/c**3/d**2+4*G*E/c**4/d
bound=grav+shift
out=dict(parameters=dict(probe_m=p.tolist(),outer_radii_m=[.12,.09],outer_mass_kg=M,outer_moment_Am2=.5,outer_orbit_Hz=10,outer_spin_lab_Hz=29,ring_energy_J=E,ring_radius_m=R),cases=results,refined=fine,sweep=sweep,source_only_metric_bound=bound,source_only_inverse_metric_deviation_bound=bound/(1-bound),notes=__doc__)
Path(__file__).with_name('perpendicular_outer_magnets_results.json').write_text(json.dumps(out,indent=2))
for k,r in results.items():print(k,'peak drag',r['drag']['peak'],'rms',r['drag']['rms'],'B peak',r['B']['peak'],'B rms',r['B']['rms'],'delay',r['clock_delay_1s'],'mean drag',r['drag']['mean'],'h0',r['h0_peak'],'sep',r['min_outer_center_separation_m'])
print('bound',bound,'max sweep',max(sweep,key=lambda x:x['peak_drag']));print('max perpendicular',max([x for x in sweep if x['angle_deg']==90],key=lambda x:x['peak_drag']));print('fine peak relative differences', {k:abs(fine[k]['drag']['peak']/v['drag']['peak']-1) for k,v in results.items()})

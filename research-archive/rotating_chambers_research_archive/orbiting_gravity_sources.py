"""Prescribed-source, quasistatic leading weak-field gravity, SI units.
Not a self-consistent Einstein-Maxwell solution. No supporting machinery, stresses,
retardation, mutual dynamics, Earth background, or kinetic-energy corrections to h00.
Finite uniform spheres represented by external monopoles and spin dipoles.
"""
import numpy as np, json
from pathlib import Path
G=6.67430e-11;c=299792458.;z=np.array([0.,0.,1.]);I=np.eye(3)
p=np.array([0.,0.,.05]); M=10.; a=.07; Is=.4*M*a*a; R=.2; amp=.05
norm=lambda v:np.linalg.norm(v,axis=-1)
def rot(v,k,theta):
    k=np.asarray(k);v=np.broadcast_to(v,(len(theta),3));co=np.cos(theta)[:,None];si=np.sin(theta)[:,None]
    return v*co+np.cross(k,v)*si+(v@k)[:,None]*k*(1-co)
def source(pos,vel,mass,J,probe=p):
    d=probe-pos; D=norm(d); n=d/D[:,None]
    h=2*G*mass/c**2/D
    h0=-4*G*mass/c**3*vel/D[:,None]-2*G/c**3*np.cross(J,d)/D[:,None]**3
    drag=2*G*mass/c**2*np.cross(vel,d)/D[:,None]**3+G/c**2*(3*n*np.sum(n*J,axis=1)[:,None]-J)/D[:,None]**3
    tide=G*mass*(3*n[:,:,None]*n[:,None,:]-I)/D[:,None,None]**3
    return h,h0,drag,tide

def outer_background(t,plane_f=2):
    # Three orbiting outer magnets in XY,YZ,ZX planes; independent plane precession.
    # Actual derivative of rotating plane is included in velocity.
    N=len(t); zero=np.zeros((N,3)); h=np.zeros(N); h0=zero.copy(); w=zero.copy(); T=np.zeros((N,3,3))
    poslist=[]
    def add(pos,v,m,J):
        nonlocal h,h0,w,T
        H,A,W,Q=source(pos,v,m,J);h+=H;h0+=A;w+=W;T+=Q
    mc=.1; rm=.01; L=.02; Ip=mc*rm**2/2; It=mc*(3*rm**2+L**2)/12
    n=rot(np.array([2**-.5,0,2**-.5]),z,2*np.pi*10*t)
    J=It*2*np.pi*10*z+(Ip-It)*2*np.pi*10*2**-.5*n+Ip*2*np.pi*100*n
    add(zero,zero,mc,J)
    for i,(r,u,v,k) in enumerate([(.12,[1,0,0],[0,1,0],[1,0,0]),(.09,[0,1,0],[0,0,1],[0,0,1]),(.11,[0,0,1],[1,0,0],[0,0,1])]):
        u=np.array(u);v=np.array(v);k=np.array(k);n0=np.cross(u,v);theta=2*np.pi*10*t+i*2*np.pi/3; ph=2*np.pi*plane_f*t
        pos=rot(r*(np.cos(theta)[:,None]*u+np.sin(theta)[:,None]*v),k,ph)
        vel=rot(r*2*np.pi*10*(-np.sin(theta)[:,None]*u+np.cos(theta)[:,None]*v),k,ph)+2*np.pi*plane_f*np.cross(k,pos)
        n=rot(n0,k,ph); omega=2*np.pi*(plane_f*k+29*n); J=It*omega+(Ip-It)*np.sum(n*omega,axis=1)[:,None]*n
        add(pos,vel,mc,J);poslist.append(pos)
    # 1 MJ ideal unidirectional ring at radius .2 m, evaluated on symmetry axis; null stress included in h00.
    E=1e6;D=np.hypot(.2,p[2]);h+=4*G*E/c**4/D;w+=2*G*E*.2/c**3/D**3*z
    # Ring contribution to Newtonian tide omitted; its mass equivalent is 1.1e-11 kg.
    return h,h0,w,T,poslist

def run(N,orbit=0,spin=0,pattern='co',spin_axis='z',plane_f=2,base_radius=R):
    t=np.linspace(0,1,N);h,h0,w,T,outerpos=outer_background(t,plane_f);grav=np.zeros_like(w);gravspin=grav.copy();gravtrans=grav.copy();tg=np.zeros_like(T);hg=np.zeros(N);maxv=0;clearance=1.;K=np.zeros(N);center_w=np.zeros_like(w)
    for i in range(4):
        pair=i%2; sign=(-1)**pair; r=base_radius+sign*amp*np.cos(2*np.pi*t);dr=-sign*amp*2*np.pi*np.sin(2*np.pi*t)
        fo=orbit if pattern!='counter_pairs' or pair==0 else -orbit
        phi=i*np.pi/2+2*np.pi*fo*t; er=np.stack([np.cos(phi),np.sin(phi),0*t],1);et=np.cross(z,er)
        pos=r[:,None]*er;vel=dr[:,None]*er+r[:,None]*2*np.pi*fo*et
        # spin is inertial axial spin independent of orbit; optional radial spin axis follows orbit
        fs=spin if pattern!='counter_spin' or pair==0 else -spin
        J=Is*2*np.pi*fs*(np.broadcast_to(z,pos.shape) if spin_axis=='z' else er)
        H,A,W,Q=source(pos,vel,M,J);h+=H;h0+=A;w+=W;T+=Q;hg+=H;tg+=Q;grav+=W
        _,_,Wt,_=source(pos,vel,M,np.zeros_like(J));gravtrans+=Wt;gravspin+=W-Wt
        _,_,Wc,_=source(pos,vel,M,J,probe=np.zeros(3));center_w+=Wc
        K+=.5*M*norm(vel)**2+.5*Is*(2*np.pi*fs)**2
        maxv=max(maxv,float(norm(vel).max()));clearance=min(clearance,*[float(norm(pos-op).min())-a-.01 for op in outerpos])
    def rms(x):return float(np.sqrt(np.trapezoid(norm(x)**2,t)))
    def peak(x):return float(norm(x).max())
    # At this precision do NOT subtract sqrt(1-h) from 1; integrate h/2 directly.
    out=dict(peak_drag=peak(w),rms_drag=rms(w),gravity_only_peak=peak(grav),gravity_orbit_peak=peak(gravtrans),gravity_spin_peak=peak(gravspin),mean_gravity_drag_z=float(np.trapezoid(grav[:,2],t)),center_gravity_mean_z=float(np.trapezoid(center_w[:,2],t)),delay_s=float(np.trapezoid(h/2,t)),h00_peak=float(h.max()),h0_peak=peak(h0),metric_norm_bound_at_probe=float(np.max(h+norm(h0))),gravity_tidal_peak=float(np.max(np.abs(np.linalg.eigvalsh(tg)))),gravity_kinetic_peak_J=float(K.max()),max_speed_m_s=maxv,min_gravity_outer_surface_clearance_m=clearance)
    return out

cases={'baseline':{},'spin_only':{'spin':100},'orbit_only':{'orbit':10},'co_spin_orbit':{'orbit':10,'spin':100},'opposite_spin':{'orbit':10,'spin':-100},'counter_pairs':{'orbit':10,'spin':100,'pattern':'counter_pairs'},'alternating_spin':{'orbit':10,'spin':100,'pattern':'counter_spin'},'radial_spin':{'orbit':10,'spin':100,'spin_axis':'radial'},'larger_radius':{'orbit':10,'spin':100,'base_radius':.35},'fixed_outer_planes':{'orbit':10,'spin':100,'plane_f':0}}
if __name__=='__main__':
    results={k:run(8001,**v) for k,v in cases.items()};fine={k:run(16001,**v) for k,v in cases.items()}
    sweep=[dict(orbit_Hz=o,spin_Hz=s,**run(4001,orbit=o,spin=s)) for o in [0,1,5,10] for s in [-100,0,10,100]]
    out=dict(parameters=dict(mass_kg=M,sphere_radius_m=a,mean_orbit_radius_m=R,radial_amplitude_m=amp,radial_Hz=1,probe_m=p.tolist(),outer_plane_precession_Hz=2),cases=results,refined=fine,sweep=sweep,limitations=__doc__)
    out['wider_layout']={k:{'coarse':run(8001,base_radius=.35,**cases[k]),'fine':run(16001,base_radius=.35,**cases[k])} for k in ['baseline','spin_only','orbit_only','co_spin_orbit','opposite_spin']}
    Path(__file__).with_name('orbiting_gravity_sources_results.json').write_text(json.dumps(out,indent=2))
    for k,r in results.items(): print(k, 'peak',r['peak_drag'],'grav',r['gravity_only_peak'],'trans',r['gravity_orbit_peak'],'spin',r['gravity_spin_peak'],'delay',r['delay_s'],'h',r['metric_norm_bound_at_probe'],'tide',r['gravity_tidal_peak'],'clearance',r['min_gravity_outer_surface_clearance_m'],'K',r['gravity_kinetic_peak_J'])
    print('largest relative convergence error peak',max(abs(fine[k]['peak_drag']/v['peak_drag']-1) for k,v in results.items()))

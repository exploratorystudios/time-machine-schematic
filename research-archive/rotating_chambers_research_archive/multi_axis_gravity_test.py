"""Prescribed-source, quasistatic linearized gravity and magnetic dipoles.
Not a conserved complete stress-energy tensor or nonlinear Einstein-Maxwell solution.
Coordinates x^0=ct. All SI. Ring and supports not modeled self-consistently.
"""
import numpy as np, json
from pathlib import Path
G=6.67430e-11; c=299792458.; mu=1e-7
M=.1; Rm=.01; L=.02; Ip=M*Rm**2/2; It=M*(3*Rm**2+L**2)/12
R=.2; E=1e6; Ro=.12; z=np.array([0.,0.,1.]); probe=np.array([0.,0.,.05])

def norm(x):return np.linalg.norm(x,axis=-1)
def dipole(r,j,scale):
    d=norm(r); n=r/d[...,None]; return scale*(3*n*np.sum(n*j,axis=-1)[...,None]-j)/d[...,None]**3

def ring(p,N):
    phi=2*np.pi*np.arange(N)/N; n=np.stack([np.cos(phi),np.sin(phi),0*phi],1); tang=np.cross(z,n); d=p-R*n; dnorm=norm(d)
    h0=-4*G*E/c**4*np.mean(tang/dnorm[:,None],axis=0)
    drag=-2*G*E/c**3*np.mean(np.cross(d,tang)/dnorm[:,None]**3,axis=0)
    h00=4*G*E/c**4*np.mean(1/dnorm)
    return h0,drag,h00

def simulate(spin,prec,tilt,wave1=10,wave2=-10, N=2001, ringN=2048):
    t=np.linspace(0,1,N); a=2*np.pi*prec*t; s=2*np.pi*spin*t; th=np.pi/4; be=np.deg2rad(tilt)
    n=np.stack([np.sin(th)*np.cos(a),np.sin(th)*np.sin(a),np.full_like(t,np.cos(th))],1)
    e1=np.stack([np.cos(th)*np.cos(a),np.cos(th)*np.sin(a),np.full_like(t,-np.sin(th))],1); e2=np.stack([-np.sin(a),np.cos(a),0*a],1)
    m=.5*(np.cos(be)*n+np.sin(be)*(np.cos(s)[:,None]*e1+np.sin(s)[:,None]*e2))
    # angular velocity = precession about lab z plus body-axis spin
    J=It*2*np.pi*prec*z+(Ip-It)*2*np.pi*prec*np.cos(th)*n+Ip*2*np.pi*spin*n
    ar=2*np.pi*10*t; radial=np.stack([np.cos(ar),np.sin(ar),0*ar],1); tang=np.cross(z,radial)
    outer_pos=Ro*radial; outer_v=Ro*2*np.pi*10*tang; outer_J=Ip*2*np.pi*29*z
    outer_m=.5*np.stack([np.cos(2*np.pi*29*t),np.sin(2*np.pi*29*t),0*t],1)
    rx=.2+.05*np.cos(2*np.pi*t); ry=.2-.05*np.cos(2*np.pi*t); vx=-.05*2*np.pi*np.sin(2*np.pi*t); vy=-vx
    pos=[np.stack([sign*rr if axis==0 else 0*rr,sign*rr if axis==1 else 0*rr,0*rr],1) for axis,rr in [(0,rx),(1,ry)] for sign in [-1,1]]
    vel=[np.stack([sign*vv if axis==0 else 0*vv,sign*vv if axis==1 else 0*vv,0*vv],1) for axis,vv in [(0,vx),(1,vy)] for sign in [-1,1]]
    pos+=[outer_pos,np.zeros_like(n)]; vel+=[outer_v,np.zeros_like(n)]; masses=[10]*4+[M,M]
    h0r,dr,hr=ring(probe,ringN)
    central=dipole(probe,J,G/c**2); outerspin=dipole(probe-outer_pos,outer_J,G/c**2)
    drag=central+outerspin+dr; h0=h0r-2*G/c**3*(np.cross(J,probe)/norm(probe)**3+np.cross(outer_J,probe-outer_pos)/norm(probe-outer_pos)[:,None]**3)
    h00=np.full(N,hr); massdrag=np.zeros_like(n)
    for mass,p,v in zip(masses,pos,vel):
        d=probe-p; rr=norm(d); h00+=2*G*mass/c**2/rr
        h0-=4*G*mass/c**3*v/rr[:,None]; massdrag+=-2*G*mass/c**2*np.cross(d,v)/rr[:,None]**3
    drag+=massdrag
    Bc=dipole(probe,m,mu); Bo=dipole(probe-outer_pos,outer_m,mu); B=Bc+Bo
    def wave(f,off):
        al=ar+off; chi=2*np.pi*f*t; p=np.stack([-np.sin(al),np.cos(al),0*al],1)
        return p*np.cos(chi)[:,None]+z*np.sin(chi)[:,None]
    rms=lambda x:float(np.sqrt(np.mean(x*x)))
    peak=lambda x:float(np.max(norm(x)))
    return dict(spin_Hz=spin,precession_Hz=prec,magnetic_tilt_deg=tilt,wave_axial_Hz=[wave1,wave2],central_drag_peak=peak(central),outer_spin_drag_peak=peak(outerspin),orbital_and_mass_current_drag_peak=peak(massdrag),ring_drag=peak(dr),total_drag_peak=peak(drag),h0_norm_peak=peak(h0),h00_min=float(h00.min()),h00_max=float(h00.max()),clock_fractional_slowing_peak=float(h00.max()/2),clock_delay_1s=float(np.trapezoid(h00/2,t)),B_peak_T=peak(B),central_B_peak_T=peak(Bc),B_projection_rms_T=[rms(np.sum(B*wave(wave1,0),axis=1)),rms(np.sum(B*wave(wave2,np.pi/2),axis=1))],mean_central_J=J.mean(axis=0).tolist())

configs=[('stationary',0,0,0),('precession_only',0,10,30),('axial_aligned',100,0,0),('axial_oblique',100,0,30),('combined_co',100,10,30),('combined_counter',-100,10,30),('combined_aligned_moment',100,10,0)]
runs={name:simulate(s,p,b) for name,s,p,b in configs}; fine={name:simulate(s,p,b,N=4001,ringN=4096) for name,s,p,b in configs}
# uniform perturbation bound on source-only local metric in box |x|,|y|<=.02, .03<=z<=.07.
# Use minimum vertical distance .03 for central, conservative distance .03 for all sources.
# h00 & spatial norm mass part = 2GM/c^2/d; EM ring T00=Tii trace-free, spatial norm <= h00.
# For spin bound use |J| <= Imax (|omega_p|+|omega_s|); h0 currents use speeds.
dmin=.03; masssum=40+2*M; grav=2*G*masssum/c**2/dmin+4*G*E/c**4/dmin
vsum=40*.05*2*np.pi+M*Ro*2*np.pi*10
Jmax=max(Ip,It)*2*np.pi*110+Ip*2*np.pi*29
shift=4*G*vsum/c**3/dmin+2*G*Jmax/c**3/dmin**2+4*G*E/c**4/dmin
bound=grav+shift # leading mass/ring block-diagonal plus time-space shift; neglect v^2, higher multipoles, stresses
result=dict(parameters=dict(probe_m=probe.tolist(),mass_each_kg=10,ring_energy_J=E,ring_radius_m=R,central_and_outer_mass_kg=M,magnetic_moment_Am2=.5,central_axis_tilt_deg=45,outer_orbit_Hz=10,outer_spin_lab_Hz=29),runs=runs,fine=fine,source_only_metric_perturbation_norm_bound=bound,ring_axis_analytic_drag=2*G*E*R/c**3/(R**2+.05**2)**1.5,approximation='Leading prescribed sources only: no supports, torques, magnet field stress-energy, or full Maxwell solution; static monopoles and quasistatic spin dipoles; no causal inference outside weak field.')
result['wave_controls']={str(f):simulate(100,10,30,*f,N=4001,ringN=4096) for f in [(0,0),(10,10),(10,-10),(-10,10),(100,-100)]}
result['central_rotational_energy_bound_J']=0.5*max(Ip,It)*(2*np.pi*110)**2
result['central_rotational_energy_mass_equivalent_kg']=result['central_rotational_energy_bound_J']/c**2
p=Path(__file__).with_name('multi_axis_gravity_results.json');p.write_text(json.dumps(result,indent=2));print(json.dumps({k:{q:v[q] for q in ['central_drag_peak','total_drag_peak','h0_norm_peak','h00_max','clock_delay_1s','B_peak_T','B_projection_rms_T']} for k,v in runs.items()},indent=2));print('bound',bound,'ring',result['ring_axis_analytic_drag']);print('fine',fine['combined_co']['total_drag_peak'],fine['combined_co']['B_projection_rms_T']);print('outer',runs['combined_co']['outer_spin_drag_peak'],runs['combined_co']['orbital_and_mass_current_drag_peak'])

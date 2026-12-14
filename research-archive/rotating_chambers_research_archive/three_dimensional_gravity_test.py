"""Leading weak-field prescribed-source calculation, SI units. Requires numpy and the
previous orbiting_gravity_sources.py for the background. No full Einstein-Maxwell,
confinement or support stresses, radiation, or backreaction. Center symmetry results
refer to the outer gravitational spheres only, not the background or Earth.
"""
import numpy as np, json
from pathlib import Path
from orbiting_gravity_sources import outer_background, rot, G,c,z,I,p
norm=lambda x: np.linalg.norm(x,axis=-1)
axes=np.eye(3); axis=np.ones(3)/np.sqrt(3)
# (starting radius direction, in-plane tangent, plane-precession axis)
planes=[(axes[0],axes[1],axes[0]),(axes[1],axes[2],axes[1]),(axes[2],axes[0],axes[2])]

def calc(N=8001,layout='coplanar',pairs=2,total=40.,radii=None,orb=10.,spin=-100.,pre=0.,sync=True,amp=.05,outer_plane=2.,spin_mode='normal',duration=2.):
    t=np.linspace(0,duration,N); M=total/(2*pairs); a=.07*(M/10)**(1/3); Is=.4*M*a*a
    radii=np.array(radii if radii is not None else [.35]*pairs)
    h,h0,w,T,outer=outer_background(t,outer_plane)
    gc=np.zeros((N,3)); gp=gc.copy(); wc=gc.copy(); wp=gc.copy(); tc=np.zeros((N,3,3)); tp=tc.copy(); hc=np.zeros(N); hp=hc.copy(); sc=gc.copy(); sp=gc.copy(); vc=gc.copy(); vp=gc.copy(); kin=np.zeros(N); pos=[]; vmax=0
    def source(r,v,J,x):
        d=x-r; D=norm(d); n=d/D[:,None]; H=2*G*M/c**2/D
        grav=-G*M*d/D[:,None]**3
        tide=G*M*(3*n[:,:,None]*n[:,None,:]-I)/D[:,None,None]**3
        a0=-4*G*M/c**3*v/D[:,None]-2*G/c**3*np.cross(J,d)/D[:,None]**3
        masscurrent=2*G*M/c**2*np.cross(v,d)/D[:,None]**3
        intrinsic=G/c**2*(3*n*np.sum(n*J,axis=1)[:,None]-J)/D[:,None]**3
        return H,grav,tide,a0,masscurrent,intrinsic
    for j in range(pairs):
        phase=0 if sync else (j*np.pi if pairs==2 else j*2*np.pi/3)
        R=radii[j]+amp*np.cos(2*np.pi*t+phase); dR=-amp*2*np.pi*np.sin(2*np.pi*t+phase)
        if layout=='rigid':
            # Orthogonal radius vectors rotated by the same rigid rotation; not three independent great circles.
            u=rot(axes[j],axis,2*np.pi*orb*t); du=2*np.pi*orb*np.cross(axis,u)
            n=np.broadcast_to(axis,u.shape); k=z; pf=float(pre if np.isscalar(pre) else pre[j]); ph=2*np.pi*pf*t
        else:
            if layout=='coplanar':
                u0=axes[0]; v0=axes[1]; k=axes[0]; theta=2*np.pi*orb*t+j*np.pi/pairs
            else:
                u0,v0,k=planes[j]; theta=2*np.pi*orb*t
            u=np.cos(theta)[:,None]*u0+np.sin(theta)[:,None]*v0
            n=np.broadcast_to(np.cross(u0,v0),u.shape); du=2*np.pi*orb*np.cross(n,u)
            pf=float(pre if np.isscalar(pre) else pre[j]); ph=2*np.pi*pf*t
        er=rot(u,k,ph); der=rot(du,k,ph)+2*np.pi*pf*np.cross(k,er); n=rot(n,k,ph)
        # Isotropic sphere: prescribe actual inertial angular velocity, no extra body-axis tracking unless specified.
        fs=spin if spin_mode!='alternating' else spin*(-1)**j
        spinaxis=er if spin_mode=='radial' else n
        J0=Is*2*np.pi*fs*spinaxis
        for sign in [1,-1]:
            r=sign*R[:,None]*er; v=sign*(dR[:,None]*er+R[:,None]*der)
            J=sign*J0 if spin_mode=='radial' else J0
            pos.append(r); vmax=max(vmax,float(norm(v).max())); kin+=.5*M*norm(v)**2+.5*Is*(2*np.pi*fs)**2
            H,A,Q,A0,W,S=source(r,v,J,np.zeros(3)); hc+=H; gc+=A;tc+=Q;vc+=W;sc+=S
            H,A,Q,A0,W,S=source(r,v,J,p); hp+=H;gp+=A;tp+=Q;vp+=W;sp+=S;h0+=A0
    wc=vc+sc; wp=vp+sp; h+=hp;w+=wp;T+=tp
    # Block metric g00=-1+h, spatial=(1+h)I, shift=h0. g^00 inverse Schur complement stays negative.
    # Ring h00 includes null pressure in background, spatial isotropic ansatz is only a diagnostic, not a full metric.
    clearance=min(float(norm(x-y).min())-2*a for i,x in enumerate(pos) for y in pos[i+1:]); outer_clear=min(float(norm(x-y).min())-a-.01 for x in pos for y in outer)
    min_probe=min(float(norm(x-p).min())-a for x in pos)
    peak=lambda x:float(norm(x).max()); tide=lambda x:float(np.abs(np.linalg.eigvalsh(x)).max()); mean=lambda x:float(np.trapezoid(x,t)/duration)
    return dict(center_accel_peak=peak(gc),center_tide_peak=tide(tc),center_drag_peak=peak(wc),center_drag_rms=float(np.sqrt(mean(norm(wc)**2))),center_orbit_peak=peak(vc),center_spin_peak=peak(sc),probe_total_drag_peak=peak(w),probe_gravity_drag_peak=peak(wp),probe_gravity_tide_peak=tide(tp),probe_total_tide_peak=tide(T),probe_gravity_accel_peak=peak(gp),probe_delay_per_s=mean(h/2),probe_h00_peak=float(h.max()),probe_shift_peak=peak(h0),probe_schur_correction_bound=float(h.max()+np.max(norm(h0)**2)),max_speed=vmax,peak_kinetic_J=float(kin.max()),min_mass_clearance=clearance,min_outer_clearance=outer_clear,min_probe_clearance=min_probe)

cases={
'four_static':dict(orb=0,spin=0,sync=False),
'four_coplanar_orbit':dict(spin=0,sync=False),
'four_coplanar_counterspin':dict(sync=False),
'four_perpendicular_equal_radius':dict(layout='independent'),
'four_perpendicular_staggered':dict(layout='independent',radii=[.35,.52]),
'four_perpendicular_precessing':dict(layout='independent',radii=[.35,.52],pre=[2.,-1.]),
'six_orthogonal_fixed':dict(layout='independent',pairs=3,radii=[.35,.52,.69]),
'six_orthogonal_precessing':dict(layout='independent',pairs=3,radii=[.35,.52,.69],pre=[1.,-2.,3.]),
'six_orthogonal_precessing_staggered_radial':dict(layout='independent',pairs=3,radii=[.35,.62,.89],pre=[1.,-2.,3.],sync=False),
'six_orthogonal_precessing_cospin':dict(layout='independent',pairs=3,radii=[.35,.52,.69],pre=[1.,-2.,3.],spin=100.),
'six_orthogonal_precessing_alternating':dict(layout='independent',pairs=3,radii=[.35,.52,.69],pre=[1.,-2.,3.],spin_mode='alternating'),
'six_orthogonal_precessing_radial_spin':dict(layout='independent',pairs=3,radii=[.35,.52,.69],pre=[1.,-2.,3.],spin_mode='radial'),
'six_orthogonal_precessing_60kg':dict(layout='independent',pairs=3,total=60.,radii=[.35,.52,.69],pre=[1.,-2.,3.]),
'six_rigid_triad':dict(layout='rigid',pairs=3),
'six_rigid_triad_precessing':dict(layout='rigid',pairs=3,pre=2.),
'six_rigid_triad_precessing_unsynced':dict(layout='rigid',pairs=3,pre=2.,sync=False),
}
if __name__=='__main__':
    coarse={k:calc(**v) for k,v in cases.items()}; fine={k:calc(N=16001,**v) for k,v in cases.items()}
    sweep=[dict(precession_Hz=f,**calc(layout='independent',pairs=3,radii=[.35,.52,.69],pre=[f,-f,2*f],N=8001)) for f in [0,.5,1,2,3,5,10]]
    results=dict(parameters=cases,coarse=coarse,fine=fine,sweep=sweep,limitations=__doc__)
    Path(__file__).with_name('three_dimensional_gravity_results.json').write_text(json.dumps(results,indent=2))
    for k,v in fine.items():print(k, 'drag',format(v['probe_total_drag_peak'],'.4e'),'center',format(v['center_drag_peak'],'.4e'),'tide center',format(v['center_tide_peak'],'.4e'),'tide probe',format(v['probe_total_tide_peak'],'.4e'),'delay',format(v['probe_delay_per_s'],'.4e'),'clear',round(v['min_mass_clearance'],4),'outer',round(v['min_outer_clearance'],4))
    print('sweep',[(r['precession_Hz'],r['probe_total_drag_peak'],r['center_tide_peak'],r['min_mass_clearance']) for r in sweep]);print('max peak relative diff',max(abs(fine[k]['probe_total_drag_peak']/v['probe_total_drag_peak']-1) for k,v in coarse.items()));print('max h',max(v['probe_h00_peak'] for v in fine.values()),'max shift',max(v['probe_shift_peak'] for v in fine.values()))

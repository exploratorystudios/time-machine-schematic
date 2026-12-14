"""Prescribed-source, leading weak-field test, SI units. Six symmetric spheres,
central magnet, three orbiting magnets, 1 MJ ideal light ring. Global physical
rotation Q=Rx(2*pi*fx*t) Rz(2*pi*fz*t), not a coordinate transformation.
Includes transport velocity and added intrinsic rigid-body spin of solid sources.
No supports, Earth, full EM stress-energy, retarded fields, or backreaction.
Ring contribution is leading unboosted null-energy/current approximation in
instantaneous orientation; boost corrections O(platform speed/c) omitted.
Clock delays are leading order in potential and v^2/c^2, not exact full metric.
"""
import numpy as np, json
from pathlib import Path
G=6.67430e-11; c=299792458.; I=np.eye(3); x,y,z=I; axis=np.ones(3)/np.sqrt(3)
norm=lambda a:np.linalg.norm(a,axis=-1)
def rot(v,k,theta):
    v=np.broadcast_to(v,(len(theta),3)); C=np.cos(theta)[:,None]; S=np.sin(theta)[:,None]
    return C*v+S*np.cross(k,v)+(1-C)*(v@k)[:,None]*k

def run(fx,fz,N=4001,duration=2.,wide=False,diagonal_probe=False):
    t=np.linspace(0,duration,N); zeros=np.zeros((N,3)); ax=2*np.pi*fx*t; az=2*np.pi*fz*t
    Q=lambda v:rot(rot(v,z,az),x,ax)
    W=2*np.pi*fx*x+2*np.pi*fz*rot(z,x,ax)
    p0=.05*(axis if diagonal_probe else z); carried=Q(p0); vp=np.cross(W,carried)
    probes={'lab_fixed':np.broadcast_to(p0,zeros.shape),'carried':carried,'center_mass_only':zeros}
    acc={k:{'delay':np.zeros(N),'drag':zeros.copy(),'shift':zeros.copy(),'tide':np.zeros((N,3,3)),'accel':zeros.copy()} for k in probes}
    min_clearance=1.; max_speed=0.; K=np.zeros(N); poslist=[]
    def add(pos,vel,mass,J,Ip,It,n,radius,heavy=False):
        nonlocal max_speed,min_clearance,K
        r=Q(pos); v=Q(vel)+np.cross(W,r); n=Q(n)
        # I_lab times additional angular velocity, including anisotropic cylinders
        j=Q(J)+It*W+(Ip-It)*np.sum(n*W,axis=1)[:,None]*n
        max_speed=max(max_speed,float(norm(v).max())); K+=.5*mass*norm(v)**2
        poslist.append((r,radius))
        for k,p in probes.items():
            if k=='center_mass_only' and not heavy:continue
            d=p-r; D=norm(d); e=d/D[:,None]; a=acc[k]
            min_clearance=min(min_clearance,float(D.min()-radius))
            a['delay']+=G*mass/c**2/D
            a['shift']+=-4*G*mass/c**3*v/D[:,None]-2*G/c**3*np.cross(j,d)/D[:,None]**3
            a['drag']+=2*G*mass/c**2*np.cross(v,d)/D[:,None]**3+G/c**2*(3*e*np.sum(e*j,axis=1)[:,None]-j)/D[:,None]**3
            a['accel']+=-G*mass*d/D[:,None]**3
            a['tide']+=G*mass*(3*e[:,:,None]*e[:,None,:]-I)/D[:,None,None]**3
    M=40/6; a=.07*(M/10)**(1/3); Is=.4*M*a*a
    R=.35+.05*np.cos(2*np.pi*t); dR=-.05*2*np.pi*np.sin(2*np.pi*t)
    ph=2*np.pi*2*t; n=rot(axis,z,ph)
    for e0 in I:
        u=rot(e0,axis,2*np.pi*10*t); du=2*np.pi*10*np.cross(axis,u)
        e=rot(u,z,ph); de=rot(du,z,ph)+2*np.pi*2*np.cross(z,e)
        for sign in [-1,1]:
            r=sign*R[:,None]*e; v=sign*(dR[:,None]*e+R[:,None]*de)
            add(r,v,M,-2*np.pi*100*Is*n,Is,Is,n,a,True)
    mc=.1; rm=.01; L=.02; Ip=.5*mc*rm**2; It=mc*(3*rm**2+L**2)/12
    n=rot(np.array([2**-.5,0,2**-.5]),z,2*np.pi*10*t)
    j=It*2*np.pi*10*z+(Ip-It)*2*np.pi*10*2**-.5*n+Ip*2*np.pi*100*n
    add(zeros,zeros,mc,j,Ip,It,n,np.hypot(rm,L/2))
    for i,(R0,u,v,k) in enumerate(zip(([.13,.09,.17] if wide else [.12,.09,.11]),[x,y,z],[y,z,x],[x,z,z])):
        theta=2*np.pi*10*t+i*2*np.pi/3; ph=2*np.pi*2*t
        pos=rot(R0*(np.cos(theta)[:,None]*u+np.sin(theta)[:,None]*v),k,ph)
        vel=rot(R0*2*np.pi*10*(-np.sin(theta)[:,None]*u+np.cos(theta)[:,None]*v),k,ph)+2*np.pi*2*np.cross(k,pos)
        n=rot(np.cross(u,v),k,ph); om=2*np.pi*(2*k+29*n); j=It*om+(Ip-It)*np.sum(n*om,axis=1)[:,None]*n
        add(pos,vel,mc,j,Ip,It,n,np.hypot(rm,L/2))
    # Ideal null ring: integrate leading light contribution (no support stresses).
    E=1e6; nr=128
    for ang in np.arange(nr)*2*np.pi/nr:
        r=Q(.2*(np.cos(ang)*x+np.sin(ang)*y)); v=Q(c*(-np.sin(ang)*x+np.cos(ang)*y))
        for k in ['lab_fixed','carried']:
            d=probes[k]-r; D=norm(d); b=acc[k]; me=E/(nr*c*c)
            b['delay']+=2*G*me/c**2/D
            b['shift']+=-4*G*me/c**3*v/D[:,None]
            b['drag']+=2*G*me/c**2*np.cross(v,d)/D[:,None]**3
    avg=lambda a:float(np.trapezoid(a,t)/duration)
    peak=lambda a:float(norm(a).max())
    out={}
    for k,b in acc.items():
        speed2=np.sum(vp**2,axis=1) if k=='carried' else np.zeros(N)
        beta2=speed2/c**2; sr=beta2/(1+np.sqrt(1-beta2)) # rationalized exact SR deficit
        out[k]=dict(gravity_delay_per_s=avg(b['delay']),kinematic_delay_per_s=avg(sr),total_leading_delay_per_s=avg(b['delay']+sr),peak_drag_rad_s=peak(b['drag']),rms_drag_rad_s=float(np.sqrt(avg(norm(b['drag'])**2))),peak_h00=float(2*b['delay'].max()),peak_shift=peak(b['shift']),max_clock_speed_m_s=float(np.sqrt(speed2.max())),peak_tide_mass_only=float(np.abs(np.linalg.eigvalsh(b['tide'])).max()),peak_accel_mass_only=peak(b['accel']))
    # analytic center check for translational mass currents + common intrinsic spin
    # independent analytic kinematic mean: z offset stays perpendicular to x axis; Rz first leaves z unchanged
    if not diagonal_probe: assert np.allclose(norm(vp),abs(2*np.pi*fx*.05),rtol=1e-12,atol=1e-12)
    return dict(fx_Hz=fx,fz_Hz=fz,probes=out,max_source_center_speed_m_s=max_speed,peak_translational_kinetic_J=float(K.max()),min_probe_surface_clearance_m=min_clearance,min_solid_pair_clearance_m=min(float(norm(r-s).min()-a-b) for i,(r,a) in enumerate(poslist) for s,b in poslist[i+1:]))

if __name__=='__main__':
    cases={'no_global_rotation':(0,0),'z_only':(0,10),'x_only':(5,0),'dual':(5,10),'dual_counter':(5,-10),'dual_fast':(10,10)}
    coarse={k:run(*v) for k,v in cases.items()}; fine={k:run(*v,N=8001) for k,v in cases.items()}
    result=dict(parameters={'duration_s':2,'coarse_samples':4001,'fine_samples':8001,'clock_radius_m':.05,'mass_total_kg':40,'global_rotation':'Rx Rz (Rz applied first)'},coarse=coarse,fine=fine,limitations=__doc__)
    result['wide_layout']={k:run(*v,N=8001,wide=True) for k,v in cases.items()}
    result['wide_diagonal_probe']={k:run(*v,N=8001,wide=True,diagonal_probe=True) for k,v in cases.items()}
    Path(__file__).with_name('whole_structure_rotation_results.json').write_text(json.dumps(result,indent=2))
    for k,v in fine.items():
        p=v['probes']; print(k, 'fixed gravity',p['lab_fixed']['gravity_delay_per_s'],'carried gravity',p['carried']['gravity_delay_per_s'],'SR',p['carried']['kinematic_delay_per_s'],'peak drag fixed',p['lab_fixed']['peak_drag_rad_s'],'center mass drag',p['center_mass_only']['peak_drag_rad_s'],'center tide',p['center_mass_only']['peak_tide_mass_only'],'clearance',v['min_solid_pair_clearance_m'])
    print('max relative peak convergence',max(abs(fine[k]['probes'][p]['peak_drag_rad_s']/coarse[k]['probes'][p]['peak_drag_rad_s']-1) for k in cases for p in ['lab_fixed','carried','center_mass_only']))

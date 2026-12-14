"""Two nested rotating chambers; prescribed slow solid sources, ideal light rings.
Leading near-zone weak-field model, SI. No supports, recoil, EM backreaction,
standing-wave stress tensor or complete nonlinear Einstein-Maxwell solution.
Ring's unboosted null-source contribution is illustrative, lacks confinement stress.
"""
import numpy as np, json
from pathlib import Path
G=6.67430e-11; c=299792458.; w=2*np.pi
I=np.eye(3); x,y,z=I; axis=np.ones(3)/np.sqrt(3)
norm=lambda a:np.linalg.norm(a,axis=-1)
def rot(v,k,theta):
    v=np.broadcast_to(v,(len(theta),3)); C=np.cos(theta)[:,None]; S=np.sin(theta)[:,None]
    return C*v+S*np.cross(k,v)+(1-C)*(v@k)[:,None]*k

def chamber(t,s=1.,rate=1.,globalrate=1.):
    N=len(t); zz=np.zeros((N,3)); u=t*rate
    ax=w*10*globalrate*t; az=ax
    Q=lambda v:rot(rot(v,z,az),x,ax)
    W=w*10*globalrate*(x+rot(z,x,ax)); out=[]
    def add(p,v,m,j,Ip,It,n,a):
        p=Q(p)*s; v=Q(v)*s+np.cross(W,p); n=Q(n)
        j=Q(j)*s**5*rate+s**5*(It*W+(Ip-It)*np.sum(n*W,axis=1)[:,None]*n)
        out.append((p,v,m*s**3,j,a*s))
    M=40/6; a=.07*(M/10)**(1/3); Is=.4*M*a*a
    R=.35+.05*np.cos(w*u); dR=-.05*w*np.sin(w*u)*rate
    ph=w*2*u; n=rot(axis,z,ph)
    for e0 in I:
        q=rot(e0,axis,w*10*u); e=rot(q,z,ph)
        de=rate*(rot(w*10*np.cross(axis,q),z,ph)+w*2*np.cross(z,e))
        for sign in (-1,1):add(sign*R[:,None]*e,sign*(dR[:,None]*e+R[:,None]*de),M,-w*100*Is*n,Is,Is,n,a)
    m=.1; rm=.01; L=.02; Ip=.5*m*rm**2; It=m*(3*rm**2+L**2)/12
    n=rot(np.array([2**-.5,0,2**-.5]),z,w*10*u)
    j=It*w*10*z+(Ip-It)*w*10*2**-.5*n+Ip*w*100*n
    add(zz,zz,m,j,Ip,It,n,np.hypot(rm,L/2))
    for i,(R0,b,d,k) in enumerate(zip([.13,.09,.17],[x,y,z],[y,z,x],[x,z,z])):
        th=w*10*u+i*w/3; ph=w*2*u
        p=rot(R0*(np.cos(th)[:,None]*b+np.sin(th)[:,None]*d),k,ph)
        v=rate*(rot(R0*w*10*(-np.sin(th)[:,None]*b+np.cos(th)[:,None]*d),k,ph)+w*2*np.cross(k,p))
        n=rot(np.cross(b,d),k,ph); om=w*(2*k+29*n); j=It*om+(Ip-It)*np.sum(n*om,axis=1)[:,None]*n
        add(p,v,m,j,Ip,It,n,np.hypot(rm,L/2))
    return out,Q,W

def fields(p,sources):
    U=np.zeros(len(p)); D=np.zeros_like(p); h=np.zeros_like(p); T=np.zeros((len(p),3,3)); clearance=float('inf')
    for r,v,m,j,a in sources:
        d=p-r; l=norm(d); e=d/l[:,None]; clearance=min(clearance,float(l.min()-a))
        U+=G*m/c**2/l
        D+=2*G*m/c**2*np.cross(v,d)/l[:,None]**3+G/c**2*(3*e*np.sum(e*j,axis=1)[:,None]-j)/l[:,None]**3
        h+=-4*G*m/c**3*v/l[:,None]-2*G/c**3*np.cross(j,d)/l[:,None]**3
        T+=G*m*(3*e[:,:,None]*e[:,None,:]-I)/l[:,None,None]**3
    return U,D,h,T,clearance

def ring(p,Q,s,offset=0,n=96):
    U=np.zeros(len(p)); D=np.zeros_like(p); h=np.zeros_like(p); E=1e6*s**3
    for a in np.arange(n)*w/n:
        r=Q(.2*s*(np.cos(a)*x+np.sin(a)*y))+offset; v=Q(c*(-np.sin(a)*x+np.cos(a)*y)); d=p-r; l=norm(d); m=E/(n*c*c)
        U+=2*G*m/c**2/l; D+=2*G*m/c**2*np.cross(v,d)/l[:,None]**3; h+=-4*G*m/c**3*v/l[:,None]
    return U,D,h

def run(scale=5,R=3,fo=10,rate=.2,globalrate=.2,N=8001,duration=5):
    t=np.linspace(0,duration,N); small,Q,W=chamber(t); large,LQ,LW=chamber(t,scale,rate,globalrate)
    q=Q(.05*axis); vi=np.cross(W,q); center=R*(np.cos(w*fo*t)[:,None]*x+np.sin(w*fo*t)[:,None]*y); vo=R*w*fo*(-np.sin(w*fo*t)[:,None]*x+np.cos(w*fo*t)[:,None]*y); p=center+q; v=vo+vi
    U,D,h,T,clear=fields(p,large); lr,ld,lh=ring(p,LQ,scale); U+=lr; D+=ld; h+=lh
    local,_,_,_,_=fields(q,small); local+=ring(q,Q,1)[0]
    # matched mass, and instant total intrinsic + orbital J about central chamber center
    M=sum(a[2] for a in large); J=sum((m*np.cross(r,vel)+j for r,vel,m,j,a in large),np.zeros_like(p)); l=norm(p); e=p/l[:,None]
    U_sphere=G*M/c**2/l
    D_sphere=G/c**2*(3*e*np.sum(e*J,axis=1)[:,None]-J)/l[:,None]**3
    b=norm(v)**2/c**2; sr=b/(1+np.sqrt(1-b)); avg=lambda a:float(np.trapezoid(a,t)/duration)
    # maximum conservative chamber bounding radius from solid sources; pair overlap checked sampled
    envelope=lambda ss:max(float(norm(r).max()+a) for r,vel,m,j,a in ss)
    pair=lambda ss:min(float(norm(r-p).min()-a-b) for i,(r,v,m,j,a) in enumerate(ss) for p,v,m,j,b in ss[i+1:])
    return dict(scale=scale,orbit_radius_m=R,orbit_Hz=fo,large_rate_multiplier=rate,large_global_multiplier=globalrate,large_solid_mass_kg=M,small_solid_mass_kg=sum(a[2] for a in small),mean_external_gravity=avg(U),mean_sphere_gravity=avg(U_sphere),peak_external_gravity=float(U.max()),external_gravity_peak_to_peak=float(np.ptp(U)),mean_local_gravity=avg(local),mean_SR=avg(sr),mean_velocity_cross=avg(np.sum(vo*vi,axis=1)/c**2),delay_ps_per_hour=avg(sr+U+local)*3600e12,peak_external_drag_rad_s=float(norm(D).max()),peak_matched_J_dipole_drag_rad_s=float(norm(D_sphere).max()),peak_external_shift=float(norm(h).max()),peak_external_tide_s2=float(np.abs(np.linalg.eigvalsh(T)).max()),peak_speed_m_s=float(norm(v).max()),min_external_probe_clearance_m=clear,min_envelope_separation_m=R-envelope(small)-envelope(large),small_internal_clearance_m=pair(small),large_internal_clearance_m=pair(large),max_large_source_center_speed_m_s=max(float(norm(v).max()) for r,v,m,j,a in large),peak_local_plus_external_h00=float(2*(local+U).max()))
if __name__=='__main__':
    cases={'stationary_large':run(rate=0,globalrate=0),'scaled_rotation':run(),'same_frequencies':run(rate=1,globalrate=1),'reverse_large_rotation':run(rate=-.2,globalrate=-.2),'no_external_orbit':run(fo=0),'slow_orbit':run(fo=1),'refined':run(N=16001)}
    Path(__file__).with_name('nested_chamber_results.json').write_text(json.dumps({'cases':cases,'limitations':__doc__},indent=2))
    for k,a in cases.items():print(k, {i:a[i] for i in ['mean_external_gravity','mean_sphere_gravity','external_gravity_peak_to_peak','mean_local_gravity','mean_SR','delay_ps_per_hour','peak_external_drag_rad_s','peak_matched_J_dipole_drag_rad_s','peak_external_shift','peak_local_plus_external_h00','min_envelope_separation_m','small_internal_clearance_m','large_internal_clearance_m']})

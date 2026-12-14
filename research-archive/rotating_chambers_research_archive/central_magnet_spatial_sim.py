import json
from pathlib import Path
import numpy as np
from scipy.integrate import solve_ivp
from scipy.special import spherical_jn
G=6.67430e-11; c=299792458.; mu=1e-7
M=10.; R=.2; a=.05; fg=1.; fr=10.; fo=10.; fs=19.; fac=19.
lam=.1; radius=.01; orbit=.12; moment=.5; carrier=c/lam
A=.75; beta_amp=1.2; gc=.75; go=.35; bscale=mu*moment/orbit**3
T=1.; k=2*np.pi/lam
# Normalized sphere Fourier integral: volume average cos(q.r).
def sphere(z): return 1. if z==0 else 3*spherical_jn(1,z)/z
w={'overlapping':(1+sphere(2*k*radius))/2,'perpendicular':sphere(np.sqrt(2)*k*radius)}
# Same profile normalization assumed for global modes, g values are antinode reference couplings.
sx=np.array([[0,1],[1,0]],complex); sy=np.array([[0,-1j],[1j,0]],complex); sz=np.diag([1.,-1.]); I=np.eye(2,dtype=complex)
# magnet angle in lab; outer moment spins at fs relative to orbital frame
cases={'absent':None,'stationary':0.,'co-orbit':fo,'counter-orbit':-fo,'co-spin (lab)':fo+fs,'counter-spin (lab)':-(fo+fs),'co-spin (19 Hz lab)':fs,'counter-spin (19 Hz lab)':-fs}
# Physical point dipole center field in near-field approximation, outer AC current envelope.
def outer(t):
    theta=2*np.pi*fo*t; phi=2*np.pi*fs*t
    n=np.array([np.cos(theta),np.sin(theta)])
    m=np.array([np.cos(theta+phi),np.sin(theta+phi)])*(1+.5*np.cos(2*np.pi*fac*t))
    return 3*n*np.dot(n,m)-m # B/Bscale

def tidal(t):
    rx=R+a*np.cos(2*np.pi*fg*t); ry=R-a*np.cos(2*np.pi*fg*t)
    return 6*G*M*(rx**-3-ry**-3)

def h(t,geom,fc,bit=0):
    # scalar envelope beta is imposed as a coupling control, not quantum state population ratio.
    beta=beta_amp*np.sin(2*np.pi*t); vis=1/np.cosh(beta)
    al=2*np.pi*fr*t; axis=np.array([np.cos(al),np.sin(al)])
    central=0. if fc is None else gc*np.cos(2*np.pi*fc*t-al)
    outer_g=go*np.dot(outer(t),axis)
    gy=w[geom]*vis*(central+outer_g)
    # geometric redshift estimate (not full cavity perturbation): half differential shift
    gz=0. if geom=='overlapping' else carrier*tidal(t)*.05**2/(4*c*c)*np.cos(2*al)
    # bit is a late additional detuning, only activated in second half in causality check
    det=A*np.sin(2*np.pi*t)+.22*np.tanh(beta)+gz+bit*.4
    return det*sz+gy*sy

def evolve(geom,fc,rtol=1e-10,atol=1e-12,bit=0):
    ts=np.linspace(0,T,1001)
    def rhs(t,y):return (-2j*np.pi*h(t,geom,fc,bit if t>=.5 else 0)@y.reshape(2,2)).ravel()
    sol=solve_ivp(rhs,(0,T),I.ravel(),method='DOP853',t_eval=ts,rtol=rtol,atol=atol,max_step=.005)
    assert sol.success
    return sol.y.T.reshape(-1,2,2)

def metrics(u):
    # process fidelity between U(t) and U(T-t), not U(T) U(T-t)^dagger
    inner=np.einsum('tij,tij->t',u.conj(),u[::-1])/2
    return {'return_fidelity':float(abs(np.trace(u[-1])/2)**2),'minimum_mirror_process_fidelity':float(np.min(abs(inner)**2)), 'max_transfer':float(np.max(abs(u[:,1,0])**2)), 'unitarity_error':float(np.max(np.abs(u.conj().transpose(0,2,1)@u-I)))}
res={'assumptions':{'lambda_m':lam,'magnet_radius_m':radius,'orbit_radius_m':orbit,'outer_moment_Am2':moment,'carrier_Hz':carrier,'central_coupling_Hz':gc,'outer_coupling_Hz':go,'rotation_Hz':fr,'orbit_Hz':fo,'spin_relative_Hz':fs,'current_modulation_Hz':fac,'beta_amplitude':beta_amp,'duration_s':T,'mass_kg_each':M,'mass_mean_distance_m':R,'mass_amplitude_m':a,'gravity_frequency_Hz':fg},'overlap':w,'outer_field_scale_T':bscale,'peak_tidal_difference_s-2':float(max(abs(tidal(t)) for t in np.linspace(0,1,10001))),'runs':[]}
for geom in w:
    for name,fc in cases.items():
        u=evolve(geom,fc,1e-9,1e-11); v=evolve(geom,fc,1e-11,1e-13)
        r={'geometry':geom,'case':name,'central_lab_rotation_Hz':fc,**metrics(v),'convergence_max_matrix_element':float(np.max(abs(u-v)))}
        res['runs'].append(r)
# Independent explicit causal instrument check: split at intervention and compare all outcomes.
# For initially entangled qubits, local unitary after an earlier Z record is trace preserving.
for geom in w:
    fc=fo
    # same early evolution for both future interventions; integrate late segment separately.
    early=solve_ivp(lambda t,y:(-2j*np.pi*h(t,geom,fc)@y.reshape(2,2)).ravel(),(0,.25),I.ravel(),rtol=1e-11,atol=1e-13,method='DOP853',max_step=.005).y[:,-1].reshape(2,2)
    probs=[]
    for bit in [-1,1]:
        later=solve_ivp(lambda t,y:(-2j*np.pi*h(t,geom,fc,bit if t>=.5 else 0)@y.reshape(2,2)).ravel(),(.25,1),I.ravel(),rtol=1e-11,atol=1e-13,method='DOP853',max_step=.005).y[:,-1].reshape(2,2)
        # early projective outcome p_i multiplied by summed late outcome probability.
        v=early[:,0]; probs.append([float(abs(v[i])**2*np.sum(abs(later[:,i])**2)) for i in range(2)])
    res.setdefault('causal_check',[]).append({'geometry':geom,'earlier_probabilities_summed_over_late_outcomes':probs,'max_difference':float(np.max(abs(np.array(probs[0])-probs[1])))})
res['peak_half_differential_gravity_Hz']=carrier*res['peak_tidal_difference_s-2']*.05**2/(4*c*c)
path=Path(__file__).with_name('central_magnet_spatial_results.json'); path.write_text(json.dumps(res,indent=2)); print(json.dumps(res,indent=2))

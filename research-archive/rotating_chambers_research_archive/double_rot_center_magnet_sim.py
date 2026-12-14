import json, math
import numpy as np
from scipy.integrate import solve_ivp

# Pauli matrices
sx = np.array([[0,1],[1,0]],dtype=complex)
sy = np.array([[0,-1j],[1j,0]],dtype=complex)
sz = np.array([[1,0],[0,-1]],dtype=complex)
I2 = np.eye(2,dtype=complex)

# Base parameters (effective model, in Hz unless dimensionless noted)
params = {
    'f0': 1000.0,
    'A_mod': 0.75,          # standing-wave opposing frequency modulation amplitude
    'Omega_m': 2*np.pi*1.0, # modulation frequency 1 Hz
    'beta0': 0.0,
    'beta1': 1.2,
    'Omega_beta': 2*np.pi*1.0,
    'k_beta_detune': 0.22,
    'J0': 0.28,             # EM drive base strength
    'J_orb': 0.35,
    'J_spin': 0.22,
    'Omega_orb': 2*np.pi*10.0,  # circles around waves at 10 Hz
    'Omega_spin': 2*np.pi*19.0, # rotates in place at 19 Hz
    'phi_spin': np.pi/2,
    'B_center': 0.18,       # central static magnet bias
    'g_perp': 0.32,         # effective quadrupole tidal coupling for perpendicular geometry
    'g_overlap': 1e-3,      # very small residual diff coupling for overlapping geometry
    'Omega_g': 2*np.pi*1.0, # moving-mass quadrupole frequency 1 Hz
    'Omega_r': 2*np.pi*10.0,# standing-wave rotation relative to quadrupole at 10 Hz
    'T': 1.0,
}


def beta(t,p):
    return p['beta0'] + p['beta1']*np.sin(p['Omega_beta']*t)

def visibility(t,p):
    b=beta(t,p)
    return 1.0/np.cosh(b)

def delta_freq(t,p):
    # oppositionally modulated frequencies: fx=f0+A sin, fy=f0-A sin
    return p['A_mod']*np.sin(p['Omega_m']*t)  # half-difference in Hz

def grav_q(t,p,geom):
    # rotating quadrupole projection simplified to sidebanded differential term
    amp = p['g_perp'] if geom=='perpendicular' else p['g_overlap']
    return amp*np.cos(p['Omega_g']*t)*np.cos(2*p['Omega_r']*t)

def grav_xy(t,p,geom):
    amp = p['g_perp'] if geom=='perpendicular' else p['g_overlap']
    return -amp*np.cos(p['Omega_g']*t)*np.sin(2*p['Omega_r']*t)

def em_drive(t,p):
    # double rotation: one component circles around modes, another rotates 'in place'
    jx = p['J_orb']*np.cos(p['Omega_orb']*t) + p['J_spin']*np.cos(p['Omega_spin']*t + p['phi_spin'])
    jy = p['J_orb']*np.sin(p['Omega_orb']*t) + p['J_spin']*np.sin(p['Omega_spin']*t + p['phi_spin'])
    return jx, jy

def H_eff(t,p,geom,magnet=True):
    b = beta(t,p)
    vis = 1.0/np.cosh(b)
    det = delta_freq(t,p) + p['k_beta_detune']*np.tanh(b) + grav_q(t,p,geom)
    jx, jy = em_drive(t,p)
    gx = grav_xy(t,p,geom)
    # visibility modulates couplings, center magnet as static z-bias
    hz = det + (p['B_center'] if magnet else 0.0)
    hx = vis*jx + gx
    hy = vis*jy
    return hx*sx + hy*sy + hz*sz


def evolve(p,geom='perpendicular',magnet=True,rtol=1e-10,atol=1e-12,steps=3001):
    T=p['T']
    ts=np.linspace(0,T,steps)
    U0=np.eye(2,dtype=complex).reshape(-1)
    def rhs(t,y):
        U=y.reshape(2,2)
        H=H_eff(t,p,geom,magnet)
        dU=-1j*2*np.pi*H@U
        return dU.reshape(-1)
    sol=solve_ivp(rhs,[0,T],U0,t_eval=ts,method='DOP853',rtol=rtol,atol=atol)
    Us=sol.y.T.reshape(-1,2,2)
    return ts,Us


def process_fidelity(U):
    return abs(np.trace(U)/2.0)**2

def state_fidelity(psi,phi):
    return abs(np.vdot(psi,phi))**2

def metrics_for_run(ts,Us,p,geom,magnet=True):
    Ufinal=Us[-1]
    # unitarity error
    unitarity=max(np.linalg.norm(U.conj().T@U-I2,ord=2) for U in Us)
    # process fidelity to identity after one full cycle
    Fp=process_fidelity(Ufinal)
    # max transfer from |0> to |1>
    psi0=np.array([1,0],dtype=complex)
    basis1=np.array([0,1],dtype=complex)
    probs=[]
    traj=[]
    for U in Us:
        psi=U@psi0
        probs.append(abs(np.vdot(basis1,psi))**2)
        traj.append(psi)
    max_transfer=float(np.max(probs))
    # retracing under full-cycle self-comparison: compare state at t with conjugate reverse map back from final
    # If evolution retraces, U(T-t) ~ U(T) U(t)^dagger, so compare states accordingly.
    rev_fids=[]
    n=len(ts)
    for i in range(n):
        psi_fwd=Us[i]@psi0
        psi_back=Ufinal@(Us[n-1-i].conj().T)@psi0
        rev_fids.append(state_fidelity(psi_fwd,psi_back))
    min_retrace=float(np.min(rev_fids))
    # phase-clock displacement from differential frequency only
    dphase=2*np.pi*np.trapz([2*delta_freq(t,p) for t in ts],ts) # total relative phase (rad)
    phase_cycles=float(dphase/(2*np.pi))
    # amplitude-balance visibility range
    vis_vals=[visibility(t,p) for t in ts]
    # interference readout for overlapping uncoupled pair (diagnostic)
    if geom=='overlapping':
        delta_theta=np.zeros_like(ts)
        dth=0.0
        for i in range(1,len(ts)):
            dt=ts[i]-ts[i-1]
            dth += 2*np.pi*(2*delta_freq(ts[i-1],p))*dt
            delta_theta[i]=dth
        inten=(np.cosh(0)**0) # dummy
        intens=0.5*(1+np.array([visibility(t,p)*np.cos(dtth) for t,dtth in zip(ts,delta_theta)]))
        Imin=float(np.min(intens)); Imax=float(np.max(intens))
    else:
        Imin=Imax=None
    return {
        'geometry': geom,
        'magnet': magnet,
        'final_process_fidelity': float(Fp),
        'max_mode_transfer': max_transfer,
        'min_retrace_fidelity': min_retrace,
        'max_unitarity_error': float(unitarity),
        'phase_clock_cycles': phase_cycles,
        'visibility_min': float(np.min(vis_vals)),
        'visibility_max': float(np.max(vis_vals)),
        'overlap_intensity_min': Imin,
        'overlap_intensity_max': Imax,
    }

# Channel test: can future choice alter earlier record?
def causality_test(p,geom,magnet=True):
    # two future choices encoded by flipping sign of spin-rotation phase phi_spin at t>0.5T.
    # Receiver 'earlier record' modeled as measurement statistics at t=0.25T; under standard unitary evolution and no postselection,
    # changing later Hamiltonian segment should not alter earlier reduced stats.
    T=p['T']
    t_meas=0.25*T
    def evolve_until_choice(choice_sign):
        ts=np.linspace(0,T,2401)
        U=np.eye(2,dtype=complex)
        psi0=np.array([1,0],dtype=complex)
        p_local=dict(p)
        probs=[]
        for i in range(len(ts)-1):
            t=ts[i]; dt=ts[i+1]-ts[i]
            if t>=0.5*T:
                p_local['phi_spin']=choice_sign*abs(p['phi_spin'])
            else:
                p_local['phi_spin']=abs(p['phi_spin'])
            H=H_eff(t,p_local,geom,magnet)
            U_step = np.linalg.expm(-1j*2*np.pi*H*dt) if hasattr(np.linalg,'expm') else None
            # fallback with eig decomposition
            w,v=np.linalg.eigh(H)
            U_step=(v@np.diag(np.exp(-1j*2*np.pi*w*dt))@v.conj().T)
            U=U_step@U
            psi=U@psi0
            probs.append((ts[i+1], abs(psi[1])**2))
        # interpolate earlier measurement probability
        arr=np.array(probs)
        idx=np.searchsorted(arr[:,0],t_meas)
        return float(arr[idx,1])
    p_plus=evolve_until_choice(+1)
    p_minus=evolve_until_choice(-1)
    return {'earlier_prob_choice_plus':p_plus,'earlier_prob_choice_minus':p_minus,'deltaP':p_plus-p_minus}

# Do runs and convergence checks
results={'parameters':{k:(float(v) if isinstance(v,(int,float,np.floating)) else v) for k,v in params.items()}, 'runs':[], 'convergence':{}, 'causality':[]}
for geom in ['overlapping','perpendicular']:
    ts1,U1=evolve(params,geom,magnet=True,rtol=1e-9,atol=1e-11,steps=2001)
    ts2,U2=evolve(params,geom,magnet=True,rtol=1e-11,atol=1e-13,steps=4001)
    # compare final U
    err=np.linalg.norm(U2[-1]-U1[-1],ord=2)
    results['convergence'][geom]=float(err)
    results['runs'].append(metrics_for_run(ts2,U2,params,geom,magnet=True))
    # without center magnet for comparison
    ts3,U3=evolve(params,geom,magnet=False,rtol=1e-11,atol=1e-13,steps=4001)
    met_nomag=metrics_for_run(ts3,U3,params,geom,magnet=False)
    results['runs'].append(met_nomag)
    # Causality test magnet true
    results['causality'].append({'geometry':geom,'magnet':True,**causality_test(params,geom,True)})

# Additional comparison values of what center magnet changes
# compute difference in process fidelity and transfer
summary={}
for geom in ['overlapping','perpendicular']:
    withmag=[r for r in results['runs'] if r['geometry']==geom and r['magnet']][0]
    nomag=[r for r in results['runs'] if r['geometry']==geom and not r['magnet']][0]
    summary[geom]={
        'delta_process_fidelity_due_to_magnet': withmag['final_process_fidelity']-nomag['final_process_fidelity'],
        'delta_max_transfer_due_to_magnet': withmag['max_mode_transfer']-nomag['max_mode_transfer'],
        'delta_retrace_due_to_magnet': withmag['min_retrace_fidelity']-nomag['min_retrace_fidelity'],
    }
results['magnet_effect']=summary

with open('/mnt/data/double_rot_center_magnet_results.json','w') as f:
    json.dump(results,f,indent=2)
print(json.dumps(results,indent=2))

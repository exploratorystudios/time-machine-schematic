"""Crossed-mode quadrupole: weak-field point masses + prescribed two-mode Hamiltonian.
Not a Maxwell/Einstein solver. Magnetic coupling and mode redshift projection are
explicit toy assumptions. Frequencies in Hz, time in seconds. Run with scipy,numpy.
"""
import numpy as np
from scipy.integrate import solve_ivp
from pathlib import Path
import json
G=6.67430e-11; c=299792458.; M=10.; R=.2; a=.05; ell=.05
f0=1000.; A=np.pi/4; fg=1.; fr=10.; fb=19.; J0=.25; JB=.4; T=1.
I=np.eye(2,dtype=complex); X=np.array([[0,1],[1,0]],complex); Y=np.array([[0,-1j],[1j,0]],complex); Z=np.diag([1.,-1.]).astype(complex)
def grav(t):
    rx=R+a*np.cos(2*np.pi*fg*t); ry=R-a*np.cos(2*np.pi*fg*t)
    phi=-2*G*M*(1/rx+1/ry)
    Q=6*G*M*(rx**-3-ry**-3)
    return phi,Q
Qmax=abs(grav(0)[1]); gphys=f0*ell**2*Qmax/(4*c*c)
# Rotation of projection axes; optional real rotating-basis connection separately.
def terms(t,phase,g,connection=0.,mag=True):
    phi,Q=grav(t); alpha=4*np.pi*fr*t
    fx=A*np.sin(2*np.pi*fg*t); fy=A*np.sin(2*np.pi*fg*t+phase)
    d=(fx-fy)/2; common=(fx+fy)/2
    tide=-g*Q/Qmax
    B=J0+JB*np.cos(2*np.pi*fb*t) if mag else 0.
    # q-1 evaluated without subtractive cancellation (q itself rounds to 1).
    dq=(2*phi/c**2)/(1+np.sqrt(1+2*phi/c**2))
    H=(1+dq)*((d+tide*np.cos(alpha))*Z+(B-tide*np.sin(alpha))*X-connection*Y)
    return H,common,dq

def evolve(phase,g,protocol,rtol,connection=0.,mag=True):
    def rhs(t,y,second):
        if second and protocol=='full inverse': H=-terms(T-t,phase,g,connection,mag)[0]
        else:
            H=terms(t,phase,g,connection,mag)[0]
            if second and protocol=='magnetic inverse' and mag:
                # Reverse magnetic term in reverse chronological order only.
                H=H-2*(J0+JB*np.cos(2*np.pi*fb*t))*X
        return (-2j*np.pi*H@y.reshape(2,2)).ravel()
    def run(lo,hi,U,second):
        return solve_ivp(lambda t,y:rhs(t,y,second),(lo,hi),U.ravel(),rtol=rtol,atol=rtol/100,method='DOP853',dense_output=True)
    p=run(0,.5,I,False); q=run(.5,1,p.y[:,-1].reshape(2,2),True)
    assert p.success and q.success
    ts=np.linspace(0,1,1001); us=np.array([(p if t<=.5 else q).sol(t).reshape(2,2) for t in ts]); U=us[-1]
    # Entire trajectory fidelity on single-excitation subspace, insensitive to global phase.
    overlap=np.einsum('tij,tij->t',us[:501][::-1].conj(),us[500:])/2
    proc=lambda u:float(abs(np.trace(u)/2)**2)
    return {'end_fidelity':proc(U),'mid_fidelity':proc(us[500]),'min_retrace_fidelity':float(min(abs(overlap)**2)), 'max_transfer':float(max(abs(us[:,1,0])**2)), 'unitarity_error':float(np.max(abs(us.conj().transpose(0,2,1)@us-I))), 'U':U}

def main():
    rows=[]
    for scale,g in [('none',0.),('redshift proxy',gphys),('hypothetical',.25)]:
        for deg in [0,90,180]:
            for prot in ['natural','magnetic inverse','full inverse']:
                kw=(np.deg2rad(deg),g,prot)
                l=evolve(*kw,1e-9); h=evolve(*kw,1e-12)
                diff=float(abs(l.pop('U')-h['U']).max())
                # Bell pair earlier record and later sender selects identity or U;
                # include both later filter outcomes, not postselected.
                U=h.pop('U'); r=1.839286755214161**(-7.5)
                ps=[]
                for bit,W in [(0,I),(1,U)]:
                    K=np.diag([1.,r] if bit==0 else [r,1.]); F=np.diag(np.sqrt(1-np.diag(K)**2))
                    ps.append(np.array([.5*sum(np.linalg.norm((L@W)[:,y])**2 for L in (K,F)) for y in (0,1)]))
                rows.append(dict(gravity=scale,phase_deg=deg,protocol=prot,**h,convergence=diff,earlier_delta=float(ps[1][1]-ps[0][1])))
    extra=[]
    for deg in [0,180]:
        for prot in ['natural','magnetic inverse','full inverse']:
            h=evolve(np.deg2rad(deg),gphys,prot,1e-12,connection=fr); h.pop('U'); extra.append(dict(phase_deg=deg,protocol=prot,**h))
    controls=[]
    for deg in [0,90,180]:
        h=evolve(np.deg2rad(deg),gphys,'natural',1e-12,mag=False);h.pop('U');controls.append(dict(phase_deg=deg,**h))
    # Peak perturbation bound from Duhamel, q term included conservatively.
    dqmax=abs(grav(0)[0])/c**2
    bound=2*np.pi*T*(gphys+dqmax*(A+abs(J0)+abs(JB)+gphys))
    out=dict(Qmax=Qmax,peak_differential_redshift=2*gphys/f0,tidal_half_split_Hz=gphys,central_clock_fraction=dqmax,unitary_difference_bound=bound,rows=rows,rotating_basis_sensitivity=extra,no_magnet_controls=controls)
    Path(__file__).with_name('quadrupole_crossed_modes_results.json').write_text(json.dumps(out,indent=2)+'\n')
    print('Qmax, gphys, dqmax, bound',Qmax,gphys,dqmax,bound)
    for r in rows:
        if r['gravity']!='none': print(r['gravity'],r['phase_deg'],r['protocol'],*[round(r[k],8) for k in ('end_fidelity','min_retrace_fidelity','max_transfer','mid_fidelity')])
    print('max errors',max(r['convergence'] for r in rows),max(r['unitarity_error'] for r in rows),max(abs(r['earlier_delta']) for r in rows))
    print('extra',extra);print('controls',controls)
if __name__=='__main__':main()

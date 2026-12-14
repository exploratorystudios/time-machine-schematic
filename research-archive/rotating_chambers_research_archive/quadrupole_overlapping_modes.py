"""Collinear overlapping modes vs crossed modes in prescribed weak-field gravity.
Two distinct polarizations with same spatial profile in overlap model; ideal
single-excitation subspace, common carrier removed. Magnetic couplings assumed.
Not an Einstein-Maxwell solver. Run: python quadrupole_overlapping_modes.py
"""
import numpy as np
from scipy.integrate import solve_ivp
from pathlib import Path
import json
G=6.67430e-11; c=299792458.; M=10.; R=.2; a=.05; ell=.05
f0=1000.; A=np.pi/4; fg=1.; fr=10.; fb=19.; J0=.25; JB=.4; T=1.
I=np.eye(2,dtype=complex); X=np.array([[0,1],[1,0]],complex); Y=np.array([[0,-1j],[1j,0]],complex); Z=np.diag([1.,-1.]).astype(complex)
plus=np.array([1.,1.])/np.sqrt(2)
def gravity(t):
    rx=R+a*np.cos(2*np.pi*fg*t); ry=R-a*np.cos(2*np.pi*fg*t)
    phi=-2*G*M*(1/rx+1/ry)
    tx=2*G*M*(2/rx**3-1/ry**3); ty=2*G*M*(2/ry**3-1/rx**3)
    alpha=2*np.pi*fr*t
    return phi,tx,ty,tx*np.cos(alpha)**2+ty*np.sin(alpha)**2
Qmax=abs(gravity(0)[1]-gravity(0)[2]); gphys=f0*ell**2*Qmax/(4*c*c)
def terms(t,geometry,g,connection,magnetic):
    phi,tx,ty,tn=gravity(t); alpha=4*np.pi*fr*t
    # Same-profile leading scalar gravity is common. Crossed comparison uses
    # prior phenomenological tensor projection with assumed mode-mixing term.
    dq=(2*phi/c**2)/(1+np.sqrt(1+2*phi/c**2))
    d=A*np.sin(2*np.pi*fg*t)
    B=J0+JB*np.cos(2*np.pi*fb*t) if magnetic else 0.
    tide=-g*(tx-ty)/Qmax if geometry=='crossed' else 0.
    H=(1+dq)*((d+tide*np.cos(alpha))*Z+(B-tide*np.sin(alpha))*X-connection*Y)
    return H,B

def run(geometry,g,protocol,rtol,connection=0.,magnetic=True):
    def rhs(t,y,second):
        H,B=terms(t,geometry,g,connection,magnetic)
        if second and protocol=='full inverse': H=-terms(T-t,geometry,g,connection,magnetic)[0]
        elif second and protocol=='magnetic inverse': H=H-2*B*X
        return (-2j*np.pi*H@y.reshape(2,2)).ravel()
    p=solve_ivp(lambda t,y:rhs(t,y,False),(0,.5),I.ravel(),rtol=rtol,atol=rtol/100,method='DOP853',dense_output=True)
    q=solve_ivp(lambda t,y:rhs(t,y,True),(.5,1),p.y[:,-1],rtol=rtol,atol=rtol/100,method='DOP853',dense_output=True)
    assert p.success and q.success
    ts=np.linspace(0,1,2001); us=np.concatenate([p.sol(ts[:1001]).T,q.sol(ts[1001:]).T]).reshape(-1,2,2)
    U=us[-1]; overlap=np.einsum('tij,tij->t',us[:1001][::-1].conj(),us[1000:])/2
    # Bright port: prepare + and measure + (45-degree polarizer in overlap case).
    bright=abs(np.einsum('i,tij,j->t',plus,us,plus))**2
    r=1.839286755214161**(-7.5); ps=[]
    for bit,W in [(0,I),(1,U)]:
        k=np.diag([1.,r] if bit==0 else [r,1.]); fail=np.diag(np.sqrt(1-np.diag(k)**2))
        ps.append(.5*sum(np.linalg.norm((L@W)[:,1])**2 for L in (k,fail)))
    return dict(end_fidelity=float(abs(np.trace(U)/2)**2),min_retrace_fidelity=float(min(abs(overlap)**2)),max_transfer=float(max(abs(us[:,1,0])**2)),min_bright=float(min(bright)),mid_bright=float(bright[1000]),end_bright=float(bright[-1]),unitarity_error=float(np.max(abs(us.conj().transpose(0,2,1)@us-I))),earlier_delta=float(ps[1]-ps[0]), U=U, trajectory=us)

def main():
    rows=[]
    for geom in ['overlap','crossed']:
        for protocol in ['natural','magnetic inverse','full inverse']:
            for connection in [0.,fr]:
                l=run(geom,gphys,protocol,1e-9,connection); h=run(geom,gphys,protocol,1e-12,connection)
                diff=float(np.max(abs(l['trajectory']-h.pop('trajectory'))));h.pop('U')
                rows.append(dict(geometry=geom,protocol=protocol,connection_Hz=connection,convergence=diff,**h))
    control=run('overlap',gphys,'natural',1e-12,magnetic=False); control.pop('U'); control.pop('trajectory')
    # Analytic uncoupled readout and exact quadrupole samples; keep redshift separately.
    ts=np.linspace(0,1,20001); phi,tx,ty,tn=gravity(ts)
    phase=2*A/fg*(1-np.cos(2*np.pi*fg*ts)); bright=np.cos(phase/2)**2
    analytic_error=abs(control['mid_bright']-bright[len(ts)//2])
    common_tidal_shift=-f0*ell**2*tn/(2*c*c)
    result=dict(parameters=dict(M=M,R=R,a=a,ell=ell,f0=f0,A=A,fg=fg,fr=fr,fb=fb,J0=J0,JB=JB),Qmax=Qmax,gphys=gphys,common_tidal_proxy_Hz_range=[float(min(common_tidal_shift)),float(max(common_tidal_shift))],central_redshift_range=[float(min(phi/c**2)),float(max(phi/c**2))],analytic_phase_max_rad=float(max(phase)),analytic_bright_min=float(min(bright)),analytic_mid_bright_error=float(analytic_error),no_magnetic_control=control,rows=rows)
    Path(__file__).with_name('quadrupole_overlapping_modes_results.json').write_text(json.dumps(result,indent=2)+'\n')
    print('Qmax,gphys',Qmax,gphys,'common tidal shift',result['common_tidal_proxy_Hz_range'],'central redshift',result['central_redshift_range'])
    for r in rows: print(r['geometry'],r['protocol'],r['connection_Hz'],*[f'{r[k]:.9g}' for k in ('end_fidelity','min_retrace_fidelity','max_transfer','min_bright','mid_bright','end_bright','convergence','unitarity_error','earlier_delta')])
    print('control',control,'analytic max phase',max(phase)); print('max errors',max(r['convergence'] for r in rows),max(r['unitarity_error'] for r in rows),max(abs(r['earlier_delta']) for r in rows))
if __name__=='__main__':main()

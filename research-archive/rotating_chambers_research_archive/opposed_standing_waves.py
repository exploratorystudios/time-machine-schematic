import numpy as np
from scipy.integrate import solve_ivp
import json
from pathlib import Path

# Two lossless modes, single-excitation sector, in a common rotating frame.
# Frequencies f0 +/- d sin(2*pi*t/T), and coherent coupling J, in Hz.
f0=1000.; T=1.; d=np.pi/4
sx=np.array([[0,1],[1,0]],complex); sz=np.diag([1.,-1.]); I=np.eye(2,dtype=complex)

def evolve(J, reverse_coupling=False, tol=1e-10):
    def run(a,b,U,sign):
        def rhs(t,y):
            H=2*np.pi*(d*np.sin(2*np.pi*t/T)*sz+sign*J*sx)
            return (-1j*H@y.reshape(2,2)).ravel()
        return solve_ivp(rhs,(a,b),U.ravel(),method='DOP853',rtol=tol,atol=tol/100,dense_output=True)
    p=run(0,T/2,I,1); q=run(T/2,T,p.y[:,-1].reshape(2,2),-1 if reverse_coupling else 1)
    ts=np.linspace(0,T,1001)
    us=np.array([(p if t<=T/2 else q).sol(t).reshape(2,2) for t in ts]); U=us[-1]
    # Entanglement/process fidelity to identity, not merely a single initial state.
    return {'J_Hz':J,'reverse_coupling':reverse_coupling,'process_fidelity':float(abs(np.trace(U)/2)**2), 'max_transfer':float(np.max(abs(us[:,1,0])**2)), 'final_transfer':float(abs(U[1,0])**2), 'max_unitarity_error':float(np.max(abs(us.conj().transpose(0,2,1)@us-I))), 'midpoint_plus_state_fidelity':float(abs(np.array([1,1])@us[500]@np.array([1,1])/2)**2), 'U':U}

if __name__=='__main__':
    rows=[]
    for J in [0,.1,.25,.5,1.]:
        for rev in [False,True] if J else [False]:
            a=evolve(J,rev,1e-10); b=evolve(J,rev,1e-12)
            b['convergence_max_matrix_difference']=float(np.max(abs(a.pop('U')-b.pop('U')))); rows.append(b)
    print(json.dumps(rows,indent=2))
    Path(__file__).with_name('opposed_standing_waves_results.json').write_text(json.dumps(rows,indent=2))

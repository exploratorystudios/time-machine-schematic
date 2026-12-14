"""Three-mode dispersive relative-clock model. Run with Python, NumPy, SciPy.
All frequencies are in Hz relative to a common positive carrier. No GR or
Confluence modifications; g(t) is an assumed first-order drive buildup.
"""
import numpy as np
from scipy.integrate import solve_ivp
import json
from pathlib import Path

G=np.sqrt(44.0); TAU=4.; T=16.

def run(rtol, enabled=True, samples=32001):
    def rhs(t,y):
        a,b,c,g=y
        return [-2j*np.pi*(a+g*c),0j,-2j*np.pi*(g*a+21*c), (G*enabled-g)/TAU]
    t=np.linspace(0,T,samples)
    s=solve_ivp(rhs,(0,T),[1/np.sqrt(2)+0j,1/np.sqrt(2)+0j,0j,0j],t_eval=t,method='DOP853',rtol=rtol,atol=rtol*.01)
    assert s.success
    a,b,c,g=s.y; g=g.real
    z=np.conj(a)*b
    # Use only detector signs for quadrature count, with fixed phase offset
    z=z*np.exp(1j*.1)
    state=(z.real>=0).astype(int)*2+(z.imag>=0).astype(int)
    order=np.array([2,3,1,0]) # increasing angle cycles through 3,1,0,2
    idx=np.argsort(order)[state]
    step=(np.diff(idx)+2)%4-2
    assert np.all(np.abs(step)<=1)
    count=np.r_[0,np.cumsum(step)]
    phase=np.unwrap(np.angle(z))-.1
    rate=np.gradient(phase,t)/(2*np.pi)
    dressed=11-np.sqrt(100+g*g)
    rows=[]
    for time in range(0,17,2):
        j=np.argmin(abs(t-time)); rows.append(dict(time=time,count=int(count[j]),phase_cycles=float(phase[j]/(2*np.pi)),instantaneous_beat_hz=float(rate[j]),dressed_beat_hz=float(dressed[j]),coupling_hz=float(g[j])))
    return dict(rows=rows,max_count=int(count.max()),max_count_time=float(t[np.argmax(count)]),final_count=int(count[-1]),min_detector_amplitude=float(abs(z).min()),max_aux_population=float(abs(c).max()**2),max_norm_error=float(np.max(abs(abs(a)**2+abs(b)**2+abs(c)**2-1))),final_beat=float(rate[-1]),final_dressed=float(dressed[-1]),final_phase=float(phase[-1]),final_state=s.y[:3,-1]), t, count

r,t,c=run(1e-10); fine,tf,cf=run(1e-12); control,_,_=run(1e-12,False)
err=float(np.max(abs(r.pop('final_state')-fine.pop('final_state')))); control.pop('final_state')
result=dict(model='Hermitian three-mode rotating-frame model with first-order coupling buildup',threshold_hz=float(np.sqrt(21)),predicted_crossing_s=float(-TAU*np.log(1-np.sqrt(21)/G)),convergence_final_state_max_error=err,counts_equal=bool(np.array_equal(c,cf)),driven=fine,control=control)
Path(__file__).with_name('dispersive_clock_results.json').write_text(json.dumps(result,indent=2))
print(json.dumps(result,indent=2))

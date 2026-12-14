"""Ideal coherent-mode numerical experiment, NOT a physical chamber test.
Requires NumPy and SciPy. Run: python two_receiver_test.py
Receiver A captures five BPSK coherent pulses by passive swaps into a memory.
Reverse the actual unitary gates, in reverse order. Receiver B starts in vacuum,
shielded during loading. A beam splitter with power transmission eta models
leakage during retrieval. Homodyne readout X=(a+a^dagger)/2 has vacuum sd=1/2.
"""
import json
from pathlib import Path
import numpy as np
from scipy.linalg import expm
from scipy.special import ndtr
from scipy.stats import binomtest

rng=np.random.default_rng(20261208)
n=2000; m=5; alpha=2.0
bits=rng.integers(0,2,(n,m)); pulses=alpha*(2*bits-1)
# columns = independent trials, first m modes are pulse ports, last m memory
initial=np.vstack([pulses.T,np.zeros((m,n))]).astype(complex)
state=initial.copy(); gates=[]; history=[state.copy()]
# Mix stored excitations in a progressively larger memory subspace. Hermitian
# generator, independently chosen of message. Swap physically loads pulse.
for j in range(m):
    S=np.eye(2*m,dtype=complex)
    S[j,j]=S[m+j,m+j]=0; S[j,m+j]=-1; S[m+j,j]=1
    h=rng.normal(size=(j+1,j+1))+1j*rng.normal(size=(j+1,j+1))
    h=(h+h.conj().T)/2
    V=np.eye(2*m,dtype=complex)
    V[m:m+j+1,m:m+j+1]=expm(-.23j*h)
    G=V@S; gates.append(G); state=G@state; history.append(state.copy())
stored=state.copy()

def reverse(state):
    state=state.copy(); out=[]; errs=[]
    for j in reversed(range(m)):
        state=gates[j].conj().T@state
        out.append(state[j].copy())
        errs.append(float(np.max(np.abs(state-history[j]))))
    return np.array(out).T,state,max(errs)

emission,final,retrace=reverse(stored)
erased_emission,_,_=reverse(np.zeros_like(stored))
target=bits[:,::-1]
# B is vacuum during loading, and receives only a specified fraction of the
# emitted coherent field on retrieval. No transmitted bits enter the decoder.
noise=rng.normal(0,.5,(n,m))

def measure(name, emitted, eta):
    b=np.sqrt(eta)*emitted
    x=b.real+noise
    guesses=(x>=0).astype(int)
    k=int(np.count_nonzero(guesses==target)); total=target.size
    ci=binomtest(k,total).proportion_ci(method='wilson')
    return dict(name=name,leakage_power_fraction=eta,correct=k,total=total,
                accuracy=k/total,ci95=[ci.low,ci.high],
                theoretical_accuracy=float(ndtr(2*alpha*np.sqrt(eta))) if np.any(emitted) else .5,
                max_B_coherent_amplitude=float(np.max(np.abs(b))),
                B_trace_distance_ideal_BPSK=float(np.sqrt(-np.expm1(-4*eta*alpha**2))) if np.any(emitted) else 0.)
rows=[measure('No reversal; B shielded',np.zeros_like(emission),0),
      measure('Exact reversal; B shielded',emission,0),
      measure('Exact reversal; B shielded during loading only, open during retrieval',emission,1),
      measure('Exact reversal; 1% power leakage to B',emission,.01),
      measure('Exact reversal; 10% power leakage to B',emission,.1),
      measure('Erase A memory; reverse; B open',erased_emission,1)]
result=dict(seed=20261208,trials=n,bits_per_trial=m,total_bits=n*m,
    coherent_amplitude=alpha,receiver_A_noiseless_correct=int(np.count_nonzero((emission.real>=0)==target)),
    receiver_A_max_amplitude_error=float(np.max(np.abs(emission-pulses[:,::-1]))),
    joint_retracing_max_error=retrace,
    final_state_max_error=float(np.max(np.abs(final-initial))),
    max_gate_unitarity_error=max(float(np.linalg.norm(g.conj().T@g-np.eye(2*m))) for g in gates),
    erased_max_emission=float(np.max(np.abs(erased_emission))),
    A_emission_energy_ratio=float(np.sum(np.abs(emission)**2)/np.sum(np.abs(pulses)**2)),
    first_example=dict(sent=bits[0].tolist(),retrieved=(emission[0].real>=0).astype(int).tolist()),
    results=rows,
    limitations='Ideal passive linear coherent modes; perfect control is imposed. Shielding is a modeled zero coupling, not measured. No full electromagnetic/gravitational geometry or new time law.')
path=Path(__file__).with_name('two_receiver_results.json'); path.write_text(json.dumps(result,indent=2)); print(json.dumps(result,indent=2))

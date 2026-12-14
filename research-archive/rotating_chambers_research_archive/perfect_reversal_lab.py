import numpy as np
from scipy.linalg import expm
import json
from pathlib import Path

# Four qubits: clock C and three environmental degrees of freedom.
I=np.eye(2,dtype=complex); X=np.array([[0,1],[1,0]],complex); Y=np.array([[0,-1j],[1j,0]],complex); Z=np.diag([1.,-1.])
def op(i,a):
    out=np.array([[1.]],complex)
    for j in range(4): out=np.kron(out,a if j==i else I)
    return out
xs=[op(i,X) for i in range(4)]; ys=[op(i,Y) for i in range(4)]; zs=[op(i,Z) for i in range(4)]
D=16; eye=np.eye(D); dt=0.01; N=300
# H/h in Hz. Three successive contacts with the environment, plus local fields.
HC=.21*zs[0]+.13*xs[0]
HB=sum((.07+.04*j)*zs[j] for j in range(1,4))
H=[]
for k in range(N):
    t=(k+.5)*dt; j=1+k//100
    J=.19*(1+.25*np.sin(2*np.pi*t))
    HI=J*(xs[0]@xs[j]+ys[0]@ys[j])/2
    H.append((HC,HB,HI))
forward=[expm(-2j*np.pi*dt*sum(h)) for h in H]
U=[eye]
for a in forward: U.append(a@U[-1])
psi0=eye[:,8].astype(complex) # |1000>, clock initially excited

def pop(v): return float(np.sum(abs(v[8:])**2))
def fidelity(a,b): return float(abs(np.trace(a.conj().T@b)/D)**2)
def statefid(a,b): return float(abs(np.vdot(a,b))**2)
def metrics(rev):
    W=U[-1]; tr=[1.]; pops=[pop(W@psi0)]
    for k,a in enumerate(rev):
        W=a@W; tr.append(fidelity(U[N-k-1],W)); pops.append(pop(W@psi0))
    return dict(final_process_fidelity=fidelity(eye,W),min_path_process_fidelity=min(tr),initial_state_fidelity=statefid(psi0,W@psi0),final_clock_excitation=pops[-1]),pops
protocols={}; paths={}
for name,signs in [('clock_only',(-1,1,1)),('clock_and_bath',(-1,-1,1)),('all_terms',(-1,-1,-1))]:
    rev=[expm(-2j*np.pi*dt*sum(s*a for s,a in zip(signs,h))) for h in H[::-1]]
    protocols[name],paths[name]=metrics(rev)
# Loss of bath access: reset environment (trace it out and replace with vacuum), then apply ideal global inverse.
psiT=U[-1]@psi0; m=psiT.reshape(2,8); rhoC=m@m.conj().T
vac=np.zeros(8);vac[0]=1;rhoReset=np.kron(rhoC,np.outer(vac,vac));rhoFinal=U[-1].conj().T@rhoReset@U[-1]
reset_fid=float(np.real(np.vdot(psi0,rhoFinal@psi0)))
# Later input: identity or clock X pulse inserted at turnaround. Undo original evolution.
msgs=[]; final_states=[]
for b in [0,1]:
    v=U[-1].conj().T@(xs[0] if b else eye)@psiT
    final_states.append(v);msgs.append(dict(bit=b,restoration_fidelity=statefid(psi0,v),clock_excitation=pop(v)))
# Earlier measurement at t=1s, actually project onto each outcome and retain all branches.
# Follow each branch forward, then make later choice and run inverse. Sum all final probabilities.
early=[]
P=[(eye+zs[0])/2,(eye-zs[0])/2]; A=U[-1]@U[100].conj().T
for b in [0,1]:
    W=U[-1].conj().T@(xs[0] if b else eye)@A
    probs=[float(np.linalg.norm(W@p@U[100]@psi0)**2) for p in P]
    early.append(dict(bit=b,earlier_record_probs=probs))
# Reversal error: fractional error in inverted interaction term only.
errors=[]
for eps in [0,.001,.01,.05,.1,.2]:
    rev=[expm(-2j*np.pi*dt*(-a-b-(1+eps)*c)) for a,b,c in H[::-1]]
    r,_=metrics(rev);errors.append(dict(error=eps,**r))
trace=[]
for k in range(0,N+1,50): trace.append(dict(t=k*dt,clock_excitation=pop(U[k]@psi0)))
for k in range(50,N+1,50): trace.append(dict(t=(N+k)*dt,**{n:p[k] for n,p in paths.items()}))
result=dict(model='four-qubit driven finite closed system; prescribed piecewise constant Hamiltonians; all couplings illustrative',dt=dt,steps_each_way=N,forward_clock_excitation=pop(psiT),bath_reset_restoration_fidelity=reset_fid,protocols=protocols,trace=trace,messages=msgs,message_final_trace_distance=float(np.sqrt(max(0,1-statefid(*final_states)))),earlier_records=early,inversion_errors=errors,unitarity_error=float(np.linalg.norm(U[-1].conj().T@U[-1]-eye,ord=2)))
Path(__file__).with_name('perfect_reversal_results.json').write_text(json.dumps(result,indent=2));print(json.dumps(result,indent=2))

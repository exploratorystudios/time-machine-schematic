import numpy as np
from scipy.linalg import expm
import json
X=np.array([[0,1],[1,0]],complex); Y=np.array([[0,-1j],[1j,0]],complex); Z=np.diag([1.,-1.]); I=np.eye(2)
# Clock and independent witness, plus residual coupling. Units rad/s.
C=np.kron(.8*X+.45*Z,I); W=np.kron(I,.63*X+.31*Y); K=.17*np.kron(Z,Z)
H=C+W+K; T=1.7; n=201
F=lambda A,B: float(abs(np.trace(A.conj().T@B)/4)**2)
U=lambda h,t: expm(-1j*h*t)
rows=[]
for name,H2 in [('phase-only inversion',H-2*.45*np.kron(Z,I)),('clock Hamiltonian inversion',-C+W+K),('both local Hamiltonians inverted',-C-W+K),('full Hamiltonian inversion',-H)]:
    fs=[F(U(H,T-s),U(H2,s)@U(H,T)) for s in np.linspace(0,T,n)]
    rows.append(dict(protocol=name,final_process_fidelity=fs[-1],minimum_retrace_fidelity=min(fs)))
print(json.dumps(rows,indent=2))
# Separate open-system test: amplitude damping cannot be inverted by a unitary.
gamma=.2
print('excited-state survival over both legs',np.exp(-gamma*2*T))
with open('/mnt/data/clock_state_reversal_results.json','w') as f: json.dump(dict(T=T,rows=rows,amplitude_damping_survival=float(np.exp(-gamma*2*T))),f,indent=2)

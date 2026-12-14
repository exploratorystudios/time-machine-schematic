import numpy as np
from scipy.linalg import expm
import json
from pathlib import Path

# Five temporal input modes and five coherent receiver memory modes.
# Complex amplitudes are classical linear-wave amplitudes (or coherent-state means).
bits=np.array([1,0,1,1,0]); amplitudes=2*bits-1
N=len(bits); dim=2*N
initial=np.r_[amplitudes,np.zeros(N)].astype(complex)
def run(steps):
    gates=[]
    for j in range(N):
        H=np.zeros((dim,dim),complex); H[j,N+j]=H[N+j,j]=np.pi/2
        gates.append(expm(-1j*H/steps))
    s=initial.copy(); history=[s.copy()]
    for gate in gates:
        for _ in range(steps):
            s=gate@s; history.append(s.copy())
    turn=s.copy()
    emitted=[]; errors=[]; trace=[s.copy()]
    for j in reversed(range(N)):
        for _ in range(steps):
            s=gates[j].conj().T@s; trace.append(s.copy())
            errors.append(np.linalg.norm(s-history[len(history)-1-(len(trace)-1)]))
        emitted.append(s[j])
    # Erasing all stored amplitudes and leaving the field ports empty removes the source of the echo.
    erased=np.zeros(dim,complex)
    for gate in reversed(gates):
        for _ in range(steps): erased=gate.conj().T@erased
    return dict(steps_per_pulse=steps,input_bits=bits.tolist(),input_port_energy_at_turn=float(np.sum(abs(turn[:N])**2)),memory_energy_at_turn=float(np.sum(abs(turn[N:])**2)),recovered_amplitudes=[float(a.real) for a in emitted],recovered_bits=[int(a.real>0) for a in emitted],maximum_retracing_error=float(max(errors)),final_memory_energy=float(np.sum(abs(s[N:])**2)),final_field_energy=float(np.sum(abs(s[:N])**2)),memory_erased_output_energy=float(np.sum(abs(erased[:N])**2)),passive_output_energy=float(np.sum(abs(turn[:N])**2)))
if __name__=='__main__':
    result={'model':'Ideal lossless linear receiver with coherent memory and sequential inverse coupling; no new incident pulses after turnaround. Energies in normalized units. No propagation outside the controlled ports is modeled.','coarse':run(40),'fine':run(80)}
    path=Path(__file__).with_name('receiver_reversal_results.json');path.write_text(json.dumps(result,indent=2)); print(json.dumps(result,indent=2))

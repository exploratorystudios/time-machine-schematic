import numpy as np
from scipy.integrate import cumulative_trapezoid
from pathlib import Path
import json
from itertools import product
# New gradient echo receiver model. No input replay or inversion of integrator.
OFF=3.5; START=.5; SLOT=.6; BITS=np.array([1,0,1,1,0]); G=np.sqrt(44)
def inputs(t):
    x=(t-START)/SLOT-np.arange(5)
    return np.where((x>0)&(x<1),np.sin(np.pi*x)**2*(.65+.7*x),0.)
def run(target=G,tau=.12,dt=.001,N=321,B=8.,gamma=0.,erase=False,end=18.):
    freq=np.linspace(-B,B,N); kappa=8*B; v=np.sqrt(kappa/N)
    t=np.arange(round(end/dt)+1)*dt
    g=target*(-np.expm1(-np.maximum(t-OFF,0)/tau))
    q=11-np.sqrt(100+g*g); S=cumulative_trapezoid(q,t,initial=0)
    # Each column responds to one basis pulse. Superposition tests all 32 messages.
    a=np.zeros((N,5),complex); out=np.empty((len(t),5),complex)
    def rhs(a,qq,u): return (-2j*np.pi*freq[:,None]*qq-gamma/2)*a+v*(u-v*a.sum(axis=0)/2)
    U=np.array([inputs(tt) for tt in t]); Um=np.array([inputs(tt+dt/2) for tt in t[:-1]])
    qm=11-np.sqrt(100+(target*(-np.expm1(-np.maximum(t[:-1]+dt/2-OFF,0)/tau)))**2)
    for i,tt in enumerate(t):
        if erase and i==round(OFF/dt): a[:]=0
        u=U[i]; out[i]=u-v*a.sum(axis=0)
        if i==round(OFF/dt): aoff=a.copy()
        if i==len(t)-1: break
        k1=rhs(a,q[i],u); k2=rhs(a+dt*k1/2,qm[i],Um[i]); k3=rhs(a+dt*k2/2,qm[i],Um[i]); k4=rhs(a+dt*k3,q[i+1],U[i+1]); a+=dt/6*(k1+2*k2+2*k3+k4)
    ix=round(OFF/dt); msg=2*BITS-1; incident=U@msg; emitted=out@msg
    mask=(t>=OFF)&(q<0)&(S>=START)&(S<=OFF)
    template=np.array([inputs(s) for s in S[mask]]).reshape(-1,5)*np.sqrt(-q[mask,None]); Y=out[mask]
    scores=-(template.T@Y).real*dt if mask.any() else np.zeros((5,5)); decoded=(scores@msg>0).astype(int)
    messages=2*np.array(list(product([0,1],repeat=5)))-1
    valid=mask.any() and np.max(abs(scores))>1e-9
    accuracy=float(np.mean(np.sign(messages@scores.T)==messages)) if valid else None
    def energy(x): return float(np.sum(abs(x)**2)*dt)
    E=energy(incident); ref=template@msg
    fidelity=float(abs(np.vdot(ref,emitted[mask]))**2/(np.vdot(ref,ref).real*np.vdot(emitted[mask],emitted[mask]).real)) if energy(emitted[mask])>1e-16 else None
    stored=float(np.sum(abs(aoff@msg)**2)); remaining=float(np.sum(abs(a@msg)**2)); outE=energy(emitted)
    peaks=[]
    for j in range(5):
        sel=mask&(S>=START+j*SLOT)&(S<=START+(j+1)*SLOT)
        if sel.any():
            inds=np.where(sel)[0]; k=inds[np.argmax(abs(emitted[inds]))]; peaks.append({'bit':int(BITS[j]),'t':float(t[k]),'out_real':float(emitted[k].real)})
    summary=dict(target=float(target),tau=tau,dt=dt,N=N,gamma=gamma,erase=erase,threshold=float(np.sqrt(21)),phase_end=float(S[-1]),turnaround=float(t[np.argmax(S)]),input_energy=E,stored_fraction=stored/E,post_off_energy_fraction=energy(emitted[ix:])/E,echo_energy_fraction=energy(emitted[mask])/E,overlap=fidelity,decoded_reverse=decoded[::-1].tolist() if valid else None,all_32_message_accuracy=accuracy,energy_balance_error=(E-outE-remaining)/E if not erase and gamma==0 else None,peaks=peaks[::-1],score_matrix=scores.tolist())
    trace=[dict(t=float(t[i]),phase=float(S[i]),q=float(q[i]),input=float(incident[i]),output=float(emitted[i].real)) for i in range(0,len(t),round(.02/dt))]
    return summary,trace
if __name__=='__main__':
    runs={}; traces={}
    for name,kwargs in [('echo',{}),('fine',{'dt':.0005}),('no_reversal',{'target':0}),('erased',{'erase':True}),('slow',{'tau':3}),('loss',{'gamma':.1}),('more_modes',{'N':481})]:
        runs[name],traces[name]=run(**kwargs)
        print(name,{k:v for k,v in runs[name].items() if k not in ('score_matrix','peaks')},flush=True)
    Path(__file__).with_name('coupling_echo_results.json').write_text(json.dumps({'bits':BITS.tolist(),'runs':runs,'traces':traces},indent=2))

"""48 detailed chambers, 55 probes, four symmetry classes. Weak-field prescribed sources.
Optional spherical shells are ideal thin uniform stationary-in-local-frame shells.
All masses scale from prior model; no support stresses, EM or nonlinear GR.
"""
import numpy as np, json, csv
from pathlib import Path
from itertools import product
from scipy.optimize import lsq_linear
from all_axis_chamber import chamber,G,c,w,rot,x,z
M=5050000.; F=G/c**2
signs=np.array(list(product([-1.,1.],repeat=3)))
# 24 orthogonal signed cyclic permutations, acting on row vectors via matrix multiplication.
ops=np.array([np.diag(s)@np.roll(np.eye(3),j,axis=0) for j in range(3) for s in signs]); identity=np.where(np.all(ops==np.eye(3),axis=(1,2)))[0][0]
names=['inner chamber (24)','outer chamber (24)','cluster center (6)','global center (1)']
# canonical +x cluster, +y,+z chamber; cyclic permutations and independent signs.
def build(t,dynamic=True):
 ph=w*.2*t; A=3.5+.7*np.cos(ph)*dynamic; B=3.5+.7*np.cos(ph+2*np.pi/3)*dynamic; L=16+2*np.cos(ph+4*np.pi/3)*dynamic
 dA=-.7*w*.2*np.sin(ph)*dynamic; dB=-.7*w*.2*np.sin(ph+2*np.pi/3)*dynamic; dL=-2*w*.2*np.sin(ph+4*np.pi/3)*dynamic
 N=len(t); src,_,_=chamber(t,s=5,rate=.2,globalrate=.2,pattern='traveling',extra=True)
 local=np.stack([q[0] for q in src],axis=1); mass=np.array([q[2] for q in src])*1000; rad=np.array([q[4] for q in src]); centers=[]; probes=[]; vel=[]; sources=[]
 for q in [-1,1]:
  p=np.stack([L+q*B,A,A],axis=1); pp=p-np.array([q*.15,0,0]); v=np.stack([dL+q*dB,dA,dA],axis=1)
  centers.append(np.einsum('ti,gij->tgj',p,ops)); probes.append(np.einsum('ti,gij->tgj',pp,ops)); vel.append(np.einsum('ti,gij->tgj',v,ops)); sources.append(np.einsum('tsi,gij->tgsj',p[:,None,:]+local*np.array([q,1,1]),ops))
 dirs=np.concatenate([np.eye(3),-np.eye(3)]); cluster=L[:,None,None]*dirs; cv=dL[:,None,None]*dirs; P=np.concatenate([*probes,cluster,np.zeros((N,1,3))],axis=1); V=np.concatenate([*vel,cv,np.zeros((N,1,3))],axis=1); C=np.concatenate(centers,axis=1); S=np.concatenate(sources,axis=1)
 return P,V,C,S,mass,rad,cluster,A,B,L

def coeff(P,S,mass,rad,cluster,indices):
 N=len(P); U=np.zeros((N,len(indices),4)); clearance=np.inf
 for k,i in enumerate(indices):
  d=np.linalg.norm(S-P[:,i,None,None,:],axis=-1); clearance=min(clearance,float(np.min(d-rad)))
  for g in range(2): U[:,k,g]=F*np.sum(mass/d[:,g*24:(g+1)*24,:],axis=(1,2)) # baseline M per chamber
  # Optional shell unit M per shell. Inside thin shell potential constant, outside monopole.
  ds=np.linalg.norm(cluster-P[:,i,None,:],axis=-1); U[:,k,2]=F*M*np.sum(1/np.maximum(ds,1.),axis=1)
  U[:,k,3]=F*M/np.maximum(np.linalg.norm(P[:,i],axis=-1),1.)
 return U,clearance

def summary(u,t):
 avg=np.trapz(u,t,axis=0)/(t[-1]-t[0]); return {'mean':avg.tolist(),'min':u.min(axis=0).tolist(),'max':u.max(axis=0).tolist(),'max_instantaneous_spread':float(np.ptp(u,axis=1).max()),'mean_spread':float(np.ptp(avg)),'mean_all':float(avg@np.array([24,24,6,1])/55)}

def run(N):
 t=np.linspace(0,20,N); ids=[identity,24+identity,48,54]; out={}; saved={}
 for dynamic in [False,True]:
  P,V,C,S,mass,rad,cluster,A,B,L=build(t,dynamic); U,cl=coeff(P,S,mass,rad,cluster,ids); mid=np.arange(0,N,max(1,(N-1)//40)); allU,_=coeff(P[mid],S[mid],mass,rad,cluster[mid],list(range(55))); check=max(np.max(np.ptp(allU[:,:24,:].sum(axis=-1),axis=1)),np.max(np.ptp(allU[:,24:48,:].sum(axis=-1),axis=1)),np.max(np.ptp(allU[:,48:54,:].sum(axis=-1),axis=1)))
  # Minimum center-center distance, actual source envelope conservative.
  mind=np.inf
  for i in range(48):
   d=np.linalg.norm(C[:,i+1:]-C[:,i,None],axis=-1)
   if d.size: mind=min(mind,float(d.min()))
  envelope=float(np.max(np.linalg.norm(S-C[:,:,None,:],axis=-1)+rad))
  base=U[:,:,:2].sum(axis=2); avg=np.trapz(U,t,axis=0)/20
  # Match time-averaged gravity in all four classes at fixed total mass (48 M),
  # with positive weights: inner, outer, 6 cluster shells, 1 global shell.
  eq=np.vstack([ (avg[1:]-avg[0])/1e-21,[24,24,6,1] ]); b=np.array([0,0,0,48.]); weight=np.linalg.solve(eq,b)
  tuned=U@weight
  # fixed weights matching instantaneous snapshot at t=0, and required variable weights diagnostic.
  eq0=np.vstack([(U[0,1:]-U[0,0])/1e-21,[24,24,6,1]]); weight0=np.linalg.solve(eq0,b)
  # Tune only inner vs outer to match mean, no added shells, total 48 M.
  d=avg[0,:2]-avg[1,:2]; wi= -2*d[1]/(d[0]-d[1]); w2=np.array([wi,2-wi,0,0]); primary=U@w2
  mode={}; v=V.copy()
  for rmode in ['no_rotation','single_axis','dual_axis']:
   vv=V.copy(); pp=P.copy()
   if rmode!='no_rotation':
    for j in range(55):
     pp[:,j]=rot(P[:,j],z,w*.5*t); vv[:,j]=rot(V[:,j],z,w*.5*t)+w*.5*np.cross(z,pp[:,j]);
     if rmode=='dual_axis': vv[:,j]=rot(vv[:,j],x,w*.4*t)+w*.4*np.cross(x,rot(pp[:,j],x,w*.4*t))
   beta=np.sum(vv*vv,axis=-1)/c**2; K=beta/(1+np.sqrt(1-beta)); avgK=np.trapz(K,t,axis=0)/20; grav=np.concatenate([np.repeat(base[:,0:1],24,axis=1),np.repeat(base[:,1:2],24,axis=1),np.repeat(base[:,2:3],6,axis=1),base[:,3:4]],axis=1); slow=K+grav
   mode[rmode]={'mean_kinematic_by_class':[float(avgK[a:b].mean()) for a,b in [(0,24),(24,48),(48,54),(54,55)]],'max_kinematic_spread':float(np.ptp(K,axis=1).max()),'max_total_spread':float(np.ptp(slow,axis=1).max()),'mean_total_spread':float(np.ptp(np.trapz(slow,t,axis=0)/20)),'peak_speed':float(np.sqrt(beta.max())*c),'within_primary_inner_peak_k_spread':float(np.ptp(K[:,:24],axis=1).max()),'within_primary_outer_peak_k_spread':float(np.ptp(K[:,24:48],axis=1).max())}
  key='dynamic' if dynamic else 'fixed'; out[key]={'base':summary(base,t),'primary_mass_tuned':summary(primary,t),'primary_weights':w2.tolist(),'all_levels_mass_tuned':summary(tuned,t),'weights':weight.tolist(),'snapshot_weights':weight0.tolist(),'snapshot_tuned':summary(U@weight0,t),'symmetry_max_error':float(check),'min_probe_clearance':cl,'min_center_sep':mind,'max_source_envelope':envelope,'min_envelope_gap':mind-2*envelope,'min_cluster_shell_clearance':float(np.min(np.linalg.norm(S-cluster[:,np.arange(48)//8 % 6,None,:],axis=-1))) if False else None,'motion':mode,'geometry_ranges':[[float(a.min()),float(a.max())] for a in [A,B,L]]}
  # Optional shells clear all solid sources and each other.
  out[key]['min_shell_to_solid_clearance']=min(float(np.min(np.linalg.norm(S-cluster[:,i,None,None,:],axis=-1)-rad-1)) for i in range(6)); out[key]['global_shell_to_solid_clearance']=float(np.min(np.linalg.norm(S,axis=-1)-rad-1));
  saved[key]=(t,base,primary,tuned)
 return out,saved
if __name__=='__main__':
 coarse,_=run(1001); fine,saved=run(2001); path=Path(__file__).parent
 (path/'hierarchical_clock_network_results.json').write_text(json.dumps({'coarse':coarse,'fine':fine},indent=2));
 with (path/'hierarchical_clock_network_timeseries.csv').open('w') as f:
  wr=csv.writer(f); wr.writerow(['configuration','time_s','level','base_slowdown','primary_mass_tuned_slowdown','all_levels_shell_tuned_slowdown']);
  for mode,(t,b,p,s) in saved.items():
   for i in range(len(t)):
    for j in range(4): wr.writerow([mode,t[i],names[j],b[i,j],p[i,j],s[i,j]])
 print(json.dumps(fine,indent=2))

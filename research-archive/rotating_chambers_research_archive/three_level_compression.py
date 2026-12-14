"""Optimize 3-level radial compression in inherited symmetric 48-chamber network.
Central field resolved from 480 solids + 7 shells, via exact signed cyclic symmetry.
Prescribed Newtonian potential; no supports/EM or nonlinear GR. SI units.
"""
import numpy as np, json, csv
from pathlib import Path
from itertools import product
from scipy.optimize import differential_evolution, minimize
from hierarchical_clock_network import chamber, G,c,w,M,ops,identity,rot
root=Path(__file__).parent
weights=np.array(json.loads((root/'hierarchical_clock_uniformity_results.json').read_text())['equal_mean']['weights'])
F=G/c**2
# parameter vector amplitudes (global, cube tangential, cube radial, internal), then phases of the four
bounds=[(0,4),(0,.7),(0,.7),(0,.25)]+[(0,2*np.pi)]*4
baseline=np.array([4,.7,.7,.25,4*np.pi/3,0,2*np.pi/3,0])
class Model:
 def __init__(self,t):
  self.t=t; src,_,_=chamber(t,s=5,rate=.2,globalrate=.2,pattern='fixed',extra=True)
  self.local=np.stack([q[0] for q in src],axis=1); self.mass=np.array([q[2] for q in src])*1000; self.rad=np.array([q[4] for q in src]); self.dirs=np.concatenate([np.eye(3),-np.eye(3)])
 def geom(self,p,f,pattern):
  t=self.t; a,b,d,h=p[:4]; ph=p[4:]; L=16+a*np.cos(w*f[0]*t+ph[0]); A=3.5+b*np.cos(w*f[1]*t+ph[1]); B=3.5+d*np.cos(w*f[1]*t+ph[2]); local=self.local.copy()
  offsets={'sync':[0,0,0],'traveling':[0,2*np.pi/3,4*np.pi/3],'alternating':[0,np.pi,0]}[pattern]
  rad=1.75+h*np.cos(w*f[2]*t[:,None]+ph[3]+np.array(offsets)); local[:,:6]*=np.repeat(rad/1.75,2,axis=1)[:,:,None]
  return L,A,B,local
 def center(self,p,f,pattern):
  L,A,B,loc=self.geom(p,f,pattern); u=np.full(len(L),M*weights[3])+6*M*weights[2]/L
  for q,wt in zip([-1,1],weights[:2]):
   pos=np.stack([L+q*B,A,A],axis=1)[:,None,:]+loc*np.array([q,1,1]); u+=24*wt*np.sum(self.mass/np.linalg.norm(pos,axis=-1),axis=1)
  return F*u
 def score(self,p,f,pattern,metric):
  u=self.center(p,f,pattern)*1e20
  return -(u.max() if metric=='peak' else np.trapezoid(u,self.t)/(self.t[-1]-self.t[0]))
 def full(self,p,f,pattern):
  L,A,B,loc=self.geom(p,f,pattern); us=[]; acc=[]; tide=[]; gap=np.inf; probe_gap=np.inf; shellgap=np.inf; internalgap=np.inf
  for ids in np.array_split(np.arange(len(L)),max(1,int(np.ceil(len(L)/100)))):
   n=len(ids); C=[]; P=[]; S=[]; l=L[ids]; a=A[ids]; b=B[ids]; local=loc[ids]; cl=l[:,None,None]*self.dirs
   for q in [-1,1]:
    pos=np.stack([l+q*b,a,a],axis=1); C.append(np.einsum('ti,gij->tgj',pos,ops)); P.append(np.einsum('ti,gij->tgj',pos-np.array([q*.15,0,0]),ops)); S.append(np.einsum('tsi,gij->tgsj',pos[:,None,:]+local*np.array([q,1,1]),ops))
   C=np.concatenate(C,axis=1); P=np.concatenate([*P,cl,np.zeros((n,1,3))],axis=1); S=np.concatenate(S,axis=1); flat=S.reshape(n,-1,3); m=(np.repeat(weights[:2],24)[:,None]*self.mass).reshape(-1); rr=np.tile(self.rad,48); U=[]
   for i in range(55):
    d=np.linalg.norm(flat-P[:,i,None,:],axis=-1); ds=np.linalg.norm(cl-P[:,i,None,:],axis=-1); dg=np.linalg.norm(P[:,i],axis=-1); probe_gap=min(probe_gap,float((d-rr).min())); U.append(F*((m/d).sum(axis=1)+M*weights[2]*(1/np.maximum(ds,1)).sum(axis=1)+M*weights[3]/np.maximum(dg,1)))
   us.append(np.stack(U,axis=1)); r=np.concatenate([flat,cl],axis=1); mm=np.r_[m,np.repeat(M*weights[2],6)]; d=np.linalg.norm(r,axis=-1); e=r/d[:,:,None]; a0=G*np.sum(mm[None,:,None]*r/d[:,:,None]**3,axis=1); T=G*(3*np.einsum('ts,tsi,tsj->tij',mm/d**3,e,e)-np.eye(3)*np.sum(mm/d**3,axis=1)[:,None,None]); acc.extend(np.linalg.norm(a0,axis=1)); tide.extend(np.linalg.norm(T,axis=(1,2)))
   env=(np.linalg.norm(local,axis=-1)+self.rad).max(axis=1); dc=np.linalg.norm(C[:,:,None,:]-C[:,None,:,:],axis=-1); dc[:,np.arange(48),np.arange(48)]=np.inf; gap=min(gap,float((dc.min(axis=(1,2))-2*env).min())); shellgap=min(shellgap,float((np.linalg.norm(flat,axis=-1)-rr-1).min()),min(float((np.linalg.norm(flat-cl[:,i,None,:],axis=-1)-rr-1).min()) for i in range(6)))
   dd=np.linalg.norm(local[:,:,None,:]-local[:,None,:,:],axis=-1)-self.rad[None,:,None]-self.rad[None,None,:]; dd[:,np.arange(10),np.arange(10)]=np.inf; internalgap=min(internalgap,float(dd.min()))
  U=np.concatenate(us); mean=np.trapezoid(U,self.t,axis=0)/(self.t[-1]-self.t[0]); central=U[:,-1]; err=np.max(abs(central-self.center(p,f,pattern))); assert err<1e-32
  result=dict(params=p.tolist(),frequencies=list(f),pattern=pattern,center_peak=float(central.max()),peak_time=float(self.t[central.argmax()]),center_min=float(central.min()),center_mean=float(mean[-1]),delay_s=float(mean[-1]*(self.t[-1]-self.t[0])),mean_by_level=[float(mean[a:b].mean()) for a,b in [(0,24),(24,48),(48,54),(54,55)]],max_instantaneous_spread=float(np.ptp(U,axis=1).max()),mean_spread=float(np.ptp(mean)),central_accel_residual=float(max(acc)),central_tide_residual=float(max(tide)),envelope_gap_m=gap,shell_gap_m=shellgap,probe_solid_gap_m=probe_gap,internal_solid_bound_gap_m=internalgap,central_check=float(err))
  return result,np.column_stack([self.t,L,A,B,central,U.min(axis=1),U.max(axis=1)])
if __name__=='__main__':
 model=Model(np.linspace(0,20,401)); rng=np.random.default_rng(47); candidates=[]; basef=(.2,.2,.2)
 # Screen 27 frequency tuples and 3 patterns, 32 random phases plus inherited phases; max amplitudes during screening.
 for f in product([.1,.2,.4],repeat=3):
  for pattern in ['traveling','sync','alternating']:
   for pp in [baseline]+[np.r_[baseline[:4],rng.uniform(0,w,4)] for _ in range(32)]:
    u=model.center(pp,f,pattern); candidates.append((float(np.trapezoid(u,model.t)/20),float(u.max()),f,pattern,pp))
 print('screened',len(candidates),flush=True)
 best={}
 for metric,k in [('mean',0),('peak',1)]:
  # best candidate from each discrete frequency/pattern combination; refine top 5 combinations
  unique={}
  for row in sorted(candidates,key=lambda r:r[k],reverse=True): unique.setdefault((row[2],row[3]),row)
  refined=[]
  for _,_,f,pattern,pp in list(unique.values())[:5]:
   obj=lambda p:model.score(p,f,pattern,metric)
   de=differential_evolution(obj,bounds,seed=123,maxiter=32,popsize=7,tol=1e-8,polish=True,x0=pp)
   # preserve best screened if optimizer underperforms
   p=de.x if de.fun<obj(pp) else pp
   refined.append((obj(p),f,pattern,p)); print(metric,f,pattern,-obj(p),flush=True)
  best[metric]=min(refined,key=lambda r:r[0])
 out={}; rows=[]
 for label,(_,f,pat,p) in [('baseline',(0,basef,'traveling',baseline)),*best.items()]:
  out[label]={}
  for N in [1001,4001]:
   result,series=Model(np.linspace(0,20,N)).full(p,f,pat);out[label][str(N)]=result; print(label,N,result,flush=True)
   if N==4001: rows.extend([[label,*r] for r in series])
  if label!='baseline':
   r,_=Model(np.linspace(20,40,4001)).full(p,f,pat);out[label]['holdout']=r;print(label,'holdout',r,flush=True)
 (root/'three_level_compression_results.json').write_text(json.dumps({'screened':len(candidates),'cases':out},indent=2))
 with (root/'three_level_compression_timeseries.csv').open('w') as f:
  wr=csv.writer(f);wr.writerow(['case','t_s','global_radius_m','tangential_halfwidth_m','radial_halfwidth_m','central_slowdown','min_55_slowdown','max_55_slowdown']);wr.writerows(rows)

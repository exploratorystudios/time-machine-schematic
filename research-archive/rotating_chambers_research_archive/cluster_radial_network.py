import numpy as np,json,csv
from pathlib import Path
from hierarchical_clock_network import build,G,c,w,M
root=Path(__file__).parent
weights=np.array(json.loads((root/'hierarchical_clock_uniformity_results.json').read_text())['equal_mean']['weights'])
F=G/c**2
cases={'fixed':(0,[0,0,0]),'synchronized':(2,[0,0,0]),'alternating':(2,[0,np.pi,0]),'traveling':(2,[0,2*np.pi/3,4*np.pi/3]),'deep_synchronized':(4,[0,0,0])}
def run(N,save=False):
 t=np.linspace(0,20,N); out={}; series=[]
 for name,(amp,phase) in cases.items():
  fields=[]; tides=[]; acc=[]; gap=np.inf; shellgap=np.inf; ranges=[]
  for tt in np.array_split(t,int(np.ceil(N/100))):
   P,V,C,S,mass,rad,cl,A,B,L=build(tt,True)
   Lnew=16+amp*np.cos(w*.2*tt[:,None]+4*np.pi/3+np.array(phase))
   ax=np.argmax(abs(C[0]),axis=1); dirs=np.eye(3)[ax]*np.sign(C[0,np.arange(48),ax])[:,None]
   shift=(Lnew[:,ax]-L[:,None])[:,:,None]*dirs
   C+=shift; S+=shift[:,:,None,:]; P[:,:48]+=shift
   ax2=np.argmax(abs(cl[0]),axis=1); dirs2=np.eye(3)[ax2]*np.sign(cl[0,np.arange(6),ax2])[:,None]
   clnew=Lnew[:,ax2,None]*dirs2; P[:,48:54]=clnew
   sm=(np.repeat(weights[:2],24)[:,None]*mass).reshape(-1); flat=S.reshape(len(tt),-1,3); rr=np.tile(rad,48)
   U=np.empty((len(tt),55))
   for i in range(55):
    d=np.linalg.norm(flat-P[:,i,None,:],axis=-1); ds=np.linalg.norm(clnew-P[:,i,None,:],axis=-1); dg=np.linalg.norm(P[:,i],axis=-1)
    U[:,i]=F*((sm/d).sum(axis=-1)+M*weights[2]*(1/np.maximum(ds,1)).sum(axis=-1)+M*weights[3]/np.maximum(dg,1))
   fields.append(U)
   r=np.concatenate([flat,clnew],axis=1); m=np.r_[sm,np.repeat(M*weights[2],6)]; d=np.linalg.norm(r,axis=-1); e=r/d[:,:,None]
   a=G*np.sum(m[None,:,None]*r/d[:,:,None]**3,axis=1)
   T=G*(3*np.einsum('ts,tsi,tsj->tij',m/d**3,e,e)-np.eye(3)*np.sum(m/d**3,axis=1)[:,None,None]); tides.append(np.linalg.norm(T,axis=(1,2))); acc.append(np.linalg.norm(a,axis=1))
   env=np.max(np.linalg.norm(S-C[:,:,None,:],axis=-1)+rad)
   dc=np.linalg.norm(C[:,:,None,:]-C[:,None,:,:],axis=-1); dc[:,np.arange(48),np.arange(48)]=np.inf; gap=min(gap,float(dc.min()-2*env))
   shellgap=min(shellgap,float(np.min(np.linalg.norm(flat,axis=-1)-rr-1)),min(float(np.min(np.linalg.norm(flat-clnew[:,i,None,:],axis=-1)-rr-1)) for i in range(6)))
   ranges.append(Lnew)
  U=np.concatenate(fields); T=np.concatenate(tides); AC=np.concatenate(acc); Ls=np.concatenate(ranges); mean=np.trapezoid(U,t,axis=0)/20
  o={'center_min':float(U[:,-1].min()),'center_max':float(U[:,-1].max()),'center_mean':float(mean[-1]),'center_delay_20s':float(mean[-1]*20),'max_instantaneous_spread':float(np.ptp(U,axis=1).max()),'mean_spread':float(np.ptp(mean)),'mean_by_level':[float(mean[a:b].mean()) for a,b in [(0,24),(24,48),(48,54),(54,55)]],'center_max_tide':float(T.max()),'center_rms_tide':float(np.sqrt(np.trapezoid(T*T,t)/20)),'center_max_acceleration_residual':float(AC.max()),'conservative_envelope_gap_m':gap,'shell_to_solid_gap_m':shellgap,'radius_min_m':float(Ls.min()),'radius_max_m':float(Ls.max())}
  out[name]=o
  if save:
   for i in range(N): series.append([name,t[i],*Ls[i],U[i,-1],U[i].min(),U[i].max(),T[i]])
  print(name,o,flush=True)
 return out,series
if __name__=='__main__':
 coarse,_=run(501); fine,series=run(2001,True)
 (root/'cluster_radial_network_results.json').write_text(json.dumps({'weights':weights.tolist(),'coarse':coarse,'fine':fine},indent=2))
 with (root/'cluster_radial_network_timeseries.csv').open('w') as f:
  wr=csv.writer(f); wr.writerow(['case','t_s','Lx_m','Ly_m','Lz_m','global_U','min_U_55','max_U_55','global_tidal_Frobenius_s-2']); wr.writerows(series)

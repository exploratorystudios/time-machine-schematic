"""Rigid dual-axis rotation of 17 inherited orbital families; prescribed solid sources, weak field, no EM stress or supporting machinery. Matched probes rotate with the sources. Added spin approximates spherical inertia."""
import numpy as np, json,csv,sys
from pathlib import Path
from orbital_family_suite import setup,names,G,c,w,norm,x,y,z
P=Path(__file__).parent
rates=[(0,0),(.7,.9),(2,2)]
def run(name,N):
 t=np.linspace(0,4,N); C,V,S,env,sc=setup(name,t);n=len(sc)
 pairs=[(i,j) for i in range(n) for j in range(i+1,n)];gaps=[float((norm(C[:,i]-C[:,j])-env[i]-env[j]).min()) for i,j in pairs]
 i,j=(0,2) if name.startswith(('P-type','S-type')) else (1,2) if name=='Figure-eight' else pairs[np.argmin(gaps)]
 xyz=np.array(np.meshgrid(*[[-.5,0,.5]]*3,indexing='ij')).reshape(3,-1).T
 d=C[:,j]-C[:,i];dv=V[:,j]-V[:,i];l=norm(d);a=d/l[:,None];da=(dv-a*np.sum(a*dv,axis=1)[:,None])/l[:,None]
 qmid=(C[:,i]+C[:,j])/2+(env[i]-env[j])/2*a;vmid=(V[:,i]+V[:,j])/2+(env[i]-env[j])/2*da
 ref=np.where((abs(a[:,2])>.9)[:,None],y,z);b=np.cross(a,ref);b/=norm(b)[:,None];e=np.cross(a,b)
 uv=np.array(np.meshgrid([.2,.5,.8],[-.25,0,.25],[-.25,0,.25],indexing='ij')).reshape(3,-1).T
 f=env[i]+.04+(l[:,None]-env[i]-env[j]-.08)*uv[:,0]
 gap=C[:,i,None,:]+f[...,None]*a[:,None,:]+uv[None,:,1,None]*b[:,None,:]+uv[None,:,2,None]*e[:,None,:]
 q=np.concatenate([np.broadcast_to(xyz,(N,27,3)),gap],1);valid=np.ones(q.shape[:-1],bool)
 for k in range(n):valid &= norm(q-C[:,k,None,:])>=env[k]+.015
 qsafe=np.where(valid[...,None],q,1e4)
 # Q=Rx(ax) Rz(az); body-frame angular velocity Q^T W=wx Rz(-az) x+wz z.
 W=[w*np.stack([fx*np.cos(w*fz*t),-fx*np.sin(w*fz*t),np.full(N,fz)],axis=1) for fx,fz in rates]
 U=np.zeros(q.shape[:-1]);D=np.zeros_like(q);extra=[np.zeros_like(q) for _ in rates[1:]]
 for p,v,m,jj,r in S:
  d=qsafe-p[:,None,:];l=norm(d);a=d/l[...,None];k=G*m/l**3
  U+=G*m/(c*c*l)
  def drag(vv,jj):
   vv=vv[:,None,:];jj=jj[:,None,:]
   return 2*k[...,None]*np.cross(vv,d)/c**2+G/c**2*(3*a*np.sum(a*jj,axis=-1)[...,None]-jj)/l[...,None]**3
  D+=drag(v,jj)
  for h,ww in enumerate(W[1:]):extra[h]+=drag(np.cross(ww,p),.4*m*r*r*ww)
 U[~valid]=np.nan
 assert np.max(norm(qmid-q[:,40]))<1e-10
 def mean(v):return float(np.trapezoid(v,t)/4) if np.isfinite(v).all() else None
 def peak(v):return float(np.nanmax(v)) if np.isfinite(v).any() else None
 rows=[]
 for k,(fx,fz) in enumerate(rates):
  DD=norm(D if k==0 else D+extra[k-1]);DD[~valid]=np.nan
  v=vmid+np.cross(W[k],qmid);b2=norm(v)**2/c**2;sr=b2/(1+np.sqrt(1-b2));sr[~valid[:,40]]=np.nan
  rows.append(dict(fx=fx,fz=fz,peak_gravity=peak(U),center_mean_gravity=mean(U[:,13]),gap_mean_gravity=mean(U[:,40]),peak_drag=peak(DD),center_peak_drag=peak(DD[:,13]),gap_mean_sr=mean(sr),gap_peak_sr=peak(sr),gap_delay_ps_hour=None if mean(sr) is None else (mean(sr)+mean(U[:,40]))*3600e12,peak_solid_center_speed=max(float(norm(v+np.cross(W[k],p)).max()) for p,v,m,jj,r in S),valid_fraction=float(valid.mean()),gap_valid_fraction=float(valid[:,40].mean()),min_envelope_gap_m=min(gaps),pair=[i+1,j+1]))
 return rows
if __name__=='__main__':
 N=int(sys.argv[1]) if len(sys.argv)>1 else 801;res={}
 for name in names:
  res[name]=run(name,N);print(name,[(round(a['peak_gravity']*1e24,4),round(a['peak_drag']*1e22,4),None if a['gap_delay_ps_hour'] is None else round(a['gap_delay_ps_hour'],3)) for a in res[name]],flush=True)
 (P/f'dual_orbit_family_{N}.json').write_text(json.dumps(dict(samples=N,duration_s=4,results=res,limitations=__doc__),indent=2))
 with (P/f'dual_orbit_family_{N}.csv').open('w') as f:
  rr=[dict(formation=k,**a) for k,v in res.items() for a in v];wr=csv.DictWriter(f,fieldnames=rr[0]);wr.writeheader();wr.writerows(rr)

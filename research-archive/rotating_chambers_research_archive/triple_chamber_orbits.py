"""Three identical 5x chambers, prescribed weak-field solid sources, SI units.
Uses inherited chamber kinematics; excludes EM stress, supports, recoil and nonlinear gravity.
Instantaneous gap grids; midpoint clock paths only. No physical experiment.
"""
import numpy as np,json,csv
from pathlib import Path
from nested_chamber_test import chamber,G,c,w,norm,x,y,z,I
P=Path(__file__).parent

def run(N=1001,fo=1,third=True,spin=.2,grid=True):
 t=np.linspace(0,5,N); L,_,_=chamber(t,5,.2,.2); S3,_,_=chamber(t,5,spin,spin)
 a=w*fo*t; B=10*(np.cos(a)[:,None]*x+np.sin(a)[:,None]*z); V=10*w*fo*(-np.sin(a)[:,None]*x+np.cos(a)[:,None]*z)
 a=w*10*t; r=3*(np.cos(a)[:,None]*x+np.sin(a)[:,None]*y); v=3*w*10*(-np.sin(a)[:,None]*x+np.cos(a)[:,None]*y)
 C=[B+r,B-r,np.zeros_like(B)]; W=[V+v,V-v,np.zeros_like(B)]
 S=[(B+r+p,V+v+u,m,j,b) for p,u,m,j,b in L]+[(B-r-p,V-v-u,m,j,b) for p,u,m,j,b in L]+(S3 if third else [])
 uv=np.array(np.meshgrid(np.linspace(0,1,5),np.linspace(-.5,.5,5),np.linspace(-.5,.5,5),indexing='ij')).reshape(3,-1).T if grid else np.array([[.5,0,0]])
 rows=[]; out={}
 for i,j in ([(0,1),(0,2),(1,2)] if third and grid else [(0,1)]):
  d=C[j]-C[i]; l=norm(d); n=d/l[:,None]; ref=np.where((abs(n[:,2])>.9)[:,None],y,z); b=np.cross(n,ref); b/=norm(b)[:,None]; e=np.cross(n,b)
  f=2.37+(l[:,None]-4.74)*uv[:,0]; q=C[i][:,None,:]+f[...,None]*n[:,None,:]+uv[:,1][None,:,None]*b[:,None,:]+uv[:,2][None,:,None]*e[:,None,:]
  valid=np.ones(q.shape[:-1],bool)
  for k in range(3 if third else 2):valid &= norm(q-C[k][:,None,:])>=2.32
  q=np.where(valid[...,None],q,100.)
  U=np.zeros(q.shape[:-1]); A=np.zeros_like(q); D=np.zeros_like(q); H=np.zeros_like(q); T=np.zeros(q.shape[:-1]+(3,3)); clear=np.inf
  for p,u,m,J,rad in S:
   d=q-p[:,None,:]; l=norm(d); n=d/l[...,None]; u=u[:,None,:]; J=J[:,None,:]; k=G*m/l**3
   clear=min(clear,float(l.min()-rad)); U+=G*m/(c*c*l); A-=k[...,None]*d
   D+=2*k[...,None]*np.cross(u,d)/c**2+G/c**2*(3*n*np.sum(n*J,axis=-1)[...,None]-J)/l[...,None]**3
   H-=4*G*m/c**3*u/l[...,None]+2*G/c**3*np.cross(J,d)/l[...,None]**3
   T+=k[...,None,None]*(3*n[..., :,None]*n[...,None,:]-I)
  A,D,H,T=norm(A),norm(D),norm(H),np.sqrt(np.sum(T*T,axis=(-1,-2)))
  for a in (U,A,D,H,T):a[~valid]=np.nan
  mid=len(uv)//2; vm=(W[i]+W[j])/2; beta=norm(vm)**2/c**2; sr=beta/(1+np.sqrt(1-beta)); avg=lambda a:np.trapezoid(a,t,axis=0)/5
  key=f'{i+1}-{j+1}'; out[key]=dict(peak_gravity=float(np.nanmax(U)),peak_drag=float(np.nanmax(D)),peak_tide=float(np.nanmax(T)),peak_shift=float(np.nanmax(H)),min_accel=float(np.nanmin(A)),mid_mean_gravity=float(avg(U[:,mid])),mid_peak_accel=float(np.nanmax(A[:,mid])),mid_peak_drag=float(np.nanmax(D[:,mid])),mid_tide=float(np.nanmax(T[:,mid])),mid_SR_ps_hour=float(avg(sr)*3600e12),mid_grav_ps_hour=float(avg(U[:,mid])*3600e12),mid_valid=float(valid[:,mid].mean()),valid_fraction=float(valid.mean()),min_probe_clearance_m=clear,min_center_distance=float(norm(C[j]-C[i]).min()))
  for k,(f0,b0,e0) in enumerate(uv):
   rows.append(dict(gap=key,fraction=float(f0),transverse1_m=float(b0),transverse2_m=float(e0),valid_fraction=float(valid[:,k].mean()),mean_gravity=float(np.nanmean(U[:,k])),peak_gravity=float(np.nanmax(U[:,k])),peak_drag=float(np.nanmax(D[:,k])),min_accel=float(np.nanmin(A[:,k])),peak_tide=float(np.nanmax(T[:,k]))))
 return out,rows
if __name__=='__main__':
 cases={k:run(1001,**kw)[0] for k,kw in [('binary_only',dict(fo=0,third=False,grid=False)),('third_no_outer_orbit',dict(fo=0,grid=False)),('third_no_spin',dict(spin=0,grid=False))]}
 cases['coarse']=run(501)[0]; cases['full'],rows=run(1001)
 (P/'triple_chamber_results.json').write_text(json.dumps(dict(cases=cases,limitations=__doc__),indent=2))
 with (P/'triple_chamber_grid.csv').open('w') as f:
  wr=csv.DictWriter(f,fieldnames=rows[0]);wr.writeheader();wr.writerows(rows)
 print(json.dumps(cases,indent=2))

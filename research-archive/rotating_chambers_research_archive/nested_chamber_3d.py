"""Gap slab scan using the existing chamber kinematics. Near-zone weak gravity; solid mass currents and intrinsic spins only. Rotating grid, instantaneous stationary clock rates, separate grid-motion SR deficit. No supports, recoil, full EM stress or nonlinear gravity. Requires nested_chamber_test.py."""
import numpy as np,json,csv
from pathlib import Path
from nested_chamber_test import chamber,G,c,w,norm
PTH=Path(__file__).parent

def run(N,ng=7):
 t=np.linspace(0,5,N); small,_,_=chamber(t); large,_,_=chamber(t,5,.2,.2)
 env=lambda ss:max(float(norm(r).max()+a) for r,v,m,j,a in ss)
 L,S=env(large),env(small); R=3.; th=w*10*t; e=np.array([np.cos(th),np.sin(th),0*th]).T; q=np.array([-np.sin(th),np.cos(th),0*th]).T; z=np.array([0,0,1]); C=R*e; V=R*w*10*q
 base=np.stack(np.meshgrid(np.linspace(L+.01,R-S-.01,ng),np.linspace(-.5,.5,ng),np.linspace(-.5,.5,ng),indexing='ij'),-1).reshape(-1,3)
 res={}; rowsall={}
 for name,fixed,moving,flip in [('large_fixed',large,small,False),('large_orbiting',small,large,True)]:
  points=base.copy(); points[:,0]=R-base[:,0] if flip else base[:,0]
  sources=list(fixed)+[(r+C,v+V,m,j,a) for r,v,m,j,a in moving]; rows=[]
  for start in range(0,len(points),32):
   P=points[start:start+32]; p=e[:,None,:]*P[None,:,0,None]+q[:,None,:]*P[None,:,1,None]+z*P[None,:,2,None]; sh=p.shape[:2]
   U=np.zeros(sh); A=np.zeros_like(p); D=np.zeros_like(p); H=np.zeros_like(p); T=np.zeros(sh+(3,3)); clear=np.full(len(P),np.inf)
   for r,v,m,j,a in sources:
    d=p-r[:,None,:]; inv=1/np.sqrt(np.sum(d*d,axis=-1)); inv3=inv**3; n=d*inv[...,None]; gm=G*m
    clear=np.minimum(clear,(1/inv).min(axis=0)-a); U+=gm/c**2*inv; A-=gm*d*inv3[...,None]
    D+=2*gm/c**2*np.cross(v[:,None,:],d)*inv3[...,None]+G/c**2*(3*n*np.sum(n*j[:,None,:],axis=-1)[...,None]-j[:,None,:])*inv3[...,None]
    H-=4*gm/c**3*v[:,None,:]*inv[...,None]+2*G/c**3*np.cross(j[:,None,:],d)*inv3[...,None]
    T+=gm*inv3[...,None,None]*(3*n[..., :,None]*n[...,None,:]-np.eye(3))
   an=norm(A); dn=norm(D); tn=np.sqrt(np.sum(T*T,axis=(-2,-1))); hn=norm(H); mean=lambda a:np.trapezoid(a,t,axis=0)/5
   beta2=(w*10/c)**2*(P[:,0]**2+P[:,1]**2); sr=beta2/(1+np.sqrt(1-beta2)); radial=np.sum(A*e[:,None,:],axis=-1)
   stats=[mean(U),U.max(axis=0),U.min(axis=0),mean(an),an.min(axis=0),t[an.argmin(axis=0)],mean(radial),dn.max(axis=0),mean(dn),tn.max(axis=0),hn.max(axis=0),clear,sr]
   keys=['mean_gravity','peak_gravity','min_gravity','mean_acceleration','min_acceleration','min_acceleration_time_s','mean_radial_acceleration','peak_drag','mean_drag','peak_tidal_frobenius','peak_shift','min_clearance','corotating_SR_deficit']
   for k,pp in enumerate(P):rows.append(dict(x=float(pp[0]),y=float(pp[1]),z=float(pp[2]),**{key:float(val[k]) for key,val in zip(keys,stats)}))
  sel=lambda key,fn=max:fn(rows,key=lambda r:r[key]); res[name]={'midpoint':rows[len(rows)//2],**{k:sel(k) for k in ['peak_gravity','mean_gravity','peak_drag','peak_tidal_frobenius','peak_shift']},**{k:sel(k,min) for k in ['min_acceleration','mean_acceleration','min_clearance']},'axis':[r for r in rows if r['y']==0 and r['z']==0]}; rowsall[name]=rows
 return dict(N=N,ng=ng,large_envelope=L,small_envelope=S,gap=R-L-S,results=res),rowsall

if __name__=='__main__':
 coarse,_=run(1001); refined,rows=run(2001)
 dL=refined['large_envelope']+.01-1.; dS=refined['small_envelope']+.01-.2
 out=dict(coarse=coarse,refined=refined,ideal_ring_gravity_upper_bound=2*G/c**4*(125e6/dL+1e6/dS),ideal_ring_drag_upper_bound=2*G/c**3*(125e6/dL**2+1e6/dS**2),limitations=__doc__)
 (PTH/'nested_chamber_3d_results.json').write_text(json.dumps(out,indent=2))
 with (PTH/'nested_chamber_3d_grid.csv').open('w') as f:
  writer=csv.DictWriter(f,fieldnames=['configuration']+list(rows['large_fixed'][0]));writer.writeheader()
  for name,rr in rows.items():writer.writerows(dict(configuration=name,**r) for r in rr)
 for name,s in refined['results'].items():
  print(name)
  for key,r in s.items():
   if key!='axis': print(key,{j:r[j] for j in ['x','y','z','mean_gravity','peak_gravity','peak_drag','min_acceleration','mean_acceleration','peak_tidal_frobenius','peak_shift','min_clearance','corotating_SR_deficit']})
  print('axis radial',[(r['x'],r['mean_radial_acceleration']) for r in s['axis']])
 print('envelopes',refined['large_envelope'],refined['small_envelope'],refined['gap'],'ring bounds',out['ideal_ring_gravity_upper_bound'],out['ideal_ring_drag_upper_bound'])
